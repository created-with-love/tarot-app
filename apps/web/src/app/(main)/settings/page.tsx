import Link from 'next/link';
import { AccountSettings } from '@/components/settings/AccountSettings';
import { AiSettings } from '@/components/settings/AiSettings';
import { getTr } from '@/lib/i18n-server';

export default async function SettingsPage() {
  const { tr } = await getTr();
  return (
    <div className="mx-auto w-full max-w-2xl shrink-0 px-4 pb-[calc(4rem+env(safe-area-inset-bottom))] pt-6 sm:px-8 sm:pt-10">
      <h1 className="font-display text-3xl gold-text sm:text-4xl">{tr('Налаштування', 'Settings')}</h1>

      <h2 className="mb-1 mt-8 font-display text-xl text-gold">{tr('Тлумачення (AI)', 'Interpretation (AI)')}</h2>
      <p className="mb-4 text-muted">
        {tr(
          'Оберіть, хто тлумачить ваші карти: безкоштовний ключ Аркани з обмеженням на день або ваш власний ключ — тоді ліміту майже немає і можна обрати сильнішу модель.',
          'Choose who interprets your cards: Arcana’s free key with a daily limit, or your own key — then there’s almost no limit and you can pick a stronger model.',
        )}
      </p>
      <AiSettings />

      <h2 className="mb-4 mt-10 font-display text-xl text-gold">{tr('Акаунт', 'Account')}</h2>
      <AccountSettings />

      <p className="mt-10 text-center text-sm text-muted">
        <Link href="/privacy" className="hover:text-gold">{tr('Конфіденційність', 'Privacy')}</Link>
        <span className="mx-2 text-gold-dim">·</span>
        <Link href="/terms" className="hover:text-gold">{tr('Умови', 'Terms')}</Link>
      </p>
    </div>
  );
}
