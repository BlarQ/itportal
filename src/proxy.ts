/*!
 * @license Proprietary — Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.
 * Built to support the IT team at JoeHan Network Marketing LTD. Not transferable to JoeHan; permitted for internal use by JoeHan only.
 */

import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/security/session-token';
import {
  isSupabaseNetworkError,
  isSupabaseTemporarilyUnreachable,
  markSupabaseUnreachable,
} from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/supabase/client';

/**
 * Route protection for the authenticated Admin / IT workspace.
 * Supports both signed local staff sessions and Supabase Auth sessions.
 * Public routes (/, /report, /track, /legal, /login, /forgot-password, /api/public/*) are excluded.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  // 1. Check signed local staff session cookie first (fast, resilient even if Supabase is unreachable)
  const localToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const localSession = await verifySessionToken(localToken);
  if (localSession) {
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }

  // 2. Check Supabase Auth session when configured and reachable
  if (isSupabaseConfigured() && !isSupabaseTemporarilyUnreachable()) {
    try {
      const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll();
            },
            setAll(cookiesToSet) {
              cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
              response = NextResponse.next({
                request,
              });
              cookiesToSet.forEach(({ name, value, options }) =>
                response.cookies.set(name, value, options)
              );
            },
          },
        }
      );

      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (error && isSupabaseNetworkError(error)) {
        markSupabaseUnreachable();
      } else if (user) {
        response.headers.set('Cache-Control', 'private, no-store');
        return response;
      }
    } catch (err) {
      if (isSupabaseNetworkError(err)) {
        markSupabaseUnreachable();
      } else {
        console.warn('[Proxy] Supabase auth check error:', err);
      }
    }
  }

  const loginUrl = new URL('/login', request.url);
  loginUrl.searchParams.set('next', request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ['/it', '/it/:path*', '/admin', '/admin/:path*'],
};
