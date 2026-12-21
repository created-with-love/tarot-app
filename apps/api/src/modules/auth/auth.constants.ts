export const ACCESS_TTL_SEC = 15 * 60;
export const REFRESH_TTL_SEC = 30 * 24 * 60 * 60;

export const ACCESS_COOKIE = 'at';
/** Scoped to the auth endpoints (see auth-cookies.ts), so it never travels with ordinary requests. */
export const REFRESH_COOKIE = 'rt';
/** Non-secret "a session exists" flag for the Next.js middleware, which can't see the refresh cookie. */
export const SESSION_MARKER_COOKIE = 'sess';

/** Google Identity Services redirect mode: Google's double-submit CSRF cookie. */
export const GOOGLE_CSRF_COOKIE = 'g_csrf_token';
/** Short-lived cookie the sign-up page sets so the Google redirect keeps the invite token. */
export const GOOGLE_INVITE_COOKIE = 'gsi_invite';

/** Path the refresh cookie (and the Google invite cookie) are scoped to. */
export const AUTH_COOKIE_PATH = '/api/auth';

/**
 * A guest's claim on their readings: a signed guest id that survives the 15-minute access token, so signing up or in
 * later moves the guest's reading into the account. Scoped to the auth endpoints, like the refresh token.
 */
export const GUEST_COOKIE = 'gst';
/** Non-secret "this session is a guest" flag, so the Next.js middleware lets a guest open /login and /register. */
export const GUEST_MARKER_COOKIE = 'guest';
/** A guest session lasts this long; older guests are deleted with their readings. */
export const GUEST_TTL_SEC = 7 * 24 * 60 * 60;
