import { useState, useEffect } from "react";

import {
  emptyMetrics,
  formatNumber,
  formatRate,
  getAuthHeaders,
} from "./helpers.jsx";
import RunTest from "./runTest.jsx";
const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");


function MonitorTab({ sessionOrg, onStatus }) {
  const [metrics, setMetrics] = useState(emptyMetrics);
  const [status, setStatus] = useState(sessionOrg ? "connecting" : "no-org");
  const [lastUpdated, setLastUpdated] = useState(null);

  useEffect(() => {
    if (!sessionOrg) {
      setStatus("no-org");
      if (onStatus) onStatus("offline");
      return;
    }

    let active = true;
    async function loadMetrics() {
      try {
        // org_name is now derived from the JWT on the server side
        const response = await fetch(`${API_URL}/api/metrics`, {
          headers: getAuthHeaders(),
        });
        if (!response.ok) throw new Error("Metrics unavailable");
        const nextMetrics = await response.json();
        if (!nextMetrics || !nextMetrics.totals || !Array.isArray(nextMetrics.clients)) {
          throw new Error("Invalid metrics response");
        }
        if (!active) return;
        setMetrics(nextMetrics);
        setLastUpdated(nextMetrics.generatedAt ? new Date(nextMetrics.generatedAt) : null);
        setStatus("live");
        if (onStatus) onStatus("live");
      } catch (error) {
        console.error("Failed to fetch metrics:", error);
        if (active) {
          setStatus("offline");
          if (onStatus) onStatus("offline");
        }
      }
    }

    loadMetrics();
    const interval = window.setInterval(loadMetrics, 1000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [sessionOrg, onStatus]);

  if (!sessionOrg) {
    return (
      <div className="tiers-empty" style={{ paddingTop: "72px" }}>
        <p>No organisation session found.</p>
        <p><a href="/signin" className="text-link">Sign in</a> to view your monitoring dashboard.</p>
      </div>
    );
  }

  const { requests, allowed, denied } = metrics.totals;
  const denyRate = requests === 0 ? 0 : (denied / requests) * 100;

  return (
    <>
      <div className="org-context-bar" style={{ marginBottom: "28px" }}>
        <span className="org-active-pill">
          Organisation: <strong>{sessionOrg}</strong>
        </span>
      </div>

      <RunTest />

      <section className="summary-grid" aria-label="Traffic summary">
        <article className="summary-card summary-card-main">
          <span className="card-label">Requests / sec</span>
          <strong>{formatRate(metrics.clients.reduce((sum, c) => sum + c.requestsPerSecond, 0))}</strong>
          <span className="card-detail">rolling 10 second average</span>
        </article>
        <article className="summary-card">
          <span className="card-label">Allowed</span>
          <strong>{formatNumber(allowed)}</strong>
          <span className="card-detail good">
            {requests ? `${((allowed / requests) * 100).toFixed(1)}% of traffic` : "Waiting for traffic"}
          </span>
        </article>
        <article className="summary-card">
          <span className="card-label">Denied</span>
          <strong>{formatNumber(denied)}</strong>
          <span className="card-detail warning">{denyRate.toFixed(1)}% deny rate</span>
        </article>
      </section>

      <section className="client-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Client breakdown</p>
            <h2>Active clients ({sessionOrg})</h2>
          </div>
          <span className="client-count">{metrics.clients.length} tracked</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Client</th>
                <th>Requests / sec</th>
                <th>Denies / sec</th>
                <th>Total requests</th>
                <th>Deny rate</th>
              </tr>
            </thead>
            <tbody>
              {metrics.clients.length === 0 ? (
                <tr>
                  <td className="empty-state" colSpan="5">
                    No traffic yet for <strong>{sessionOrg}</strong>. Send a request to <code>POST /api/limiter</code> with your API key to see it appear here.
                  </td>
                </tr>
              ) : (
                metrics.clients.map((client) => (
                  <tr key={client.clientKey}>
                    <td>
                      <span className="client-avatar">{client.clientKey.slice(0, 1).toUpperCase()}</span>
                      <strong>{client.clientKey}</strong>
                    </td>
                    <td><span className="rate-value">{formatRate(client.requestsPerSecond)}</span></td>
                    <td><span className={client.deniesPerSecond > 0 ? "rate-value danger" : "rate-value"}>{formatRate(client.deniesPerSecond)}</span></td>
                    <td>{formatNumber(client.totalRequests)}</td>
                    <td><span className={`deny-pill ${client.denyRate > 0.5 ? "high" : ""}`}>{(client.denyRate * 100).toFixed(1)}%</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <footer>
        <span>Last signal: {lastUpdated ? lastUpdated.toLocaleTimeString() : "waiting"}</span>
      </footer>
    </>
  );
}

export default MonitorTab
