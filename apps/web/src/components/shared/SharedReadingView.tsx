'use client';

import type { SharedReadingDto } from '@tarot/shared';
import Link from 'next/link';
import { ReadingText } from '../oracle/ReadingText';
import { Table } from '../oracle/Table';

/** Public, read-only view of a shared reading with a call to action. */
export function SharedReadingView({ reading, spreadTitle }: { reading: SharedReadingDto; spreadTitle: string }) {
  const shorts: Record<number, string> = {};
  for (const c of reading.interpretation.cards) shorts[c.position] = c.short;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-8 px-4 pb-16 pt-6 sm:px-8">
      <header className="flex items-center justify-between">
        <Link href="/" className="font-display text-xl tracking-[0.2em] gold-text">
          АРКАНА
        </Link>
        <Link href="/register" className="btn-ghost text-sm">
          Створити акаунт
        </Link>
      </header>

      <div className="text-center">
        <div className="font-display text-xs uppercase tracking-[0.25em] text-gold-dim">
          {spreadTitle} · {new Date(reading.createdAt).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' })}
        </div>
        <h1 className="mx-auto mt-3 max-w-2xl font-display text-2xl leading-snug sm:text-3xl">
          <span className="gold-text">«{reading.question}»</span>
        </h1>
      </div>

      <Table spreadType={reading.spreadType} cards={reading.cards} phase="settled" />

      <ReadingText
        spreadType={reading.spreadType}
        cards={reading.cards}
        shorts={shorts}
        answer={reading.interpretation.answer}
        streaming={false}
      />

      <section className="panel mx-auto w-full max-w-2xl rounded-2xl px-6 py-8 text-center">
        <h2 className="font-display text-2xl gold-text">Запитайте карти самі</h2>
        <p className="mt-2 text-muted">
          Поставте своє питання — колода розкладеться для вас, а AI витлумачить кожну карту. Безкоштовно.
        </p>
        <Link href="/register" className="btn-gold mt-5">
          Отримати своє гадання
        </Link>
      </section>
    </main>
  );
}
