'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';

/** A normal answer is quicker than this: an awake server never flashes the loader. */
const SLOW_MS = 1_500;
const ATTEMPT_TIMEOUT_MS = 25_000;
/** Give up after this and say so: the loader is never endless. */
const GIVE_UP_MS = 180_000;
/** Render's free plan sleeps after 15 idle minutes; a tab that comes back after longer checks again. */
const STALE_MS = 10 * 60_000;

type Status = 'idle' | 'waking' | 'down';

async function ping(): Promise<boolean> {
  try {
    // /api/health does not touch the database, so this wakes only the API, not Neon.
    const res = await fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * The API runs on Render's free plan, which sleeps after 15 minutes without requests and takes 30–60 s to start again.
 * Without a word that looks like a frozen site. This pings the API when the page opens (and when a tab comes back after
 * a long break); if the answer is slow it covers the page with a loader that says what is going on and counts the
 * seconds. It disappears as soon as the API answers, and after 3 minutes it stops and offers to try again.
 */
export function ServerWake() {
  const { tr } = useI18n();
  const [status, setStatus] = useState<Status>('idle');
  const [startedAt, setStartedAt] = useState(0);
  const [, tick] = useState(0);
  const running = useRef(false);
  const lastOk = useRef(0);

  const check = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    const start = Date.now();
    setStartedAt(start);
    const slow = setTimeout(() => setStatus('waking'), SLOW_MS);
    try {
      while (Date.now() - start < GIVE_UP_MS) {
        if (await ping()) {
          lastOk.current = Date.now();
          setStatus('idle');
          return;
        }
        // A booting host answers 502/503 at once: wait a little instead of hammering it.
        await new Promise((r) => setTimeout(r, 2_000));
      }
      setStatus('down');
    } finally {
      clearTimeout(slow);
      running.current = false;
    }
  }, []);

  useEffect(() => {
    void check();
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastOk.current > STALE_MS) void check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [check]);

  useEffect(() => {
    if (status !== 'waking') return;
    const id = setInterval(() => tick((n) => n + 1), 1_000);
    return () => clearInterval(id);
  }, [status]);

  if (status === 'idle') return null;
  const seconds = Math.round((Date.now() - startedAt) / 1000);
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-bg/85 px-6 text-center backdrop-blur-sm"
      role={status === 'down' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <div className="max-w-sm">
        {status === 'waking' ? (
          <>
            <div className="mx-auto h-14 w-14 animate-spin rounded-full border-2 border-gold/25 border-t-gold" aria-hidden />
            <h2 className="mt-6 font-display text-2xl gold-text">{tr('Пробуджуємо сервер…', 'Waking up the server…')}</h2>
            <p className="mt-2 font-display text-lg text-gold tabular-nums">{seconds} {tr('с', 's')}</p>
            <p className="mt-3 text-sm text-muted">
              {tr(
                'Сайт працює на безкоштовному хостингу: після 15 хвилин без відвідувачів сервер засинає, а прокидається зазвичай за 30–60 секунд. Сторінка оживе сама, щойно він відповість.',
                'The site runs on free hosting: after 15 minutes without visitors the server sleeps, and it usually takes 30–60 seconds to wake up. The page comes back by itself as soon as it answers.',
              )}
            </p>
          </>
        ) : (
          <>
            <h2 className="font-display text-2xl gold-text">{tr('Сервер не відповідає', 'The server is not answering')}</h2>
            <p className="mt-3 text-sm text-muted">
              {tr('Минуло 3 хвилини, а сервер так і не прокинувся. Можливо, у хостингу проблеми.', 'Three minutes have passed and the server has not woken up. The hosting may be having trouble.')}
            </p>
            <button className="btn-gold mt-6" onClick={() => { setStatus('waking'); void check(); }}>
              {tr('Спробувати ще раз', 'Try again')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
