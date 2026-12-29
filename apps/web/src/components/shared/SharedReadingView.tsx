'use client';

import { SPREADS, type SharedReadingDto } from '@tarot/shared';
import Link from 'next/link';
import { pick, useI18n } from '@/lib/i18n';
import { ReadingText } from '../oracle/ReadingText';
import { Table } from '../oracle/Table';
import { quote } from '@/lib/i18n-core';

/** Public, read-only view of a shared reading with a call to action. */
export function SharedReadingView({ reading }: { reading: SharedReadingDto }) {
  // The page chrome follows the visitor's language; the reading itself stays in its own.
  const { tr } = useI18n();
  const rl = reading.lang;
  const shorts: Record<number, string> = {};
  for (const c of reading.interpretation.cards) shorts[c.position] = c.short;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-8 px-4 pb-16 pt-6 sm:px-8">
      <header className="flex items-center justify-between pr-24 sm:pr-28">
        <Link href="/" className="font-display text-xl tracking-[0.2em] gold-text">
          {tr('АРКАНА', 'ARCANA')}
        </Link>
        <Link href="/register" className="btn-ghost text-sm">
          {tr('Створити акаунт', 'Create an account')}
        </Link>
      </header>

      <div className="text-center">
        <div className="font-display text-xs uppercase tracking-[0.25em] text-gold-dim">
          {SPREADS[reading.spreadType].title[rl]} ·{' '}
          {new Date(reading.createdAt).toLocaleDateString(pick(rl, 'uk-UA', 'en-GB'), { day: 'numeric', month: 'long', year: 'numeric' })}
        </div>
        <h1 className="mx-auto mt-3 max-w-2xl font-display text-2xl leading-snug sm:text-3xl">
          <span className="gold-text">{quote(reading.question, rl)}</span>
        </h1>
      </div>

      <Table spreadType={reading.spreadType} cards={reading.cards} phase="settled" lang={rl} />

      <ReadingText
        spreadType={reading.spreadType}
        cards={reading.cards}
        shorts={shorts}
        together={reading.interpretation.together}
        answer={reading.interpretation.answer}
        step={reading.interpretation.step}
        streaming={false}
        lang={rl}
      />

      <section className="panel mx-auto w-full max-w-2xl rounded-2xl px-6 py-8 text-center">
        <h2 className="font-display text-2xl gold-text">{tr('Запитайте карти самі', 'Ask the cards yourself')}</h2>
        <p className="mt-2 text-muted">
          {tr(
            'Поставте своє питання — колода розкладеться для вас, а AI витлумачить кожну карту. Безкоштовно.',
            'Ask your question — the deck will be laid out for you, and AI will interpret every card. Free.',
          )}
        </p>
        <Link href="/register" className="btn-gold mt-5">
          {tr('Отримати своє гадання', 'Get your own reading')}
        </Link>
      </section>
    </main>
  );
}
