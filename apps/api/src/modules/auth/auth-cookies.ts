import type { CookieOptions, Response } from 'express';
import {
  ACCESS_COOKIE,
  ACCESS_TTL_SEC,
  AUTH_COOKIE_PATH,
  GUEST_COOKIE,
  GUEST_MARKER_COOKIE,
  GUEST_TTL_SEC,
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
  clearGuestCookies(res);
}

/**
 * A guest's claim cookie and marker (see GUEST_COOKIE). The claim must also reach the Google redirect endpoint, which
 * Google calls with a cross-site POST, so in production it is SameSite=None (like the sign-up page's invite cookie).
 */
export function setGuestCookies(res: Response, claim: string) {
  const crossSite: CookieOptions = process.env.NODE_ENV === 'production' ? { sameSite: 'none', secure: true } : {};
  res.cookie(GUEST_COOKIE, claim, { ...base(), ...crossSite, path: AUTH_COOKIE_PATH, maxAge: GUEST_TTL_SEC * 1000 });
  res.cookie(GUEST_MARKER_COOKIE, '1', { ...base(), path: '/', maxAge: GUEST_TTL_SEC * 1000 });
}

export function clearGuestCookies(res: Response) {
  const crossSite: CookieOptions = process.env.NODE_ENV === 'production' ? { sameSite: 'none', secure: true } : {};
  res.clearCookie(GUEST_COOKIE, { ...base(), ...crossSite, path: AUTH_COOKIE_PATH });
  res.clearCookie(GUEST_MARKER_COOKIE, { ...base(), path: '/' });
}
