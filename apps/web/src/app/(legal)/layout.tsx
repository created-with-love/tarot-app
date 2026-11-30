import Link from 'next/link';
import { LangSwitch } from '@/components/LangSwitch';
import { getTr } from '@/lib/i18n-server';

export default async function LegalLayout({ children }: { children: React.ReactNode }) {
  const { tr } = await getTr();
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:py-16">
      <div className="flex items-center justify-between">
        <Link href="/" className="font-display tracking-[0.2em] gold-text">
          ← {tr('АРКАНА', 'ARCANA')}
        </Link>
        <LangSwitch />
      </div>
      <article className="legal panel mt-6 rounded-2xl px-5 py-8 sm:px-9">{children}</article>
      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/privacy" className="hover:text-gold">{tr('Конфіденційність', 'Privacy')}</Link>
        <span className="mx-2 text-gold-dim">·</span>
        <Link href="/terms" className="hover:text-gold">{tr('Умови', 'Terms')}</Link>
      </p>
    </main>
  );
}
