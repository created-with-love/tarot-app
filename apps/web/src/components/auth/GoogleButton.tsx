'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { loadScript } from '@/lib/useAuthConfig';
import { pick, useI18n } from '@/lib/i18n';

interface GoogleId {
  accounts: {
    id: {
      initialize(o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string }): void;
      renderButton(el: HTMLElement, o: Record<string, unknown>): void;
    };
  };
}

/** "Sign in with Google" (Google Identity Services). Sends the ID token to our API. */
export function GoogleButton({
  clientId,
  inviteToken,
  onError,
}: {
  clientId: string;
  inviteToken?: string;
  onError: (message: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { lang } = useI18n();
  const [busy, setBusy] = useState(false);
  const errRef = useRef(onError);
  errRef.current = onError;

  useEffect(() => {
    let cancelled = false;
    loadScript('https://accounts.google.com/gsi/client')
      .then(() => {
        if (cancelled || !ref.current) return;
        const google = (window as unknown as { google: GoogleId }).google;
        google.accounts.id.initialize({
          client_id: clientId,
          callback: async ({ credential }) => {
            setBusy(true);
            try {
              await api('/auth/google', { method: 'POST', json: { credential, inviteToken } });
              window.location.href = '/';
            } catch (e) {
              setBusy(false);
              errRef.current(e instanceof Error ? e.message : pick(lang, 'Не вдалося увійти через Google', 'Could not sign in with Google'));
            }
          },
        });
        google.accounts.id.renderButton(ref.current, {
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          locale: lang,
          width: Math.min(ref.current.offsetWidth || 320, 400),
        });
      })
      .catch(() => errRef.current(pick(lang, 'Не вдалося завантажити вхід через Google', 'Could not load Google sign-in')));
    return () => {
      cancelled = true;
    };
  }, [clientId, inviteToken, lang]);

  return (
    <div className="relative">
      {/*
        Google renders the button in an iframe whose document is light. Our page is
        color-scheme: dark, and when the schemes differ browsers paint an opaque
        white backdrop behind the iframe. Matching the scheme keeps it transparent;
        the button itself stays dark (theme: filled_black).
      */}
      <div
        ref={ref}
        style={{ colorScheme: 'light' }}
        className={`flex min-h-[44px] justify-center ${busy ? 'pointer-events-none opacity-50' : ''}`}
      />
    </div>
  );
}

export function OrDivider() {
  const { tr } = useI18n();
  return <div className="ornament my-5 text-sm">{tr('або', 'or')}</div>;
}
