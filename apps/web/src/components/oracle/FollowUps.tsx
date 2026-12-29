'use client';

import { MAX_FOLLOW_UPS, parseInterpretation, type ReadingDto } from '@tarot/shared';
import { CornerDownRight, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { pick, useI18n } from '@/lib/i18n';
import { ReadingText } from './ReadingText';
import { Table, type TablePhase } from './Table';
import { useReadingStream } from './useReadingStream';
import { quote } from '@/lib/i18n-core';

const SHUFFLE_MS = 1400;

/** One follow-up: its question, the extra card and the streamed answer. */
function FollowUp({ initial, fresh, onSettled }: { initial: ReadingDto; fresh: boolean; onSettled: (r: ReadingDto) => void }) {
  const [reading, setReading] = useState(initial);
  const [phase, setPhase] = useState<TablePhase>(fresh ? 'shuffling' : 'settled');
  const ref = useRef<HTMLElement>(null);
  const settle = useRef(onSettled);
  settle.current = onSettled;
  const stream = useReadingStream((r) => {
    setReading(r);
    settle.current(r);
  });
  const { open } = stream;
  const tr = (uk: string, en: string) => pick(reading.lang, uk, en);

  useEffect(() => {
    if (initial.status !== 'done') open(initial.id);
    if (!fresh) return;
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const t = setTimeout(() => setPhase('dealing'), SHUFFLE_MS);
    return () => clearTimeout(t);
  }, [initial.id, initial.status, fresh, open]);

  const onPhaseDone = useCallback((p: 'dealing' | 'revealing') => setPhase(p === 'dealing' ? 'revealing' : 'settled'), []);

  const parsed = parseInterpretation(stream.raw);
  const saved = reading.interpretation;
  const shorts: Record<number, string> = {};
  for (const c of saved?.cards ?? parsed.cards) shorts[c.position] = c.short;

  return (
    <motion.section
      ref={ref}
      className="flex scroll-mt-6 flex-col gap-6"
      initial={fresh ? { opacity: 0, y: 16 } : false}
      animate={{ opacity: 1, y: 0 }}
      aria-label={tr('Уточнення', 'Follow-up')}
    >
      <div className="ornament font-display text-sm uppercase tracking-[0.3em]">
        <span className="gold-text">{tr('Уточнення', 'Follow-up')}</span>
      </div>
      <h2 className="mx-auto max-w-2xl text-center font-display text-xl leading-snug sm:text-2xl">
        <span className="gold-text">{quote(reading.question, reading.lang)}</span>
      </h2>
      <Table spreadType="CLARIFY" cards={reading.cards} phase={phase} onPhaseDone={onPhaseDone} lang={reading.lang} />
      {phase === 'settled' && (
        <ReadingText
          spreadType="CLARIFY"
          cards={reading.cards}
          shorts={shorts}
          answer={(saved ?? parsed).answer}
          step={(saved ?? parsed).step}
          streaming={stream.streaming}
          error={stream.error}
          onRetry={() => open(reading.id)}
          lang={reading.lang}
          answerTitle={tr('Відповідь на уточнення', 'The answer to the follow-up')}
        />
      )}
    </motion.section>
  );
}

/** The follow-up thread under a finished reading, and the box to ask another one. */
export function FollowUps({
  rootId,
  items,
  onAdded,
  onSettled,
  onAskingChange,
}: {
  rootId: string;
  items: { reading: ReadingDto; fresh: boolean }[];
  onAdded: (r: ReadingDto) => void;
  onSettled: (r: ReadingDto) => void;
  /** Lets the parent hide its own buttons while the composer is open. */
  onAskingChange?: (open: boolean) => void;
}) {
  const { tr } = useI18n();
  const [composing, setComposing] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inProgress = items.some((i) => i.reading.status !== 'done');
  const left = MAX_FOLLOW_UPS - items.length;

  useEffect(() => onAskingChange?.(composing), [composing, onAskingChange]);

  const submit = async () => {
    const q = text.trim();
    if (q.length < 3 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<ReadingDto>(`/readings/${rootId}/follow-ups`, { method: 'POST', json: { question: q } });
      setText('');
      setComposing(false);
      onAdded(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Щось пішло не так', 'Something went wrong'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {items.map(({ reading, fresh }) => (
        <FollowUp key={reading.id} initial={reading} fresh={fresh} onSettled={onSettled} />
      ))}

      {composing && (
        <motion.div
          className="mx-auto w-full max-w-2xl"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="panel rounded-2xl p-2 focus-within:shadow-[0_0_0_1px_var(--gold),0_0_40px_-10px_rgb(214_181_108/0.5)]">
            <textarea
              autoFocus
              rows={2}
              value={text}
              maxLength={500}
              disabled={busy}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void submit();
                }
                if (e.key === 'Escape') setComposing(false);
              }}
              placeholder={tr('Що б ви хотіли уточнити?', 'What would you like to clarify?')}
              aria-label={tr('Уточнююче питання', 'Follow-up question')}
              className="block w-full resize-none bg-transparent px-3 py-2 text-[1.0625rem] outline-none placeholder:italic placeholder:text-muted/70"
            />
            <div className="flex items-center gap-2 px-1 pb-1">
              <p className="px-2 text-sm text-muted">
                {tr('Карти додадуть ще одну карту до цього розкладу', 'One more card will join this spread')}
              </p>
              <button type="button" className="btn-ghost ml-auto h-10" onClick={() => setComposing(false)} disabled={busy}>
                {tr('Скасувати', 'Cancel')}
              </button>
              <button type="button" className="btn-gold h-10" onClick={() => void submit()} disabled={busy || text.trim().length < 3}>
                <Sparkles size={16} />
                {tr('Витягнути карту', 'Draw a card')}
              </button>
            </div>
          </div>
          {error && <p className="mt-2 text-center text-danger">{error}</p>}
        </motion.div>
      )}

      {!composing && !inProgress && left > 0 && (
        <div className="flex justify-center">
          <button type="button" className="btn-soft" onClick={() => setComposing(true)}>
            <CornerDownRight size={16} />
            {tr('Уточнити', 'Ask a follow-up')}
            <span className="text-sm text-gold-dim">
              · {tr(`ще ${left}`, `${left} left`)}
            </span>
          </button>
        </div>
      )}
    </>
  );
}
