'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { PROVIDERS } from '../settings/AiSettings';
import { useApp } from '../shell/AppContext';

/** "2 of 3 free readings left today · use your own key" under the question box. */
export function UsageLine() {
  const { usage, isGuest } = useApp();
  const { tr } = useI18n();
  if (!usage) return <div className="h-6" />;
  if (isGuest) {
    return (
      <p className={clsx('text-center text-sm', usage.used < usage.limit ? 'text-muted' : 'text-gold-bright')}>
        {usage.used < usage.limit
          ? tr('Гостьове гадання: одне, без реєстрації', 'Guest reading: one, no account needed')
          : tr('Гостьове гадання використано', 'Guest reading used')}
        {' · '}
        <Link href="/register?from=guest" className="text-gold hover:underline">
          {tr('3 гадання на добу після реєстрації', '3 readings a day with an account')}
        </Link>
      </p>
    );
  }
  if (usage.ownKey) {
    return (
      <p className="text-center text-sm text-muted">
        {tr('Тлумачить ваш ключ', 'Read with your key')} · {PROVIDERS[usage.ownKey.provider].name} · {usage.ownKey.model} ·{' '}
        <Link href="/settings" className="text-gold hover:underline">
          {tr('змінити', 'change')}
        </Link>
      </p>
    );
  }
  const left = Math.max(0, usage.limit - usage.used);
  return (
    <p className={clsx('text-center text-sm', left ? 'text-muted' : 'text-gold-bright')}>
      {left
        ? tr(`Безкоштовних гадань на сьогодні: ${left} з ${usage.limit}`, `Free readings left today: ${left} of ${usage.limit}`)
        : tr('Безкоштовні гадання на сьогодні закінчились', 'No free readings left today')}
      {' · '}
      <Link href="/settings" className="text-gold hover:underline">
        {tr('підключити свій ключ', 'use your own key')}
      </Link>
    </p>
  );
}
