import { DEFAULT_LANG, isLang, LANG_COOKIE, type Lang } from '@tarot/shared';

/** Picks the string for a language. Plain module: usable on the server and the client. */
export const pick = (lang: Lang, uk: string, en: string) => (lang === 'en' ? en : uk);

/** For client code outside React (e.g. the API client). */
export function langFromDocument(): Lang {
  if (typeof document === 'undefined') return DEFAULT_LANG;
  const v = new RegExp(`(?:^|; )${LANG_COOKIE}=([^;]*)`).exec(document.cookie)?.[1];
  return isLang(v) ? v : DEFAULT_LANG;
}

/** Quotes a question the way each language does it. */
export const quote = (text: string, lang: Lang) => (lang === 'en' ? `“${text}”` : `«${text}»`);
