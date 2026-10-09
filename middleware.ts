import { withAuth } from 'next-auth/middleware';
import { NextResponse } from 'next/server';

export default withAuth(
  function middleware(req) {
    const token = req.nextauth.token as any;
    const { pathname } = req.nextUrl;

    // If user must change their password, only allow /account and /api/auth
    if (token?.mustChangePassword && pathname !== '/account' && !pathname.startsWith('/api/')) {
      const url = req.nextUrl.clone();
      url.pathname = '/account';
      url.searchParams.set('forced', '1');
      return NextResponse.redirect(url);
    }

    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ token }) => !!token,
    },
  },
);

export const config = {
  matcher: [
    '/((?!login|api/auth|api/prices|api/yahoo-search|api/init-timeframes|api/run-detection|api/debug-detection|api/fix-hindcopper|api/fix-ncc|_next/static|_next/image|favicon.ico).*)',
  ],
};
