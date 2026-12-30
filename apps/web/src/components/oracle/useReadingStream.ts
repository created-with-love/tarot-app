'use client';

import type { ReadingDto, ReadingStreamEvent } from '@tarot/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, refreshSession } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

/** The API sends something at least every 10 s; this much silence means the connection is dead. */
const SILENCE_MS = 45_000;
/** How many times a silent stream of an unfinished reading is opened again before giving up. */
const MAX_REOPENS = 3;

/**
 * Streams one reading's interpretation over SSE: text deltas into `raw`,
 * then `onDone(reading)` or an error message. If the stream goes silent, the saved reading is fetched
 * instead: a proxy may drop the connection without the browser noticing, while the API finishes the reading.
 */
export function useReadingStream(onDone: (reading: ReadingDto) => void) {
  const { tr } = useI18n();
  const [raw, setRaw] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const lost = tr('Зв’язок із картами обірвався. Спробуйте ще раз.', 'The connection to the cards was lost. Please try again.');

  const disconnect = () => {
    esRef.current?.close();
    esRef.current = null;
  };
  useEffect(() => disconnect, []);

  const open = useCallback(
    (id: string, retried = false, reopens = 0) => {
      esRef.current?.close();
      setError(null);
      setRaw('');
      setStreaming(true);
      const es = new EventSource(`/api/readings/${id}/stream`);
      esRef.current = es;
      let finished = false;

      const recover = async () => {
        es.close();
        const reading = await api<ReadingDto>(`/readings/${id}`).catch(() => null);
        if (esRef.current !== es) return; // the user has moved on
        if (reading?.status === 'pending' && reopens < MAX_REOPENS) return open(id, retried, reopens + 1);
        setStreaming(false);
        if (reading?.status === 'done') done.current(reading);
        else setError(lost);
      };
      let silence: ReturnType<typeof setTimeout>;
      const heard = () => {
        clearTimeout(silence);
        silence = setTimeout(() => {
          if (!finished && esRef.current === es) void recover();
        }, SILENCE_MS);
      };
      heard();
      es.addEventListener('ping', heard);
      es.onmessage = (m) => {
        heard();
        const ev = JSON.parse(m.data as string) as ReadingStreamEvent;
        if (ev.type === 'delta') setRaw((r) => r + ev.text);
        else if (ev.type === 'reset') setRaw('');
        else {
          finished = true;
          clearTimeout(silence);
          es.close();
          setStreaming(false);
          if (ev.type === 'done') done.current(ev.reading);
          else setError(ev.message);
        }
      };
      es.onerror = () => {
        clearTimeout(silence);
        es.close();
        if (finished) return;
        setStreaming(false);
        // Most likely the access token expired: refresh once and reconnect.
        if (!retried) void refreshSession().then((ok) => (ok ? open(id, true) : setError(lost)));
        else setError(lost);
      };
    },
    [lost],
  );

  const reset = useCallback(() => {
    disconnect();
    setRaw('');
    setError(null);
    setStreaming(false);
  }, []);

  return { raw, streaming, error, setError, open, reset };
}
