import 'server-only';
import type { SharedReadingDto } from '@tarot/shared';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

/** Server-side fetch of a shared reading (for SSR and Open Graph). null = not found / revoked. */
export async function fetchSharedReading(shareId: string): Promise<SharedReadingDto | null> {
  if (!/^[\w-]{6,40}$/.test(shareId)) return null;
  const res = await fetch(`${API_URL}/api/shared/${shareId}`, { next: { revalidate: 60 } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Shared reading request failed: ${res.status}`);
  return (await res.json()) as SharedReadingDto;
}
