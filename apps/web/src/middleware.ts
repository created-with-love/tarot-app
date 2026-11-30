import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC = ['/login', '/register', '/invite', '/privacy', '/terms', '/s'];

/** Without a session, every page shows the "invitation only" gate (login). */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = req.cookies.has('sess');
  const isPublic = PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!hasSession && !isPublic) {
    return NextResponse.redirect(new URL('/login', req.url));
  }
  if (hasSession && (pathname === '/login' || pathname === '/register')) {
    return NextResponse.redirect(new URL('/', req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next|cards|favicon|icon|robots).*)'],
};
