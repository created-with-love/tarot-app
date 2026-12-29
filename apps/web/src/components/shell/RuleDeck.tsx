'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { CardBack } from '../CardBack';

export interface Rule {
  title: string;
  text: string;
}

export const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

/**
 * The rules as a small deck: turn a card over, read it, put it away, and the next one comes up.
 * Shown once, before the first reading; later the rules open as a plain list.
 */
export function RuleDeck({ rules, onDone }: { rules: Rule[]; onDone: () => void }) {
  const { tr } = useI18n();
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const last = index === rules.length - 1;
  const { title, text } = rules[index];

  const next = () => {
    if (last) return onDone();
    setOpen(false);
    setIndex(index + 1);
  };

  return (
    <div className="flex flex-col items-center">
      <p className="mt-2 text-center italic text-muted">
        {tr('П’ять підказок перед першим гаданням', 'Five hints before your first reading')}
      </p>

      <div className="relative mt-6 aspect-[5/8] w-full max-w-60" style={{ perspective: 1200 }}>
        {/* the cards still waiting underneath */}
        {rules.slice(index + 1).map((r, i) => (
          <div
            key={r.title}
            aria-hidden
            className="absolute inset-0 overflow-hidden rounded-xl"
            style={{ transform: `translate(${(i + 1) * 5}px, ${(i + 1) * 4}px)`, zIndex: -i - 1, opacity: 1 - (i + 1) * 0.18 }}
          >
            <CardBack />
          </div>
        ))}

        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={index}
            className="absolute inset-0"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, x: -160, rotate: -14 }}
            transition={{ duration: 0.35 }}
          >
            <motion.div
              className="relative h-full w-full"
              style={{ transformStyle: 'preserve-3d' }}
              initial={false}
              animate={{ rotateY: open ? 180 : 0 }}
              transition={{ type: 'spring', stiffness: 90, damping: 15 }}
            >
              <button
                type="button"
                autoFocus
                disabled={open}
                onClick={() => setOpen(true)}
                className="absolute inset-0 overflow-hidden rounded-xl shadow-[0_10px_30px_-8px_rgb(0_0_0/0.9),0_0_0_1px_rgb(214_181_108/0.35)]"
                style={{ backfaceVisibility: 'hidden' }}
                aria-label={tr(`Перегорнути карту ${index + 1} з ${rules.length}`, `Turn over card ${index + 1} of ${rules.length}`)}
              >
                <CardBack />
              </button>
              <div
                className="absolute inset-0 flex flex-col items-center justify-center rounded-xl border border-gold/60 bg-[#1a1230] px-5 py-6 text-center shadow-[inset_0_0_0_4px_rgb(10_7_20/0.6),inset_0_0_0_5px_rgb(214_181_108/0.35)]"
                style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                aria-live="polite"
              >
                {open && (
                  <>
                    <span className="font-display text-2xl text-gold-dim">{ROMAN[index]}</span>
                    <h3 className="mt-3 font-display text-xl leading-snug text-gold-bright">{title}</h3>
                    <p className="mt-3 leading-relaxed text-text/90">{text}</p>
                  </>
                )}
              </div>
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-7 flex gap-2" role="img" aria-label={tr(`Карта ${index + 1} з ${rules.length}`, `Card ${index + 1} of ${rules.length}`)}>
        {rules.map((r, i) => (
          <span
            key={r.title}
            className={`h-1.5 rounded-full transition-all ${i === index ? 'w-6 bg-gold' : i < index ? 'w-1.5 bg-gold/70' : 'w-1.5 bg-white/15'}`}
          />
        ))}
      </div>

      {/* A fixed height, so the dialog doesn't jump when the hint turns into a button. */}
      <div className="mt-4 flex h-11 items-center justify-center">
        {open ? (
          <button type="button" autoFocus className="btn-gold" onClick={next}>
            {last ? tr('До карт', 'To the cards') : tr('Зрозуміло, далі', 'Got it, next')}
          </button>
        ) : (
          <p className="italic text-gold-dim">{tr('Торкніться карти', 'Tap the card')}</p>
        )}
      </div>
      <button type="button" className="btn-ghost mt-2 text-sm" onClick={onDone}>
        {tr('Пропустити правила', 'Skip the rules')}
      </button>
    </div>
  );
}
