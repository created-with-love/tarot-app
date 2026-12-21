'use client';

import Link from 'next/link';
import { useI18n } from '@/lib/i18n';

/**
 * Under a guest's finished reading, in place of follow-ups and sharing: what an account adds, and that this reading
 * comes along (the API moves it on sign-up or sign-in).
 */
export function GuestCta() {
  const { tr } = useI18n();
  return (
    <section className="mx-auto max-w-xl rounded-2xl border border-gold/30 bg-gold/5 p-5 text-center" aria-labelledby="guest-cta">
      <h2 id="guest-cta" className="font-display text-xl tracking-wide text-gold-bright">
        {tr('Карти сказали своє. Що далі?', 'The cards have spoken. What next?')}
      </h2>
      <p className="mt-2 text-muted">
        {tr(
          'Створіть безкоштовний акаунт: це гадання збережеться в історії, ви зможете поставити уточнення й поділитися ним, а нових гадань буде 3 на добу.',
          'Create a free account: this reading is kept in your history, you can ask follow-ups and share it, and you get 3 new readings a day.',
        )}
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        <Link href="/register?from=guest" className="btn-gold">
          {tr('Зберегти гадання', 'Keep this reading')}
        </Link>
        <Link href="/login?from=guest" className="btn-ghost">
          {tr('У мене вже є акаунт', 'I already have an account')}
        </Link>
      </div>
    </section>
  );
}
