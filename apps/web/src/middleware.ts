import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC = ['/login', '/register', '/invite', '/privacy', '/terms', '/s'];

const LANG_COOKIE = 'lang'; // = LANG_COOKIE in @tarot/shared (not imported to keep the edge bundle small)

/** First visit: Ukrainian for uk/ru speakers and everyone without a preference, English for other languages. */
function detectLang(req: NextRequest) {
  const accept = req.headers.get('accept-language')?.toLowerCase() ?? '';
  const first = accept.split(',')[0]?.trim().slice(0, 2);
  return !first || first === 'uk' || first === 'ru' ? 'uk' : 'en';
}

/**
 * Requests proxied to the API (the /api rewrite in next.config.ts).
 *
 * Vercel passes a client's own X-Forwarded-For through the rewrite unchanged, so the API
 * would rate-limit by whatever IP the client claims. Replace it with the address Vercel
 * itself saw (x-real-ip, which Vercel sets and clients can't override), and add the shared
 * secret that lets the API tell our proxy from direct calls to its Render URL.
 * The secret goes upstream only; it is never sent back to the browser.
 */
function forwardToApi(req: NextRequest) {
  const headers = new Headers(req.headers);
  const ip = req.headers.get('x-real-ip')?.trim();
  if (ip) headers.set('x-forwarded-for', ip);
  else headers.delete('x-forwarded-for');
  const secret = process.env.PROXY_SECRET;
  if (secret) headers.set('x-proxy-secret', secret);
  else headers.delete('x-proxy-secret');
  return NextResponse.next({ request: { headers } });
}

/** Without a session, every page shows the "invitation only" gate (login). */
export function middleware(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith('/api/')) return forwardToApi(req);
  if (req.cookies.has(LANG_COOKIE)) return gate(req, NextResponse.next());
  // Pass the detected language on to this very request too, so the first render is already in it.
  const lang = detectLang(req);
  const headers = new Headers(req.headers);
  headers.set('cookie', [req.headers.get('cookie'), `${LANG_COOKIE}=${lang}`].filter(Boolean).join('; '));
  const res = gate(req, NextResponse.next({ request: { headers } }));
  res.cookies.set(LANG_COOKIE, lang, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
  return res;
}

function gate(req: NextRequest, next: NextResponse) {
  const { pathname } = req.nextUrl;
  const hasSession = req.cookies.has('sess');
  const isPublic = PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!hasSession && !isPublic) {
    return NextResponse.redirect(new URL('/login', req.url));
  }
  // A guest (one reading, no account) may still open sign-in and sign-up: that's where their reading becomes theirs.
  const isGuest = req.cookies.has('guest');
  if (hasSession && !isGuest && (pathname === '/login' || pathname === '/register')) {
    return NextResponse.redirect(new URL('/', req.url));
  }
  return next;
}

export const config = {
  // /api is included only to fix up the headers proxied to the API (see forwardToApi).
  matcher: ['/api/:path*', '/((?!api|_next|cards|favicon|icon|robots).*)'],
};
