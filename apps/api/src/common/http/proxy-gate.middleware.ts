import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/** Header the Next.js app adds to every request it proxies to this API. */
export const PROXY_SECRET_HEADER = 'x-proxy-secret';

const sameSecret = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Accepts only requests that came through our Next.js app (they carry PROXY_SECRET).
 *
 * Why: the API is also reachable at its own Render URL, where a client can put any
 * X-Forwarded-For it likes and so pick the IP the rate limiter sees. The web app's
 * middleware sets X-Forwarded-For to the client IP Vercel observed and adds the secret,
 * so with this gate every request's IP is trustworthy (with TRUST_PROXY set).
 *
 * /api/health* stays open: the keep-alive pinger calls Render directly.
 * Without PROXY_SECRET the gate is off (local development, CI).
 */
export function proxyGate(secret: string | undefined) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!secret || req.path === '/api/health' || req.path.startsWith('/api/health/')) return next();
    const got = req.headers[PROXY_SECRET_HEADER];
    if (typeof got === 'string' && sameSecret(got, secret)) return next();
    res.status(403).json({ statusCode: 403, message: 'Forbidden' });
  };
}
