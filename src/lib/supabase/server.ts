import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createServerSupabaseClient(options?: { rememberMe?: boolean }) {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options: cookieOptions }) => {
              const finalOptions = { ...cookieOptions };
              if (options?.rememberMe) {
                finalOptions.maxAge = 60 * 60 * 24 * 30; // 30 days persistent session
              }
              cookieStore.set(name, value, finalOptions);
            });
          } catch {
            // Called from a Server Component; cookie mutations handled in Server Actions / Proxy
          }
        },
      },
    }
  );
}

