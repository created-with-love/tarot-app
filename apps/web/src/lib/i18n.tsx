'use client';

import { LANG_COOKIE, type Lang } from '@tarot/shared';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { pick } from './i18n-core';

export { langFromDocument, pick } from './i18n-core';

/**
 * UI language. Two languages only, so strings live next to the code as tr('укр', 'eng')
 * instead of a keyed dictionary. The choice is kept in the `lang` cookie: server components
 * read it for SSR, and the API reads it (same origin through the proxy) for its messages.
 */
export function saveLangCookie(lang: Lang) {
  document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

interface I18n {
  lang: Lang;
  tr: (uk: string, en: string) => string;
  setLang: (lang: Lang) => void;
  /** BCP 47 locale for dates and speech recognition. */
  locale: string;
}

const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, setLangState] = useState(initial);
  const router = useRouter();
  const setLang = useCallback(
    (next: Lang) => {
      saveLangCookie(next);
      setLangState(next);
      document.documentElement.lang = next;
      router.refresh(); // re-render server components (metadata, legal pages) in the new language
    },
    [router],
  );
  const value = useMemo<I18n>(
    () => ({ lang, setLang, tr: (uk, en) => pick(lang, uk, en), locale: lang === 'en' ? 'en-GB' : 'uk-UA' }),
    [lang, setLang],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n outside I18nProvider');
  return v;
}
