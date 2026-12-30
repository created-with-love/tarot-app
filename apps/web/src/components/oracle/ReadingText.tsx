'use client';

import { cardMeaning, cardName, getCard, SPREADS, type DrawnCard, type Horizon, type Lang, type SpreadType } from '@tarot/shared';
import { motion } from 'motion/react';
import Link from 'next/link';
import { HORIZON_LABEL } from '@/lib/horizons';
import { pick } from '@/lib/i18n';

interface Props {
  spreadType: SpreadType;
  cards: DrawnCard[];
  shorts: Record<number, string>;
  /** How the cards connect (five-card spread). */
  together?: string;
  answer: string;
  /** What the person's own period brings; only with a birth date. */
  period?: string;
  horizon?: Horizon;
  /** One concrete thing to do; missing in older readings. */
  step?: string;
  streaming: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** The reading's language: headings match the interpretation text. */
  lang: Lang;
  /** Title of the answer section ("The cards' answer" by default). */
  answerTitle?: string;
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

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="ornament mb-4 font-display text-sm uppercase tracking-[0.3em]">
      <span className="gold-text">{children}</span>
    </div>
  );
}

function Pending({ label }: { label: string }) {
  return (
    <div className="space-y-2" aria-label={label}>
      <div className="shimmer h-3 w-11/12 rounded bg-white/5" />
      <div className="shimmer h-3 w-8/12 rounded bg-white/5" />
    </div>
  );
}

export function ReadingText({
  spreadType,
  cards,
  shorts,
  together,
  answer,
  period,
  horizon,
  step,
  streaming,
  error,
  onRetry,
  lang,
  answerTitle,
}: Props) {
  const spread = SPREADS[spreadType];
  const tr = (uk: string, en: string) => pick(lang, uk, en);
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
                  {spread.positions[c.position].name[lang]}
                </span>
                <span className="font-display text-xl text-gold-bright">{cardName(card, lang)}</span>
                {c.reversed && <span className="text-sm italic text-muted">{tr('перевернута', 'reversed')}</span>}
              </div>
              {text ? (
                <Paragraphs text={text} />
              ) : (
                // The cards are known before the AI answers: show their classic
                // meanings right away instead of a loading skeleton.
                <div>
                  <p className="text-muted">{cardMeaning(card, c.reversed, lang)}</p>
                  {streaming && (
                    <p className="mt-1 text-sm text-gold-dim" style={{ animation: 'glow-pulse 2.4s ease-in-out infinite' }}>
                      ✦ {tr('карти шепочуть детальніше…', 'the cards are whispering more…')}
                    </p>
                  )}
                </div>
              )}
            </motion.div>
          );
        })}
      </div>

      {together && !error && (
        <section>
          <SectionTitle>{tr('Як карти пов’язані', 'How the cards connect')}</SectionTitle>
          <div className="border-l border-gold/40 pl-5 text-[1.0625rem] leading-[1.75] text-text/90">
            <Paragraphs text={together} />
          </div>
        </section>
      )}

      {(answer || streaming) && !error && (
        <section>
          <SectionTitle>{answerTitle ?? tr('Відповідь карт', 'The cards’ answer')}</SectionTitle>
          <div className="panel rounded-xl px-5 py-5 text-[1.0625rem] leading-[1.8] text-text sm:px-7 sm:py-6">
            {answer ? (
              <Paragraphs text={answer} />
            ) : (
              <>
                <p className="mb-3 text-center italic text-muted">
                  {tr('Карти промовляють… це може зайняти до пів хвилини', 'The cards are speaking… this can take up to half a minute')}
                </p>
                <Pending label={tr('Карти промовляють…', 'The cards are speaking…')} />
              </>
            )}
          </div>
        </section>
      )}

      {period && !error && (
        <section>
          <SectionTitle>
            {tr('Ваш період', 'Your period')}
            {horizon && ` · ${tr(...HORIZON_LABEL[horizon])}`}
          </SectionTitle>
          <div className="border-l border-gold/40 pl-5 text-[1.0625rem] leading-[1.75] text-text/90">
            <Paragraphs text={period} />
          </div>
        </section>
      )}

      {step && !error && (
        <section className="rounded-xl border border-gold/50 bg-gold/10 px-5 py-5 sm:px-7">
          <h3 className="mb-1 font-display text-lg text-gold-bright">{tr('Ваш крок', 'Your step')}</h3>
          <Paragraphs text={step} />
        </section>
      )}

      {answer && !streaming && (
        <p className="text-center text-sm italic text-muted">
          {tr(
            'Таро — інструмент для роздумів. Тлумачення створює AI, воно може помилятися і не замінює порад фахівця.',
            'Tarot is a tool for reflection. The interpretation is written by AI; it can be wrong and is no substitute for professional advice.',
          )}
        </p>
      )}

      {error && (
        <div className="panel rounded-xl px-5 py-4 text-center">
          <p className="mb-3 text-danger">{error}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {/налаштуван|settings/.test(error) && (
              <Link href="/settings" className="btn-ghost">
                {tr('Відкрити налаштування', 'Open settings')}
              </Link>
            )}
            {onRetry && (
              <button className="btn-gold" onClick={onRetry}>
                {tr('Спробувати ще раз', 'Try again')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
