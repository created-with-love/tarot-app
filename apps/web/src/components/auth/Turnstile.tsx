'use client';

import { useEffect, useRef } from 'react';
import { loadScript } from '@/lib/useAuthConfig';

interface TurnstileApi {
  render(el: HTMLElement, o: Record<string, unknown>): string;
  remove(id: string): void;
}

/** Cloudflare Turnstile widget (free, privacy-friendly bot check). */
export function Turnstile({ siteKey, onToken }: { siteKey: string; onToken: (token: string | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  cb.current = onToken;

  useEffect(() => {
    let id: string | null = null;
    let cancelled = false;
    loadScript('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit').then(() => {
      if (cancelled || !ref.current) return;
      const ts = (window as unknown as { turnstile: TurnstileApi }).turnstile;
      id = ts.render(ref.current, {
        sitekey: siteKey,
        theme: 'dark',
        language: 'uk',
        callback: (t: string) => cb.current(t),
        'expired-callback': () => cb.current(null),
        'error-callback': () => cb.current(null),
      });
    });
    return () => {
      cancelled = true;
      if (id) (window as unknown as { turnstile?: TurnstileApi }).turnstile?.remove(id);
    };
  }, [siteKey]);

  return <div ref={ref} className="flex min-h-[65px] justify-center" />;
}
