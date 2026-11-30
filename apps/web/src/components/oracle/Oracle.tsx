'use client';

import {
  parseInterpretation,
  type ReadingDto,
  type ReadingStreamEvent,
  type SpreadType,
} from '@tarot/shared';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, refreshSession } from '@/lib/api';
import { useApp } from '../shell/AppContext';
import { QuestionInput } from './QuestionInput';
import { ReadingText } from './ReadingText';
import { ShareButton } from './ShareButton';
import { UsageLine } from './UsageLine';
import { Table, type TablePhase } from './Table';

type Stage = 'idle' | 'loading' | 'table';

const MIN_SHUFFLE_MS = 2200;

/**
 * The main experience: ask → shuffle → deal → reveal → interpretation.
 * With `readingId` it shows a saved reading from history.
 */
export function Oracle({ readingId }: { readingId?: string }) {
  const { user, refreshHistory, newReading, refreshUsage } = useApp();
  const [stage, setStage] = useState<Stage>(readingId ? 'loading' : 'idle');
  const [phase, setPhase] = useState<TablePhase>('shuffling');
  const [question, setQuestion] = useState('');
  const [spread, setSpread] = useState<SpreadType>('THREE');
  const [reading, setReading] = useState<ReadingDto | null>(null);
  const [raw, setRaw] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [textVisible, setTextVisible] = useState(false);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => () => esRef.current?.close(), []);

  const openStream = useCallback(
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
        else {
          finished = true;
          es.close();
          setStreaming(false);
          if (ev.type === 'done') {
            setReading(ev.reading);
            void refreshHistory();
          } else setError(ev.message);
        }
      };
      es.onerror = () => {
        es.close();
        if (finished) return;
        setStreaming(false);
        // Most likely the access token expired: refresh once and reconnect.
        if (!retried) {
          void refreshSession().then((ok) =>
            ok ? openStream(id, true) : setError('Зв’язок із картами обірвався. Спробуйте ще раз.'),
          );
        } else setError('Зв’язок із картами обірвався. Спробуйте ще раз.');
      };
    },
    [refreshHistory],
  );

  // Load a saved reading from history.
  useEffect(() => {
    if (!readingId) return;
    let cancelled = false;
    api<ReadingDto>(`/readings/${readingId}`)
      .then((r) => {
        if (cancelled) return;
        setReading(r);
        setQuestion(r.question);
        setSpread(r.spreadType);
        setPhase('settled');
        setStage('table');
        setTextVisible(true);
        if (r.status !== 'done') openStream(r.id);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(e instanceof ApiError && e.status === 404 ? 'Це гадання не знайдено' : 'Не вдалося завантажити');
          setStage('table');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [readingId, openStream]);

  const ask = async (q: string, s: SpreadType) => {
    setQuestion(q);
    setSpread(s);
    setReading(null);
    setRaw('');
    setError(null);
    setTextVisible(false);
    setPhase('shuffling');
    setStage('table');
    const started = Date.now();
    try {
      const r = await api<ReadingDto>('/readings', { method: 'POST', json: { question: q, spreadType: s } });
      // Start interpreting while the cards are still being shuffled and dealt.
      openStream(r.id);
      window.history.pushState(null, '', `/reading/${r.id}`);
      await new Promise((res) => setTimeout(res, Math.max(0, MIN_SHUFFLE_MS - (Date.now() - started))));
      // The stream may already have delivered the finished reading during the shuffle —
      // don't overwrite it with the stale "pending" copy from the create call.
      setReading((prev) => (prev && prev.id === r.id ? prev : r));
      setPhase('dealing');
      void refreshHistory();
      void refreshUsage();
    } catch (e) {
      setStage('idle');
      setError(e instanceof Error ? e.message : 'Щось пішло не так');
    }
  };

  const onPhaseDone = useCallback((p: 'dealing' | 'revealing') => {
    if (p === 'dealing') setPhase('revealing');
    else {
      setPhase('settled');
      setTextVisible(true);
    }
  }, []);

  const parsed = parseInterpretation(raw);
  const shorts: Record<number, string> = {};
  const saved = reading?.interpretation;
  for (const c of saved?.cards ?? parsed.cards) shorts[c.position] = c.short;
  const answer = saved?.answer ?? parsed.answer;

  return (
    <div className="mx-auto flex min-h-full w-full max-w-4xl shrink-0 flex-col px-4 pb-[calc(4rem+env(safe-area-inset-bottom))] sm:px-8">
      <AnimatePresence mode="wait">
        {stage === 'idle' && (
          <motion.div
            key="idle"
            className="flex flex-1 flex-col items-center justify-center gap-8 py-10"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -20, transition: { duration: 0.4 } }}
          >
            <Hero name={user?.name} />
            <div className="w-full max-w-2xl">
              <QuestionInput onAsk={ask} />
              {error && (
                <p className="mt-3 text-center text-danger">
                  {error}{' '}
                  {/налаштуван/.test(error) && (
                    <Link href="/settings" className="whitespace-nowrap text-gold underline">
                      Налаштування →
                    </Link>
                  )}
                </p>
              )}
              <div className="mt-4">
                <UsageLine />
              </div>
            </div>
          </motion.div>
        )}

        {stage === 'loading' && (
          <motion.div key="loading" className="flex flex-1 items-center justify-center" exit={{ opacity: 0 }}>
            <div className="h-10 w-10 animate-spin rounded-full border border-gold/20 border-t-gold" />
          </motion.div>
        )}

        {stage === 'table' && (
          <motion.div
            key="table"
            className="flex flex-col gap-8 pt-6 sm:pt-10"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            {question && (
              <motion.h1
                className="mx-auto max-w-2xl text-center font-display text-2xl leading-snug text-text sm:text-3xl"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <span className="gold-text">«{question}»</span>
              </motion.h1>
            )}

            {reading || phase === 'shuffling' ? (
              <Table spreadType={spread} cards={reading?.cards ?? null} phase={phase} onPhaseDone={onPhaseDone} />
            ) : null}

            {phase === 'shuffling' && !error && (
              <p className="text-center italic text-muted">Колода тасується… зосередьтеся на своєму питанні</p>
            )}

            {textVisible && reading && (
              <ReadingText
                spreadType={reading.spreadType}
                cards={reading.cards}
                shorts={shorts}
                answer={answer}
                streaming={streaming}
                error={error}
                onRetry={() => openStream(reading.id)}
              />
            )}
            {!reading && error && <p className="text-center text-danger">{error}</p>}

            {phase === 'settled' && !streaming && (
              <div className="flex flex-wrap justify-center gap-3">
                {reading?.status === 'done' && (
                  <ShareButton reading={reading} onChange={(shareId) => setReading({ ...reading, shareId })} />
                )}
                <button onClick={newReading} className="btn-gold">
                  Нове питання
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Hero({ name }: { name?: string }) {
  return (
    <div className="text-center">
      <motion.div
        className="mx-auto mb-5 h-16 w-16"
        animate={{ rotate: 360 }}
        transition={{ duration: 60, repeat: Infinity, ease: 'linear' }}
        aria-hidden
      >
        <svg viewBox="0 0 64 64" className="h-full w-full text-gold">
          <circle cx="32" cy="32" r="30" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.6" />
          <path d="M32 4 L36 28 L60 32 L36 36 L32 60 L28 36 L4 32 L28 28 Z" fill="currentColor" opacity="0.9" />
          <circle cx="32" cy="32" r="5" fill="#0a0714" stroke="currentColor" />
        </svg>
      </motion.div>
      <h1 className="font-display text-4xl tracking-wide sm:text-5xl">
        <span className="gold-text">{name ? `Вітаю, ${name}` : 'Карти чекають'}</span>
      </h1>
      <p className="mt-3 text-lg italic text-muted">Зосередьтеся, вдихніть і поставте своє питання</p>
    </div>
  );
}
