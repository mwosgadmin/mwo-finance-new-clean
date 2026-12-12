/**
 * Sends anyone without a session cookie to /login. This is only the first, optimistic check — no database and no
 * token decoding here; every page and every save verifies the session and the approved-list role in src/lib/dal.
 */
import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC_PATHS = ['/login', '/api/auth'];
const SESSION_COOKIES = ['authjs.session-token', '__Secure-authjs.session-token'];

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) return NextResponse.next();
  // Auth.js may split a large session token across authjs.session-token.0, .1, …
  const signedIn = request.cookies.getAll().some((c) => SESSION_COOKIES.some((name) => c.name === name || c.name.startsWith(`${name}.`)));
  if (!signedIn) return NextResponse.redirect(new URL('/login', request.url));
  return NextResponse.next();
}

export const config = {
  // the tab icons have to load on the sign-in page too
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png).*)'],
};
