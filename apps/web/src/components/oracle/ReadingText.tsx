'use client';

import { getCard, SPREADS, type DrawnCard, type SpreadType } from '@tarot/shared';
import { motion } from 'motion/react';
import Link from 'next/link';

interface Props {
  spreadType: SpreadType;
  cards: DrawnCard[];
  shorts: Record<number, string>;
  answer: string;
  streaming: boolean;
  error?: string | null;
  onRetry?: () => void;
}

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n{2,}/)
        .filter(Boolean)
        .map((p, i) => (
          <motion.p
            key={i}
            initial={{ opacity: 0, filter: 'blur(6px)' }}
            animate={{ opacity: 1, filter: 'blur(0px)' }}
            transition={{ duration: 0.9 }}
            className="mb-3 text-pretty last:mb-0"
          >
            {p}
          </motion.p>
        ))}
    </>
  );
}

function Pending() {
  return (
    <div className="space-y-2" aria-label="Карти промовляють…">
      <div className="shimmer h-3 w-11/12 rounded bg-white/5" />
      <div className="shimmer h-3 w-8/12 rounded bg-white/5" />
    </div>
  );
}

export function ReadingText({ spreadType, cards, shorts, answer, streaming, error, onRetry }: Props) {
  const spread = SPREADS[spreadType];
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div className="grid gap-4">
        {cards.map((c, i) => {
          const card = getCard(c.cardId)!;
          const text = shorts[c.position];
          return (
            <motion.div
              key={c.position}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 * i }}
              className="panel rounded-xl px-5 py-4 sm:px-6"
            >
              <div className="mb-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <span className="font-display text-[13px] uppercase tracking-[0.16em] text-gold-dim">
                  {spread.positions[c.position].name}
                </span>
                <span className="font-display text-xl text-gold-bright">{card.name}</span>
                {c.reversed && <span className="text-sm italic text-muted">перевернута</span>}
              </div>
              {text ? (
                <Paragraphs text={text} />
              ) : (
                // The cards are known before the AI answers: show their classic
                // meanings right away instead of a loading skeleton.
                <div>
                  <p className="text-muted">{c.reversed ? card.reversed : card.upright}</p>
                  {streaming && (
                    <p className="mt-1 text-sm text-gold-dim" style={{ animation: 'glow-pulse 2.4s ease-in-out infinite' }}>
                      ✦ карти шепочуть детальніше…
                    </p>
                  )}
                </div>
              )}
            </motion.div>
          );
        })}
      </div>

      {(answer || streaming) && !error && (
        <section>
          <div className="ornament mb-4 font-display text-sm uppercase tracking-[0.3em]">
            <span className="gold-text">Відповідь карт</span>
          </div>
          <div className="panel rounded-xl px-5 py-5 text-[1.0625rem] leading-[1.8] text-text sm:px-7 sm:py-6">
            {answer ? (
              <Paragraphs text={answer} />
            ) : (
              <>
                <p className="mb-3 text-center italic text-muted">Карти промовляють… це може зайняти до пів хвилини</p>
                <Pending />
              </>
            )}
          </div>
        </section>
      )}

      {answer && !streaming && (
        <p className="text-center text-sm italic text-muted">
          Таро — інструмент для роздумів. Тлумачення створює AI, воно може помилятися і не замінює порад фахівця.
        </p>
      )}

      {error && (
        <div className="panel rounded-xl px-5 py-4 text-center">
          <p className="mb-3 text-danger">{error}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {/налаштуван/.test(error) && (
              <Link href="/settings" className="btn-ghost">
                Відкрити налаштування
              </Link>
            )}
            {onRetry && (
              <button className="btn-gold" onClick={onRetry}>
                Спробувати ще раз
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
