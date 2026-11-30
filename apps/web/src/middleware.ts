import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC = ['/login', '/register', '/invite', '/privacy', '/terms', '/s'];

const LANG_COOKIE = 'lang'; // = LANG_COOKIE in @tarot/shared (not imported to keep the edge bundle small)

/** First visit: Ukrainian for uk/ru speakers and everyone without a preference, English for other languages. */
function detectLang(req: NextRequest) {
  const accept = req.headers.get('accept-language')?.toLowerCase() ?? '';
  const first = accept.split(',')[0]?.trim().slice(0, 2);
  return !first || first === 'uk' || first === 'ru' ? 'uk' : 'en';
}

/** Without a session, every page shows the "invitation only" gate (login). */
export function middleware(req: NextRequest) {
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
  if (hasSession && (pathname === '/login' || pathname === '/register')) {
    return NextResponse.redirect(new URL('/', req.url));
  }
  return next;
}

export const config = {
  matcher: ['/((?!api|_next|cards|favicon|icon|robots).*)'],
};
