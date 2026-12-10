import helmet from "helmet";
import type { NextFunction, Request, Response } from "express";
import { ErrorService } from "../helpers/error.service";

/**
 * Security headers. The API serves no HTML of its own except /api/docs (Scalar from a CDN)
 * and the reset-password page, so CSP stays off; uploaded images are read by the webs from
 * another origin, so resources may be loaded cross-origin.
 */
export const securityHeaders = helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" },
});

export interface ApiRateLimitOptions {
  windowMs: number;
  maxRequests: number;
  /** Path prefixes that never count (health checks, provider webhooks). */
  exempt?: string[];
}

/**
 * General limit per client address for every /api request, on top of the per-route limits.
 * Fixed window kept in memory, per API instance. Login keeps no limit of its own (decision
 * recorded in viggo-server-app-REFACTO#95).
 */
export const apiRateLimit = ({ windowMs, maxRequests, exempt = [] }: ApiRateLimitOptions) => {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  let lastSweepAt = 0;
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith("/api/") || exempt.some((prefix) => req.path.startsWith(prefix))) return next();
    const now = Date.now();
    if (now - lastSweepAt >= windowMs) {
      lastSweepAt = now;
      for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
    }
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      res.setHeader("Retry-After", String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
      return ErrorService.send(res, 429, "Demasiadas solicitudes. Intenta de nuevo en un momento.", "TOO_MANY_REQUESTS");
    }
    bucket.count += 1;
    return next();
  };
};
