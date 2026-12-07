import type { AiErrorKind } from './provider-adapter';

const KEY_LIKE = /\b(AIza[\w-]{20,}|sk-[\w-]{16,}|sk-ant-[\w-]{16,})/g;

/**
 * The provider's own explanation of a failure, short and safe to show the user
 * (key-like strings are redacted). Gemini wraps a JSON body into the message.
 */
export function errorDetail(e: unknown): string {
  let msg = e instanceof Error ? e.message : String(e);
  const json = /\{[\s\S]*\}/.exec(msg)?.[0];
  if (json) {
    try {
      const body = JSON.parse(json) as { error?: { message?: string }; message?: string };
      msg = body.error?.message ?? body.message ?? msg;
    } catch {
      // Not valid JSON as a whole (e.g. text after it) — pull out the first "message" string.
      const m = /"message"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(json)?.[1];
      if (m) {
        try {
          msg = JSON.parse(`"${m}"`) as string;
        } catch {
          msg = m;
        }
      }
    }
  }
  // Gemini's 429 starts with boilerplate; the useful part is "Quota exceeded for metric: …, limit: …, model: …".
  const quota = [...msg.matchAll(/Quota exceeded for metric:[^\n*]*/g)].map((q) => q[0].trim());
  if (quota.length) msg = quota.join(' · ');
  msg = msg.replace(KEY_LIKE, '[key]').replace(/\s+/g, ' ').trim();
  return msg.length > 400 ? `${msg.slice(0, 400)}…` : msg;
}

/** How long the provider asked us to wait (Retry-After header or Gemini's "retry in 12s"), if it said. */
export function retryAfterMs(e: unknown): number | undefined {
  const headers = (e as { headers?: Headers | Record<string, string> } | null)?.headers;
  const header =
    headers && typeof (headers as Headers).get === 'function'
      ? (headers as Headers).get('retry-after')
      : (headers as Record<string, string> | undefined)?.['retry-after'];
  if (header && !Number.isNaN(Number(header))) return Number(header) * 1000;
  const msg = e instanceof Error ? e.message : '';
  const m = /retry in ([\d.]+)\s*s|"retryDelay":\s*"([\d.]+)s"/i.exec(msg);
  const secs = m && Number(m[1] ?? m[2]);
  return secs ? secs * 1000 : undefined;
}

/** The HTTP status an SDK error carries, or 0. */
export const statusOf = (e: unknown): number =>
  e && typeof e === 'object' && 'status' in e && typeof e.status === 'number' ? e.status : 0;

export function classifyByStatus(e: unknown): AiErrorKind {
  const s = statusOf(e);
  if (s === 401 || s === 403) return 'auth';
  if (s === 402) return 'quota';
  if (s === 429) return 'ratelimit';
  if (s === 404) return 'notfound';
  if (s === 400) return 'bad';
  if (s >= 500 || s === 408 || s === 529) return 'busy';
  return 'other';
}
