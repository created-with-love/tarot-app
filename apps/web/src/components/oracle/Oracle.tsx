'use client';

import { parseInterpretation, type Horizon, type ReadingDto, type SpreadType } from '@tarot/shared';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useApp } from '../shell/AppContext';
import { FollowUps } from './FollowUps';
import { GuestCta } from './GuestCta';
import { QuestionInput } from './QuestionInput';
import { ReadingText } from './ReadingText';
import { ShareButton } from './ShareButton';
import { UsageLine } from './UsageLine';
import { Table, type TablePhase } from './Table';
import { useReadingStream } from './useReadingStream';
import { quote } from '@/lib/i18n-core';

type Stage = 'idle' | 'loading' | 'table';

const MIN_SHUFFLE_MS = 2200;

/**
 * The main experience: ask → shuffle → deal → reveal → interpretation → follow-ups.
 * With `readingId` it shows a saved reading from history.
 */
export function Oracle({ readingId }: { readingId?: string }) {
  const { user, isGuest, refreshHistory, newReading, refreshUsage, setShowProfile } = useApp();
  const { tr, lang } = useI18n();
  const router = useRouter();
  const [stage, setStage] = useState<Stage>(readingId ? 'loading' : 'idle');
  const [phase, setPhase] = useState<TablePhase>('shuffling');
  const [question, setQuestion] = useState('');
  const [spread, setSpread] = useState<SpreadType>('THREE');
  const [reading, setReading] = useState<ReadingDto | null>(null);
  const [followUps, setFollowUps] = useState<{ reading: ReadingDto; fresh: boolean }[]>([]);
  const [composing, setComposing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [textVisible, setTextVisible] = useState(false);
  const stream = useReadingStream((r) => {
    setReading(r);
    void refreshHistory();
  });
  const { open: openStream, raw, streaming } = stream;
  const error = stream.error ?? loadError;

  // Load a saved reading from history.
  useEffect(() => {
    if (!readingId) return;
    let cancelled = false;
    api<ReadingDto>(`/readings/${readingId}`)
      .then((r) => {
        if (cancelled) return;
        // A follow-up lives on its reading's page.
        if (r.parentId) return router.replace(`/reading/${r.parentId}`);
        setReading(r);
        setFollowUps((r.followUps ?? []).map((f) => ({ reading: f, fresh: false })));
        setQuestion(r.question);
        setSpread(r.spreadType);
        setPhase('settled');
        setStage('table');
        setTextVisible(true);
        if (r.status !== 'done') openStream(r.id);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setLoadError(
            e instanceof ApiError && e.status === 404
              ? tr('Це гадання не знайдено', 'This reading was not found')
              : tr('Не вдалося завантажити', 'Could not load the reading'),
          );
          setStage('table');
        }
      });
    return () => {
      cancelled = true;
    };
    // `tr` changes with the language; reloading the reading for that is unnecessary.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readingId, openStream, router]);

  const ask = async (q: string, s: SpreadType, horizon: Horizon) => {
    setQuestion(q);
    setSpread(s);
    setReading(null);
    setFollowUps([]);
    stream.reset();
    setLoadError(null);
    setTextVisible(false);
    setPhase('shuffling');
    setStage('table');
    const started = Date.now();
    try {
      const r = await api<ReadingDto>('/readings', {
        method: 'POST',
        // The default is left out: the site is deployed minutes before the API, and an API that
        // doesn't know the field yet would refuse the whole request.
        json: { question: q, spreadType: s, lang, ...(horizon !== 'NOW' && { horizon }) },
      });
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
      setLoadError(e instanceof Error ? e.message : tr('Щось пішло не так', 'Something went wrong'));
    }
  };

  const addFollowUp = useCallback(
    (r: ReadingDto) => {
      setFollowUps((list) => [...list, { reading: r, fresh: true }]);
      void refreshUsage();
    },
    [refreshUsage],
  );
  const settleFollowUp = useCallback(
    (r: ReadingDto) => setFollowUps((list) => list.map((f) => (f.reading.id === r.id ? { ...f, reading: r } : f))),
    [],
  );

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
  const { together, answer, period, step } = saved ?? parsed;

  return (
    <div className="mx-auto flex min-h-full w-full max-w-4xl shrink-0 flex-col px-4 pb-[calc(4rem+env(safe-area-inset-bottom))] sm:px-8">
      <AnimatePresence mode="wait">
        {stage === 'idle' && (
          <motion.div
            key="idle"
            // Anchored from the top, not `justify-center`: the question box grows as you type,
            // and a centred block would shift the whole screen up half a line on every new line.
            // The top offset places the block where centring would with an empty box.
            className="flex flex-1 flex-col items-center gap-8 pb-10 pt-[max(2rem,calc(50dvh-19.25rem))] sm:pt-[max(2.5rem,calc(50dvh-16.75rem))]"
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
                  {/налаштуван|settings/.test(error) && (
                    <Link href="/settings" className="whitespace-nowrap text-gold underline">
                      {tr('Налаштування →', 'Settings →')}
                    </Link>
                  )}
                </p>
              )}
              {user && !isGuest && !user.birthDate && (
                <p className="mt-3 text-center text-sm text-muted">
                  <button type="button" className="text-gold hover:underline" onClick={() => setShowProfile(true)}>
                    {tr('Додайте дату народження', 'Add your date of birth')}
                  </button>
                  {tr(', і гадання покаже ваш особистий період', ', and readings will show your personal period')}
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
                <span className="gold-text">{quote(question, reading?.lang ?? lang)}</span>
              </motion.h1>
            )}

            {reading || phase === 'shuffling' ? (
              <Table
                spreadType={spread}
                cards={reading?.cards ?? null}
                phase={phase}
                onPhaseDone={onPhaseDone}
                lang={reading?.lang ?? lang}
              />
            ) : null}

            {phase === 'shuffling' && !error && (
              <p className="text-center italic text-muted">
                {tr('Колода тасується… зосередьтеся на своєму питанні', 'Shuffling the deck… focus on your question')}
              </p>
            )}

            {textVisible && reading && (
              <ReadingText
                spreadType={reading.spreadType}
                cards={reading.cards}
                shorts={shorts}
                together={together}
                answer={answer}
                period={period}
                horizon={reading.horizon}
                step={step}
                streaming={streaming}
                error={error}
                onRetry={() => openStream(reading.id)}
                lang={reading.lang}
              />
            )}
            {!reading && error && <p className="text-center text-danger">{error}</p>}

            {/* A guest's reading ends with what an account adds; follow-ups and sharing are for members. */}
            {isGuest && phase === 'settled' && !streaming && reading?.status === 'done' && <GuestCta />}

            {!isGuest && phase === 'settled' && !streaming && reading?.status === 'done' && (
              <FollowUps
                rootId={reading.id}
                items={followUps}
                onAdded={addFollowUp}
                onSettled={settleFollowUp}
                onAskingChange={setComposing}
              />
            )}

            {!isGuest && phase === 'settled' && !streaming && !composing && followUps.every((f) => f.reading.status === 'done') && (
              <div className="flex flex-wrap justify-center gap-3">
                {reading?.status === 'done' && (
                  <ShareButton reading={reading} onChange={(shareId) => setReading({ ...reading, shareId })} />
                )}
                <button onClick={newReading} className="btn-gold">
                  {tr('Нове питання', 'New question')}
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
  const { tr } = useI18n();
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
        <span className="gold-text">{name ? tr(`Вітаю, ${name}`, `Welcome, ${name}`) : tr('Карти чекають', 'The cards are waiting')}</span>
      </h1>
      <p className="mt-3 text-lg italic text-muted">
        {tr('Зосередьтеся, вдихніть і поставте своє питання', 'Focus, take a breath and ask your question')}
      </p>
    </div>
  );
}
