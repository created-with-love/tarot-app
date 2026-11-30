import { AsyncLocalStorage } from 'node:async_hooks';
import { DEFAULT_LANG, isLang, LANG_COOKIE, type Lang } from '@tarot/shared';
import type { NextFunction, Request, Response } from 'express';

/**
 * The UI language of the current request, without passing it through every call.
 * AsyncLocalStorage keeps a value for everything that runs (sync or async) inside
 * `store.run(...)` — here, the whole Nest pipeline of one request.
 */
const store = new AsyncLocalStorage<Lang>();

/** Express middleware: reads the `lang` cookie (set by the web app; it reaches us through the proxy). */
export function langMiddleware(req: Request, _res: Response, next: NextFunction) {
  const fromCookie: unknown = (req.cookies as Record<string, unknown> | undefined)?.[LANG_COOKIE];
  store.run(isLang(fromCookie) ? fromCookie : DEFAULT_LANG, next);
}

export const currentLang = (): Lang => store.getStore() ?? DEFAULT_LANG;

/** Picks the string for the request's language (or the explicitly given one). */
export const tr = (uk: string, en: string, lang: Lang = currentLang()) => (lang === 'en' ? en : uk);
