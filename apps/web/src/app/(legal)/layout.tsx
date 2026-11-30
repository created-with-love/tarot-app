import Link from 'next/link';

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:py-16">
      <Link href="/" className="font-display tracking-[0.2em] gold-text">
        ← АРКАНА
      </Link>
      <article className="legal panel mt-6 rounded-2xl px-5 py-8 sm:px-9">{children}</article>
      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/privacy" className="hover:text-gold">Конфіденційність</Link>
        <span className="mx-2 text-gold-dim">·</span>
        <Link href="/terms" className="hover:text-gold">Умови</Link>
      </p>
    </main>
  );
}
