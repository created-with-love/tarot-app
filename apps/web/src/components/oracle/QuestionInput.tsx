'use client';

import { SPREADS, SPREAD_TYPES, type SpreadType } from '@tarot/shared';
import clsx from 'clsx';
import { Mic, MicOff, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useSpeech } from '@/lib/useSpeech';

const CHIP: Record<SpreadType, string> = { ONE: '1 карта', THREE: '3 карти', PATH: '5 карт' };

const HINT: Record<SpreadType, { title: string; text: string }> = {
  ONE: { title: 'Одна карта', text: 'Коротка відповідь або порада на сьогодні. Для простого, конкретного питання.' },
  THREE: { title: 'Три карти', text: 'Минуле · теперішнє · майбутнє. Показує, звідки росте ситуація і куди вона веде.' },
  PATH: {
    title: 'Шлях — п’ять карт',
    text: 'Суть · перешкода · прихований вплив · порада · результат. Для складного питання, у якому хочеться розібратися глибше.',
  },
};

/** Tiny fan of card silhouettes showing how many cards a spread uses. */
function MiniCards({ n }: { n: number }) {
  return (
    <span className="inline-flex items-end gap-[2px]" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="h-[11px] w-[7px] rounded-[1.5px] border border-current opacity-80" />
      ))}
    </span>
  );
}

interface Props {
  onAsk: (question: string, spread: SpreadType) => void;
  disabled?: boolean;
}

export function QuestionInput({ onAsk, disabled }: Props) {
  const [text, setText] = useState('');
  const [spread, setSpread] = useState<SpreadType>('THREE');
  const base = useRef('');
  const area = useRef<HTMLTextAreaElement>(null);
  const speech = useSpeech((t) => setText((base.current ? base.current + ' ' : '') + t));

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  const valid = text.trim().length >= 3;
  const submit = () => {
    if (!valid || disabled) return;
    speech.stop();
    onAsk(text.trim(), spread);
  };

  const toggleMic = () => {
    if (speech.listening) return speech.stop();
    base.current = text.trim();
    speech.start();
  };

  return (
    <div className="w-full">
      <div
        className={clsx(
          'panel rounded-2xl p-2 transition-shadow focus-within:shadow-[0_0_0_1px_var(--gold),0_0_40px_-10px_rgb(214_181_108/0.5)]',
          speech.listening && 'shadow-[0_0_0_1px_var(--amethyst),0_0_40px_-8px_rgb(141_111_209/0.6)]',
        )}
      >
        <textarea
          ref={area}
          rows={2}
          value={text}
          maxLength={500}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={speech.listening ? 'Говоріть, я слухаю…' : 'Що ви хочете запитати у карт?'}
          className="block w-full resize-none bg-transparent px-3 py-2 text-[1.0625rem] outline-none placeholder:italic placeholder:text-muted/70"
          aria-label="Ваше питання"
        />
        <div className="flex flex-wrap items-center gap-2 px-1 pb-1">
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Розклад">
            {SPREAD_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={spread === t}
                title={SPREADS[t].description}
                onClick={() => setSpread(t)}
                className={clsx(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-display text-[13px] tracking-wide transition-colors',
                  spread === t
                    ? 'border-gold/70 bg-gold/10 text-gold-bright'
                    : 'border-line text-muted hover:border-gold/40 hover:text-text',
                )}
              >
                <MiniCards n={SPREADS[t].positions.length} />
                {CHIP[t]}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-1">
            {speech.supported && (
              <button
                type="button"
                onClick={toggleMic}
                className={clsx(
                  'grid h-10 w-10 place-items-center rounded-full transition-colors',
                  speech.listening ? 'animate-pulse bg-amethyst/30 text-text' : 'text-muted hover:bg-white/5 hover:text-gold-bright',
                )}
                aria-label={speech.listening ? 'Зупинити запис' : 'Сказати питання голосом'}
              >
                {speech.listening ? <MicOff size={19} /> : <Mic size={19} />}
              </button>
            )}
            <button type="button" className="btn-gold h-10" onClick={submit} disabled={!valid || disabled}>
              <Sparkles size={16} />
              <span className="hidden sm:inline">Розкласти</span>
            </button>
          </div>
        </div>
      </div>
      <div className="mt-3 min-h-[3.2em] px-2 text-center text-[15px] leading-snug" aria-live="polite">
        <AnimatePresence mode="wait">
          <motion.p
            key={spread}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="text-muted"
          >
            <span className="font-display text-gold">{HINT[spread].title}.</span> {HINT[spread].text}
          </motion.p>
        </AnimatePresence>
      </div>
      {speech.error && <p className="mt-2 text-center text-sm text-danger">{speech.error}</p>}
    </div>
  );
}
