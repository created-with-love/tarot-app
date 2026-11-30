'use client';

import { motion } from 'motion/react';
import Link from 'next/link';
import { CardBack } from '@/components/CardBack';
import { useI18n } from '@/lib/i18n';

/** Shared mystical frame for the login / invite pages. */
export function AuthFrame({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const { tr } = useI18n();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="relative mb-8 h-36 w-44" aria-hidden>
        {[-14, 0, 14].map((r, i) => (
          <motion.div
            key={r}
            className="absolute left-1/2 top-0 h-36 w-[84px] -ml-[42px] origin-bottom"
            initial={{ rotate: 0, opacity: 0, y: 10 }}
            animate={{ rotate: r, opacity: 1, y: 0 }}
            transition={{ delay: 0.15 * i, type: 'spring', damping: 14 }}
          >
            <div className="h-full w-full overflow-hidden rounded-md shadow-[0_10px_30px_-8px_black]">
              <CardBack />
            </div>
          </motion.div>
        ))}
      </div>
      <motion.div
        className="panel w-full max-w-sm rounded-2xl px-6 py-8"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <h1 className="text-center font-display text-3xl tracking-wide gold-text">{title}</h1>
        {/* Two lines reserved: the Ukrainian subtitle wraps, the English one doesn't, and the form below shouldn't jump on a language switch */}
        {subtitle && <p className="mt-2 flex min-h-[2lh] items-center justify-center text-center italic text-muted">{subtitle}</p>}
        <div className="ornament my-5 text-xs">✦</div>
        {children}
      </motion.div>
      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/privacy" className="hover:text-gold">{tr('Конфіденційність', 'Privacy')}</Link>
        <span className="mx-2 text-gold-dim">·</span>
        <Link href="/terms" className="hover:text-gold">{tr('Умови', 'Terms')}</Link>
      </p>
    </main>
  );
}

export function Field(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const { label, ...rest } = props;
  return (
    <label className="block">
      <span className="mb-1 block font-display text-sm tracking-wide text-gold-dim">{label}</span>
      <input className="field" {...rest} />
    </label>
  );
}
