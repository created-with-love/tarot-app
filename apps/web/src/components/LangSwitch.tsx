'use client';

import { LANGS } from '@tarot/shared';
import { useI18n } from '@/lib/i18n';

const LABEL = { uk: 'УКР', en: 'ENG' } as const;
const NAME = { uk: 'Українська', en: 'English' } as const;

/** Two-option language toggle, pinned to the top-right corner of every page (see the root layout). */
export function LangSwitch({ className = '' }: { className?: string }) {
  const { lang, setLang, tr } = useI18n();
  return (
    <div role="group" aria-label={tr('Мова', 'Language')} className={`inline-flex rounded-full border border-gold/25 bg-bg/80 p-0.5 text-xs backdrop-blur-md ${className}`}>
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={lang === l}
          aria-label={NAME[l]}
          onClick={() => lang !== l && setLang(l)}
          className={`rounded-full px-2.5 py-1 font-display tracking-[0.12em] transition-colors ${
            lang === l ? 'bg-gold/15 text-gold-bright' : 'text-muted hover:text-text'
          }`}
        >
          {LABEL[l]}
        </button>
      ))}
    </div>
  );
}
