import { cookies } from 'next/headers';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
  getSupabaseAdmin,
  isSupabaseNetworkError,
  isSupabaseTemporarilyUnreachable,
  markSupabaseUnreachable,
} from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/security/session-token';
import { readDatabase } from '@/lib/store/server-db';
import type { ITPersonnel, Profile } from '@/types';

export const STAFF_ROLES = ['it_support', 'it_lead', 'admin'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export interface StaffSession {
  profile: Profile;
  personnelRecord: ITPersonnel | null;
}

/**
 * Returns the authenticated IT staff member / administrator via signed local session cookie
 * or Supabase Auth session. Returns null when unauthenticated.
 */
export async function getCurrentUser(): Promise<StaffSession | null> {
  // 1. Verify signed local staff session cookie
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const payload = await verifySessionToken(rawToken);
    if (payload) {
      const db = readDatabase();
      const matchedProfile = db.profiles.find(
        (p) =>
          p.id === payload.uid &&
          p.is_active &&
          STAFF_ROLES.includes(p.role as StaffRole)
      );

      if (matchedProfile) {
        const personnelRecord =
          db.it_personnel.find(
            (itp) =>
              itp.profile_id === matchedProfile.id ||
              itp.email.toLowerCase() === matchedProfile.email.toLowerCase()
          ) || null;

        if (
          personnelRecord &&
          personnelRecord.account_status !== 'active' &&
          matchedProfile.role !== 'admin'
        ) {
          return null;
        }

        const cleanProfile: Profile = { ...matchedProfile };
        delete (cleanProfile as { password_hash?: string }).password_hash;
        return { profile: cleanProfile, personnelRecord };
      }
    }
  } catch (err) {
    console.warn('[Auth] Local session cookie lookup skipped:', err);
  }

  // 2. Verify Supabase Auth session when configured and reachable
  if (isSupabaseConfigured() && !isSupabaseTemporarilyUnreachable()) {
    try {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (error && isSupabaseNetworkError(error)) {
        markSupabaseUnreachable();
        return null;
      }

      if (user && !error) {
        const admin = getSupabaseAdmin() || supabase;
        const { data: profile } = await admin
          .from('profiles')
          .select('*')
          .or(`id.eq.${user.id},email.eq.${user.email}`)
          .maybeSingle();

        if (profile && profile.is_active && STAFF_ROLES.includes(profile.role as StaffRole)) {
          const { data: personnelRecord } = await admin
            .from('it_personnel')
            .select('*')
            .or(`profile_id.eq.${profile.id},email.eq.${profile.email}`)
            .maybeSingle();

          if (
            personnelRecord &&
            personnelRecord.account_status !== 'active' &&
            profile.role !== 'admin'
          ) {
            return null;
          }

          return {
            profile: profile as Profile,
            personnelRecord: (personnelRecord as ITPersonnel) || null,
          };
        }
      }
    } catch (err) {
      if (isSupabaseNetworkError(err)) {
        markSupabaseUnreachable();
      } else {
        console.warn('[Auth] Supabase getUser check error:', err);
      }
    }
  }

  return null;
}

export async function requireStaff(
  allowed: StaffRole[] = [...STAFF_ROLES]
): Promise<{ ok: true; session: StaffSession } | { ok: false; error: string }> {
  const session = await getCurrentUser();
  if (!session) {
    return { ok: false, error: 'Your session has expired. Please sign in again.' };
  }
  if (!allowed.includes(session.profile.role as StaffRole)) {
    return { ok: false, error: 'You are not authorised to perform this action.' };
  }
  return { ok: true, session };
}

export async function requireAdminSession(): Promise<
  { allowed: true; profile: Profile } | { allowed: false; error: string }
> {
  const session = await getCurrentUser();
  if (!session || !session.profile) {
    return { allowed: false, error: 'Authentication required. Please sign in.' };
  }
  if (session.profile.role !== 'admin') {
    return {
      allowed: false,
      error: 'Administrator privileges are required to perform this action.',
    };
  }
  return { allowed: true, profile: session.profile };
}

export function homeForRole(role: string): string {
  return role === 'admin' ? '/admin' : '/it';
}
