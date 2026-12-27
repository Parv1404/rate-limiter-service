type MetricEvent = {
  timestamp: number;
  allowed: boolean;
};

type ClientMetrics = {
  clientKey: string;
  totalRequests: number;
  allowed: number;
  denied: number;
  requestsPerSecond: number;
  deniesPerSecond: number;
  denyRate: number;
};

// Map<orgName, Map<clientKey, MetricEvent[]>>
const eventsByOrg = new Map<string, Map<string, MetricEvent[]>>();
// Map<orgName, Map<clientKey, { allowed: number; denied: number }>>
const totalsByOrg = new Map<string, Map<string, { allowed: number; denied: number }>>();

const EVENT_RETENTION_MS = 5 * 60 * 1000;
const RATE_WINDOW_MS = 10 * 1000;
const MAX_CLIENTS_PER_ORG = 1000;
const lastActiveByOrg = new Map<string, Map<string, number>>();

export function recordMetric(orgName: string, clientKey: string, allowed: boolean): void {
  const trimmedOrg = (orgName || "").trim();
  if (!trimmedOrg || !clientKey) return;

  const now = Date.now();
  const cutoff = now - EVENT_RETENTION_MS;

  let clientEventsMap = eventsByOrg.get(trimmedOrg);
  if (!clientEventsMap) {
    clientEventsMap = new Map();
    eventsByOrg.set(trimmedOrg, clientEventsMap);
  }

  for (const [key, existingEvents] of clientEventsMap) {
    const retainedEvents = existingEvents.filter((event) => event.timestamp >= cutoff);
    if (retainedEvents.length === 0) {
      clientEventsMap.delete(key);
      totalsByOrg.get(trimmedOrg)?.delete(key);
      lastActiveByOrg.get(trimmedOrg)?.delete(key);
    } else {
      clientEventsMap.set(key, retainedEvents);
    }
  }

  const events = clientEventsMap.get(clientKey) ?? [];
  events.push({ timestamp: now, allowed });
  clientEventsMap.set(clientKey, events);

  let clientTotalsMap = totalsByOrg.get(trimmedOrg);
  if (!clientTotalsMap) {
    clientTotalsMap = new Map();
    totalsByOrg.set(trimmedOrg, clientTotalsMap);
  }

  const totals = clientTotalsMap.get(clientKey) ?? { allowed: 0, denied: 0 };
  totals[allowed ? "allowed" : "denied"] += 1;
  clientTotalsMap.set(clientKey, totals);

  let lastActiveMap = lastActiveByOrg.get(trimmedOrg);
  if (!lastActiveMap) {
    lastActiveMap = new Map();
    lastActiveByOrg.set(trimmedOrg, lastActiveMap);
  }
  lastActiveMap.set(clientKey, now);

  while (clientEventsMap.size > MAX_CLIENTS_PER_ORG) {
    let leastRecentlyActiveKey: string | undefined;
    let leastRecentlyActive = Infinity;
    for (const key of clientEventsMap.keys()) {
      const lastActive = lastActiveMap.get(key) ?? 0;
      if (lastActive < leastRecentlyActive) {
        leastRecentlyActive = lastActive;
        leastRecentlyActiveKey = key;
      }
    }
    if (!leastRecentlyActiveKey) break;
    clientEventsMap.delete(leastRecentlyActiveKey);
    clientTotalsMap.delete(leastRecentlyActiveKey);
    lastActiveMap.delete(leastRecentlyActiveKey);
  }
}

export function getMetrics(orgName?: string) {
  const now = Date.now();
  const cutoff = now - EVENT_RETENTION_MS;
  const rateCutoff = now - RATE_WINDOW_MS;
  const clients: ClientMetrics[] = [];

  const trimmedOrg = (orgName || "").trim();
  if (!trimmedOrg) {
    return {
      generatedAt: now,
      totals: { requests: 0, allowed: 0, denied: 0 },
      clients: [],
    };
  }

  const clientEventsMap = eventsByOrg.get(trimmedOrg);
  const clientTotalsMap = totalsByOrg.get(trimmedOrg);

  if (clientEventsMap && clientTotalsMap) {
    for (const [clientKey, events] of clientEventsMap) {
      const recentEvents = events.filter((event) => event.timestamp >= cutoff);
      clientEventsMap.set(clientKey, recentEvents);

      const rateEvents = recentEvents.filter((event) => event.timestamp >= rateCutoff);
      const totals = clientTotalsMap.get(clientKey) ?? { allowed: 0, denied: 0 };
      const totalRequests = totals.allowed + totals.denied;

      clients.push({
        clientKey,
        totalRequests,
        allowed: totals.allowed,
        denied: totals.denied,
        requestsPerSecond: rateEvents.length / (RATE_WINDOW_MS / 1000),
        deniesPerSecond:
          rateEvents.filter((event) => !event.allowed).length / (RATE_WINDOW_MS / 1000),
        denyRate: totalRequests === 0 ? 0 : totals.denied / totalRequests,
      });
    }
  }

  clients.sort((first, second) => second.totalRequests - first.totalRequests);
  const totals = clients.reduce(
    (summary, client) => ({
      requests: summary.requests + client.totalRequests,
      allowed: summary.allowed + client.allowed,
      denied: summary.denied + client.denied,
    }),
    { requests: 0, allowed: 0, denied: 0 }
  );

  return { generatedAt: now, totals, clients };
}
