import 'server-only';
import type { SharedReadingDto } from '@tarot/shared';
import { cache } from 'react';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

/**
 * Server-side fetch of a shared reading (for SSR and Open Graph). null = not found / revoked.
 * Not cached across requests: revoking a link must take effect immediately.
 * `cache()` dedupes the call between generateMetadata and the page within one request.
 */
export const fetchSharedReading = cache(async (shareId: string): Promise<SharedReadingDto | null> => {
  if (!/^[\w-]{6,40}$/.test(shareId)) return null;
  const secret = process.env.PROXY_SECRET;
  const res = await fetch(`${API_URL}/api/shared/${shareId}`, {
    cache: 'no-store',
    // Server-to-server call: it skips the middleware, so add the proxy secret here.
    headers: secret ? { 'x-proxy-secret': secret } : undefined,
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Shared reading request failed: ${res.status}`);
  return (await res.json()) as SharedReadingDto;
});
