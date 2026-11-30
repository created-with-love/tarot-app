import type { CookieOptions, Response } from 'express';

export const ACCESS_COOKIE = 'at';
export const REFRESH_COOKIE = 'rt';
export const SESSION_MARKER = 'sess';

export const ACCESS_TTL_SEC = 15 * 60;
export const REFRESH_TTL_SEC = 30 * 24 * 60 * 60;

const base = (): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
});

export function setAuthCookies(res: Response, access: string, refresh: string) {
  res.cookie(ACCESS_COOKIE, access, { ...base(), path: '/', maxAge: ACCESS_TTL_SEC * 1000 });
  // Refresh token only travels to the auth endpoints.
  res.cookie(REFRESH_COOKIE, refresh, {
    ...base(),
    path: '/api/auth',
    maxAge: REFRESH_TTL_SEC * 1000,
  });
  // Non-secret marker so the Next.js middleware knows a session exists
  // (the refresh cookie is not sent to page routes because of its path).
  res.cookie(SESSION_MARKER, '1', { ...base(), path: '/', maxAge: REFRESH_TTL_SEC * 1000 });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...base(), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...base(), path: '/api/auth' });
  res.clearCookie(SESSION_MARKER, { ...base(), path: '/' });
}
