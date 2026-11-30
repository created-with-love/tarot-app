'use client';

import { cardName, getCard, SPREADS, type DrawnCard, type Lang, type SpreadType } from '@tarot/shared';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CardBack } from '../CardBack';
import { TarotCard } from '../TarotCard';
import { computeLayout } from './layout';

export type TablePhase = 'shuffling' | 'dealing' | 'revealing' | 'settled';

interface Props {
  spreadType: SpreadType;
  cards: DrawnCard[] | null;
  phase: TablePhase;
  /** Called once every card has been dealt / flipped. */
  onPhaseDone?: (phase: 'dealing' | 'revealing') => void;
  /** Language of position labels and card names. */
  lang: Lang;
}

const DEAL_STAGGER = 0.32;
const REVEAL_STAGGER = 0.55;
const DECK_SIZE = 9;

export function Table({ spreadType, cards, phase, onPhaseDone, lang }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const count = SPREADS[spreadType].positions.length;
  const layout = useMemo(() => (width ? computeLayout(count, width) : null), [count, width]);

  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Sequence timers: report when dealing / revealing has visually finished.
  useEffect(() => {
    if (phase !== 'dealing' && phase !== 'revealing') return;
    const stagger = phase === 'dealing' ? DEAL_STAGGER : REVEAL_STAGGER;
    const ms = ((count - 1) * stagger + (phase === 'dealing' ? 0.9 : 1.1)) * 1000;
    const t = setTimeout(() => onPhaseDone?.(phase), ms);
    return () => clearTimeout(t);
  }, [phase, count, onPhaseDone]);

  const showDeck = phase === 'shuffling' || phase === 'dealing';
  const dealt = phase !== 'shuffling' && cards;

  return (
    <div ref={ref} className="relative w-full" style={{ height: layout?.height ?? 320 }}>
      {layout && (
        <>
          {/* soft candle-light glow on the table */}
          <div
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-1/2 -z-0 h-[120%] w-[110%] -translate-x-1/2 -translate-y-1/2"
            style={{
              background:
                'radial-gradient(ellipse 50% 45% at 50% 50%, rgb(214 181 108 / 0.13), rgb(141 111 209 / 0.06) 50%, transparent 75%)',
              animation: 'glow-pulse 5s ease-in-out infinite',
            }}
          />

          {/* empty slot outlines */}
          {layout.slots.map((s, i) => (
            <motion.div
              key={`slot-${i}`}
              className="absolute rounded-[6%/3.5%] border border-dashed border-gold/20"
              style={{ width: layout.cardW, height: layout.cardH, left: s.x - layout.cardW / 2, top: s.y - layout.cardH / 2 }}
              initial={{ opacity: 0 }}
              animate={{ opacity: phase === 'shuffling' ? 0.8 : 0 }}
              transition={{ delay: 0.2 * i }}
            />
          ))}

          {/* the deck */}
          <AnimatePresence>
            {showDeck && (
              <Deck
                key="deck"
                x={layout.deck.x}
                y={layout.deck.y}
                w={layout.cardW}
                h={layout.cardH}
                shuffling={phase === 'shuffling'}
                remaining={phase === 'dealing' ? DECK_SIZE - count : DECK_SIZE}
              />
            )}
          </AnimatePresence>

          {/* dealt cards */}
          {dealt &&
            cards.map((c, i) => {
              const s = layout.slots[i];
              const card = getCard(c.cardId);
              const revealed = phase === 'revealing' || phase === 'settled';
              const fromDeck = phase === 'dealing' || phase === 'revealing';
              return (
                <motion.div
                  key={c.position}
                  className="absolute z-10"
                  style={{ left: s.x - layout.cardW / 2, top: s.y - layout.cardH / 2 }}
                  initial={
                    fromDeck
                      ? { x: layout.deck.x - s.x, y: layout.deck.y - s.y, rotate: -6 + Math.random() * 12, scale: 0.92 }
                      : { opacity: 0, y: 12 }
                  }
                  animate={{ x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }}
                  transition={{
                    type: 'spring',
                    stiffness: 90,
                    damping: 16,
                    delay: fromDeck ? i * DEAL_STAGGER : i * 0.08,
                  }}
                >
                  <RevealDelay revealed={revealed} delay={phase === 'revealing' ? i * REVEAL_STAGGER : 0}>
                    {(r) => <TarotCard cardId={c.cardId} reversed={c.reversed} revealed={r} width={layout.cardW} />}
                  </RevealDelay>
                  <motion.div
                    className="absolute left-1/2 mt-2 w-[140%] -translate-x-1/2 text-center font-display text-[11px] uppercase leading-tight tracking-[0.08em] text-gold-dim sm:text-[13px] sm:tracking-[0.16em]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: revealed ? 1 : 0 }}
                    transition={{ delay: phase === 'revealing' ? i * REVEAL_STAGGER + 0.6 : 0 }}
                    title={card && cardName(card, lang)}
                  >
                    {SPREADS[spreadType].positions[i].name[lang]}
                  </motion.div>
                </motion.div>
              );
            })}
        </>
      )}
    </div>
  );
}

/** Flips a card after a delay so cards turn over one by one. */
function RevealDelay({
  revealed,
  delay,
  children,
}: {
  revealed: boolean;
  delay: number;
  children: (revealed: boolean) => React.ReactNode;
}) {
  const [r, setR] = useState(revealed && delay === 0);
  useEffect(() => {
    if (!revealed) return setR(false);
    const t = setTimeout(() => setR(true), delay * 1000);
    return () => clearTimeout(t);
  }, [revealed, delay]);
  return <>{children(r)}</>;
}

function Deck({
  x,
  y,
  w,
  h,
  shuffling,
  remaining,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  shuffling: boolean;
  remaining: number;
}) {
  return (
    <motion.div
      className="absolute"
      style={{ left: x - w / 2, top: y - h / 2, width: w, height: h }}
      initial={{ opacity: 0, scale: 0.9, y: -20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.5 } }}
    >
      {Array.from({ length: DECK_SIZE }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const visible = i < remaining;
        return (
          <motion.div
            key={i}
            className="absolute inset-0 overflow-hidden rounded-[6%/3.5%] shadow-[0_6px_18px_-6px_rgb(0_0_0/0.9),0_0_0_1px_rgb(214_181_108/0.25)]"
            style={{ zIndex: i }}
            initial={false}
            animate={
              shuffling
                ? {
                    x: [0, side * w * (0.55 + (i % 3) * 0.12), 0],
                    y: [-i * 1.2, -i * 1.2 - 6, -i * 1.2],
                    rotate: [0, side * (6 + i), 0],
                    opacity: 1,
                  }
                : { x: 0, y: -i * 1.2, rotate: 0, opacity: visible ? 1 : 0 }
            }
            transition={
              shuffling
                ? { duration: 0.9, delay: i * 0.07, repeat: Infinity, repeatDelay: 0.35, ease: 'easeInOut' }
                : { duration: 0.3 }
            }
          >
            <CardBack />
          </motion.div>
        );
      })}
    </motion.div>
  );
}
