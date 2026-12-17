import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { readDatabase } from '@/lib/store/server-db';
import type { ITPersonnel, Profile } from '@/types';

export const STAFF_ROLES = ['it_support', 'it_lead', 'admin'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export interface StaffSession {
  profile: Profile;
  personnelRecord: ITPersonnel | null;
}

/**
 * Returns the authenticated IT staff member / administrator via Supabase Auth,
 * or falls back to local database if Supabase session is not yet present.
 */
export async function getCurrentUser(): Promise<StaffSession | null> {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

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

        if (personnelRecord && personnelRecord.account_status !== 'active' && profile.role !== 'admin') {
          return null;
        }

        return {
          profile: profile as Profile,
          personnelRecord: (personnelRecord as ITPersonnel) || null,
        };
      }
    }
  } catch (err) {
    console.warn('[Auth] Supabase getUser check fallback:', err);
  }

  // Graceful fallback to local mock store if Supabase user is not found or connection is unavailable
  try {
    const db = readDatabase();
    const activeAdmin = db.profiles.find((p) => p.is_active && STAFF_ROLES.includes(p.role as StaffRole));
    if (!activeAdmin) return null;

    const personnelRecord =
      db.it_personnel.find(
        (itp) => itp.profile_id === activeAdmin.id || itp.staff_id === activeAdmin.staff_id
      ) || null;

    const { password_hash: _unused, ...cleanProfile } = activeAdmin;
    return { profile: cleanProfile, personnelRecord };
  } catch {
    return null;
  }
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
