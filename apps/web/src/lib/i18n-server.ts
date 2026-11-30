import 'server-only';
import { DEFAULT_LANG, isLang, LANG_COOKIE, type Lang } from '@tarot/shared';
import { cookies } from 'next/headers';
import { pick } from './i18n-core';

/** The UI language for this request (the middleware sets the cookie on the first visit). */
export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(v) ? v : DEFAULT_LANG;
}

export async function getTr() {
  const lang = await getLang();
  return { lang, tr: (uk: string, en: string) => pick(lang, uk, en) };
}
