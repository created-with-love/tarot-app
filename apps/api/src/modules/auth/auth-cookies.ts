import type { CookieOptions, Response } from 'express';
import {
  ACCESS_COOKIE,
  ACCESS_TTL_SEC,
  AUTH_COOKIE_PATH,
  REFRESH_COOKIE,
  REFRESH_TTL_SEC,
  SESSION_MARKER_COOKIE,
} from './auth.constants';
import type { TokenPair } from './tokens.service';

const base = (): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
});

export function setAuthCookies(res: Response, { access, refresh }: TokenPair) {
  res.cookie(ACCESS_COOKIE, access, { ...base(), path: '/', maxAge: ACCESS_TTL_SEC * 1000 });
  // The refresh token only travels to the auth endpoints.
  res.cookie(REFRESH_COOKIE, refresh, { ...base(), path: AUTH_COOKIE_PATH, maxAge: REFRESH_TTL_SEC * 1000 });
  // Non-secret marker so the Next.js middleware knows a session exists
  // (the refresh cookie is not sent to page routes because of its path).
  res.cookie(SESSION_MARKER_COOKIE, '1', { ...base(), path: '/', maxAge: REFRESH_TTL_SEC * 1000 });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...base(), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...base(), path: AUTH_COOKIE_PATH });
  res.clearCookie(SESSION_MARKER_COOKIE, { ...base(), path: '/' });
}
