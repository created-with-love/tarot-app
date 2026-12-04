/**
 * Express "trust proxy" setting from the TRUST_PROXY env variable.
 *
 * `true` trusts the whole X-Forwarded-For chain, so req.ip becomes its leftmost entry —
 * a value any client can put there, e.g. by calling the Render URL directly. The rate
 * limiter keys on req.ip, so that lets a client dodge per-IP limits (login, sign-up).
 *
 * Set TRUST_PROXY to the number of proxy hops in front of the API (or a list of trusted
 * subnets) so req.ip is the address the nearest trusted proxy actually saw. Check the
 * result with GET /api/health/ip (admin only).
 *
 * - unset           → true (legacy behaviour, kept until the hop count is measured)
 * - "true"/"false"  → boolean
 * - "2"             → trust 2 hops
 * - anything else   → passed through: "loopback, 10.0.0.0/8"
 */
export function parseTrustProxy(
  raw: string | undefined,
): boolean | number | string {
  const v = raw?.trim();
  if (!v) return true;
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^\d+$/.test(v)) return Number(v);
  return v;
}
