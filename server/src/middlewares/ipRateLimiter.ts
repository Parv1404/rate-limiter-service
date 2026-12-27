import { Request, Response, NextFunction } from "express";

/**
 * Per-IP token-bucket rate limiter.
 * Re-uses the same refill-on-read logic as the main limiter,
 * but stored purely in-memory (no DB round-trip needed for auth routes).
 */

interface Bucket {
  tokens: number;
  timestamp: number; // ms since epoch
}

export interface IpRateLimiterOptions {
  refillRate: number;
  burst: number;
}

export function ipRateLimiter({ refillRate, burst }: IpRateLimiterOptions) {
  const buckets = new Map<string, Bucket>();
  const PRUNE_INTERVAL_MS = 10 * 60 * 1000;

  setInterval(() => {
    const now = Date.now();
    for (const [ip, bucket] of buckets) {
      const elapsed = (now - bucket.timestamp) / 1000;
      const refilled = Math.min(burst, bucket.tokens + elapsed * refillRate);
      if (refilled >= burst) buckets.delete(ip);
    }
  }, PRUNE_INTERVAL_MS).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    const now = Date.now();

    let bucket = buckets.get(ip);
    if (!bucket) {
      bucket = { tokens: burst, timestamp: now };
    }

    const elapsed = (now - bucket.timestamp) / 1000;
    const refilled = Math.min(burst, bucket.tokens + elapsed * refillRate);
    bucket.timestamp = now;

    if (refilled >= 1) {
      bucket.tokens = refilled - 1;
      buckets.set(ip, bucket);
      return next();
    }

    bucket.tokens = refilled;
    buckets.set(ip, bucket);
    const retryAfter = Math.ceil((1 - refilled) / refillRate);
    res.setHeader("Retry-After", retryAfter);
    return res.status(429).json({ message: "Too many requests. Please slow down." });
  };
}
