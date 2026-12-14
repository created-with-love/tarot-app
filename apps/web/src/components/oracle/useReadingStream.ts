'use client';

import type { ReadingDto, ReadingStreamEvent } from '@tarot/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { refreshSession } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

/**
 * Streams one reading's interpretation over SSE: text deltas into `raw`,
 * then `onDone(reading)` or an error message.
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

  useEffect(() => () => esRef.current?.close(), []);

  const open = useCallback(
    (id: string, retried = false) => {
      esRef.current?.close();
      setError(null);
      setRaw('');
      setStreaming(true);
      const es = new EventSource(`/api/readings/${id}/stream`);
      esRef.current = es;
      let finished = false;
      es.onmessage = (m) => {
        const ev = JSON.parse(m.data as string) as ReadingStreamEvent;
        if (ev.type === 'delta') setRaw((r) => r + ev.text);
        else if (ev.type === 'reset') setRaw('');
        else {
          finished = true;
          es.close();
          setStreaming(false);
          if (ev.type === 'done') done.current(ev.reading);
          else setError(ev.message);
        }
      };
      es.onerror = () => {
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
    esRef.current?.close();
    setRaw('');
    setError(null);
    setStreaming(false);
  }, []);

  return { raw, streaming, error, setError, open, reset };
}
