'use client';

import type { AuthConfig } from '@tarot/shared';
import { useEffect, useState } from 'react';

let cached: Promise<AuthConfig> | null = null;

/** Public auth settings from the API (registration mode, Google client id, Turnstile site key). */
export function useAuthConfig() {
  const [config, setConfig] = useState<AuthConfig | null>(null);
  useEffect(() => {
    cached ??= fetch('/api/auth/config')
      .then((r) => (r.ok ? (r.json() as Promise<AuthConfig>) : Promise.reject(new Error(String(r.status)))))
      .catch(() => {
        cached = null;
        return { registration: 'invite', googleClientId: null, turnstileSiteKey: null, guest: false } as AuthConfig;
      });
    void cached.then(setConfig);
  }, []);
  return config;
}

/** Loads an external script once. */
export function loadScript(src: string): Promise<void> {
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
  if (existing?.dataset.loaded) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = existing ?? document.createElement('script');
    s.src = src;
    s.async = true;
    s.addEventListener('load', () => {
      s.dataset.loaded = '1';
      resolve();
    });
    s.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)));
    if (!existing) document.head.appendChild(s);
  });
}
