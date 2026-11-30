'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { loadScript } from '@/lib/useAuthConfig';
import { useI18n } from '@/lib/i18n';

interface GoogleId {
  accounts: {
    id: {
      initialize(o: {
        client_id: string;
        callback?: (r: { credential: string }) => void;
        ux_mode?: 'popup' | 'redirect';
        login_uri?: string;
      }): void;
      renderButton(el: HTMLElement, o: Record<string, unknown>): void;
    };
  };
}

const BUTTON_H = 44;
const MAX_W = 400;
/** Cookie with the invite token for the redirect flow (Google POSTs only the credential to our API). */
const INVITE_COOKIE = 'gsi_invite';

/** Google Identity Services is initialized once per client id; re-initializing is what made the button jump. */
let initializedFor: string | null = null;
let credentialHandler: ((credential: string) => void) | null = null;

const isTouch = () => window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 640;

/** A placeholder the size of Google's button: holds the space while the script loads or the iframe re-renders. */
export function GoogleSlotPlaceholder({ label }: { label?: string }) {
  return (
    <div
      aria-hidden
      className="flex h-full w-full items-center justify-center gap-2.5 rounded-full border border-gold/20 bg-white/[0.04] text-sm text-muted"
    >
      <svg width="18" height="18" viewBox="0 0 48 48" className="opacity-60">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      {label}
    </div>
  );
}

/**
 * "Sign in with Google" (Google Identity Services). No layout jumps: a fixed 44px slot with a
 * same-size placeholder under the iframe; a new button (e.g. after a language switch) fades in over it.
 * Touch devices use the redirect flow: on mobile the popup opens a separate tab that often ends on a blank page.
 */
export function GoogleButton({
  clientId,
  inviteToken,
  onError,
  onUnavailable,
}: {
  clientId: string;
  inviteToken?: string;
  onError: (message: string) => void;
  /** Google didn't render the button (e.g. the origin isn't allowed for the client id): better hide the block. */
  onUnavailable?: () => void;
}) {
  const slotRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const { lang, tr } = useI18n();
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const cbs = useRef({ inviteToken, onError, onUnavailable, tr });
  cbs.current = { inviteToken, onError, onUnavailable, tr };

  // Popup-mode handler goes through a module variable, so Google never needs re-initializing
  credentialHandler = async (credential: string) => {
    setBusy(true);
    try {
      await api('/auth/google', { method: 'POST', json: { credential, inviteToken: cbs.current.inviteToken } });
      window.location.href = '/';
    } catch (e) {
      setBusy(false);
      cbs.current.onError(e instanceof Error ? e.message : cbs.current.tr('Не вдалося увійти через Google', 'Could not sign in with Google'));
    }
  };

  // Redirect flow: the API reads the invite from a short-lived cookie (Google's cross-site POST needs SameSite=None)
  useEffect(() => {
    if (!inviteToken) return;
    const secure = window.location.protocol === 'https:' ? '; secure; samesite=none' : '; samesite=lax';
    document.cookie = `${INVITE_COOKIE}=${encodeURIComponent(inviteToken)}; path=/api/auth; max-age=900${secure}`;
  }, [inviteToken]);

  useEffect(() => {
    let cancelled = false;
    let poll: ReturnType<typeof setInterval> | undefined;
    setShown(false);

    loadScript('https://accounts.google.com/gsi/client')
      .then(() => {
        const host = hostRef.current;
        if (cancelled || !host) return;
        const google = (window as unknown as { google: GoogleId }).google;
        if (initializedFor !== clientId) {
          google.accounts.id.initialize(
            isTouch()
              ? { client_id: clientId, ux_mode: 'redirect', login_uri: `${window.location.origin}/api/auth/google/redirect` }
              : { client_id: clientId, ux_mode: 'popup', callback: ({ credential }) => credentialHandler?.(credential) },
          );
          initializedFor = clientId;
        }
        const width = Math.min(slotRef.current?.offsetWidth || 320, MAX_W);
        google.accounts.id.renderButton(host, {
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          locale: lang,
          width,
        });
        // Reveal only once Google's iframe actually has a size (the personalized button swaps inside the same iframe)
        const started = Date.now();
        poll = setInterval(() => {
          if (cancelled) return clearInterval(poll);
          const iframe = host.querySelector('iframe');
          if (iframe && iframe.getBoundingClientRect().height > 0) {
            clearInterval(poll);
            setTimeout(() => !cancelled && setShown(true), 150);
          } else if (Date.now() - started > 4000) {
            clearInterval(poll);
            cbs.current.onUnavailable?.();
          }
        }, 100);
      })
      .catch(() => cbs.current.onError(cbs.current.tr('Не вдалося завантажити вхід через Google', 'Could not load Google sign-in')));

    return () => {
      cancelled = true;
      if (poll) clearInterval(poll);
    };
  }, [clientId, lang]);

  return (
    <div ref={slotRef} className="relative mx-auto w-full" style={{ height: BUTTON_H, maxWidth: MAX_W }}>
      <div className={`absolute inset-0 transition-opacity duration-300 ${shown ? 'opacity-0' : 'opacity-100'}`}>
        <GoogleSlotPlaceholder label={tr('Продовжити з Google', 'Continue with Google')} />
      </div>
      {/*
        Google renders the button in an iframe whose document is light. Our page is
        color-scheme: dark, and when the schemes differ browsers paint an opaque
        white backdrop behind the iframe. Matching the scheme keeps it transparent;
        the button itself stays dark (theme: filled_black).
      */}
      <div
        ref={hostRef}
        style={{ colorScheme: 'light' }}
        className={`absolute inset-0 flex items-center justify-center overflow-hidden transition-opacity duration-300 ${
          shown ? 'opacity-100' : 'opacity-0'
        } ${busy ? 'pointer-events-none opacity-50' : ''}`}
      />
    </div>
  );
}

export function OrDivider() {
  const { tr } = useI18n();
  return <div className="ornament my-5 text-sm">{tr('або', 'or')}</div>;
}
