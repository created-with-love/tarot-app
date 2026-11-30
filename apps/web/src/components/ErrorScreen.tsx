'use client';

import Link from 'next/link';
import { CardBack } from './CardBack';
import { useI18n } from '@/lib/i18n';

/** Shared look for error / not-found pages. */
export function ErrorScreen({
  title,
  text,
  onRetry,
}: {
  title: string;
  text: string;
  onRetry?: () => void;
}) {
  const { tr } = useI18n();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10 text-center">
      <div className="mb-8 h-40 w-24 rotate-180 overflow-hidden rounded-md opacity-80 shadow-[0_10px_30px_-8px_black]" aria-hidden>
        <CardBack />
      </div>
      <h1 className="font-display text-3xl gold-text sm:text-4xl">{title}</h1>
      <p className="mt-3 max-w-md text-muted">{text}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {onRetry && (
          <button className="btn-gold" onClick={onRetry}>
            {tr('Спробувати ще раз', 'Try again')}
          </button>
        )}
        <Link href="/" className={onRetry ? 'btn-ghost' : 'btn-gold'}>
          {tr('На головну', 'Home')}
        </Link>
      </div>
    </main>
  );
}
