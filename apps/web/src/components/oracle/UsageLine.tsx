'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { PROVIDERS } from '../settings/AiSettings';
import { useApp } from '../shell/AppContext';

/** "2 of 3 free readings left today · use your own key" under the question box. */
export function UsageLine() {
  const { usage } = useApp();
  if (!usage) return <div className="h-6" />;
  if (usage.ownKey) {
    return (
      <p className="text-center text-sm text-muted">
        Тлумачить ваш ключ · {PROVIDERS[usage.ownKey.provider].name} · {usage.ownKey.model} ·{' '}
        <Link href="/settings" className="text-gold hover:underline">
          змінити
        </Link>
      </p>
    );
  }
  const left = Math.max(0, usage.limit - usage.used);
  return (
    <p className={clsx('text-center text-sm', left ? 'text-muted' : 'text-gold-bright')}>
      {left ? `Безкоштовних гадань на сьогодні: ${left} з ${usage.limit}` : 'Безкоштовні гадання на сьогодні закінчились'}
      {' · '}
      <Link href="/settings" className="text-gold hover:underline">
        підключити свій ключ
      </Link>
    </p>
  );
}
