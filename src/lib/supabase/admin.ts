import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured } from './client';

let cachedAdminClient: SupabaseClient | null = null;

const UNREACHABLE_COOLDOWN_MS = 60_000;
let supabaseUnreachableUntil = 0;

export function isSupabaseTemporarilyUnreachable(): boolean {
  return Date.now() < supabaseUnreachableUntil;
}

export function markSupabaseUnreachable(): void {
  supabaseUnreachableUntil = Date.now() + UNREACHABLE_COOLDOWN_MS;
}

export function isSupabaseNetworkError(err: unknown): boolean {
  if (!err) return false;
  const msg =
    typeof err === 'string'
      ? err
      : err instanceof Error
        ? err.message
        : typeof err === 'object' && 'message' in err
          ? String((err as { message?: unknown }).message ?? '')
          : '';
  const name =
    err instanceof Error
      ? err.name
      : typeof err === 'object' && 'name' in err
        ? String((err as { name?: unknown }).name ?? '')
        : '';
  const status =
    typeof err === 'object' && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : NaN;

  return (
    name === 'AuthRetryableFetchError' ||
    status === 0 ||
    /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|Failed to fetch|network/i.test(msg)
  );
}

/**
 * Returns a Supabase client with elevated administrative rights (service role),
 * or falls back to anon key if service role is not provided.
 * Returns null if Supabase environment variables are not configured or host is unreachable.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseConfigured() || isSupabaseTemporarilyUnreachable()) {
    return null;
  }

  if (cachedAdminClient) {
    return cachedAdminClient;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  cachedAdminClient = createClient(supabaseUrl, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return cachedAdminClient;
}
