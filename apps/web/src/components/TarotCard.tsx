'use client';

import { motion } from 'motion/react';
import { useRef } from 'react';
import { CardBack } from './CardBack';

interface Props {
  cardId?: string;
  reversed?: boolean;
  /** true = face up */
  revealed: boolean;
  width: number;
  className?: string;
  onFlipEnd?: () => void;
}

export const CARD_RATIO = 360 / 210;

/** A tarot card with a 3D flip between its back and its (possibly reversed) face. */
export function TarotCard({ cardId, reversed, revealed, width, className, onFlipEnd }: Props) {
  const faceRef = useRef<HTMLDivElement>(null);
  const height = width * CARD_RATIO;

  const onMove = (e: React.PointerEvent) => {
    const el = faceRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
    el.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
    el.style.setProperty('--foil', '1');
  };
  const onLeave = () => faceRef.current?.style.setProperty('--foil', '0');

  return (
    <div className={className} style={{ width, height, perspective: 1200 }}>
      <motion.div
        className="relative h-full w-full"
        style={{ transformStyle: 'preserve-3d' }}
        initial={false}
        animate={{ rotateY: revealed ? 180 : 0 }}
        transition={{ type: 'spring', stiffness: 70, damping: 14, mass: 0.9 }}
        onAnimationComplete={() => revealed && onFlipEnd?.()}
      >
        {/* back */}
        <div
          className="absolute inset-0 overflow-hidden rounded-[6%/3.5%] shadow-[0_10px_30px_-8px_rgb(0_0_0/0.9),0_0_0_1px_rgb(214_181_108/0.25)]"
          style={{ backfaceVisibility: 'hidden' }}
        >
          <CardBack />
        </div>

        {/* face */}
        <div
          ref={faceRef}
          onPointerMove={onMove}
          onPointerLeave={onLeave}
          className="card-foil absolute inset-0 overflow-hidden rounded-[6%/3.5%] bg-[#1a1206] shadow-[0_14px_40px_-10px_rgb(0_0_0/0.95),0_0_30px_-8px_rgb(214_181_108/0.35)]"
          style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
        >
          {cardId && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/cards/${cardId}.webp`}
              alt=""
              draggable={false}
              className="h-full w-full select-none object-cover"
              style={{ transform: reversed ? 'rotate(180deg)' : undefined }}
            />
          )}
          {/* gilded frame */}
          <div className="pointer-events-none absolute inset-0 rounded-[inherit] border border-gold/60 shadow-[inset_0_0_0_3px_rgb(10_7_20/0.6),inset_0_0_0_4px_rgb(214_181_108/0.45),inset_0_0_24px_rgb(0_0_0/0.5)]" />
        </div>
      </motion.div>
    </div>
  );
}
