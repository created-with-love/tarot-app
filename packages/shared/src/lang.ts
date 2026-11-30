export type Lang = 'uk' | 'en';
export const LANGS: Lang[] = ['uk', 'en'];
export const DEFAULT_LANG: Lang = 'uk';
/** Cookie that carries the UI language; the API reads it too (same origin through the proxy). */
export const LANG_COOKIE = 'lang';

export const isLang = (v: unknown): v is Lang => v === 'uk' || v === 'en';

/** A string in every supported language. */
export type L10n = Record<Lang, string>;
