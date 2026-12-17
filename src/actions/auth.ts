'use server';

import crypto from 'node:crypto';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { ensureStaffAuthUsersExist } from '@/lib/supabase/auth-admin';
import { requireStaff, getCurrentUser, homeForRole, STAFF_ROLES, type StaffRole } from '@/lib/auth';
import { loginSchema, requestPasswordResetOtpSchema, verifyOtpAndResetPasswordSchema } from '@/lib/validations';
import { generateUuid, mutateDatabase, readDatabase } from '@/lib/store/server-db';
import { sendPasswordResetOtpEmail } from '@/lib/notify/email';
import {
  syncPasswordResetOtpToSupabase,
  syncPasswordResetOtpUsedToSupabase,
  syncActivityLogInsertToSupabase,
} from '@/lib/supabase/db';
import { hashPassword } from '@/lib/security/password';
import type { PasswordResetOtp, Profile, TicketActivityLog } from '@/types';

/**
 * Signs in a staff member or administrator using Supabase Auth.
 * Authentication, password hashing, and session tokens are 100% managed by the Supabase database.
 */
export async function loginAction(rawInput: {
  email: string;
  password: string;
  rememberMe?: boolean;
  remember_me?: boolean;
}): Promise<{ ok: boolean; error?: string; user?: Profile; redirectTo?: string }> {
  const parsed = loginSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid credentials.' };
  }

  const email = parsed.data.email.trim().toLowerCase();
  const password = parsed.data.password;
  const isRememberMe = Boolean(rawInput.rememberMe ?? rawInput.remember_me);

  try {
    const supabase = await createServerSupabaseClient({ rememberMe: isRememberMe });
    const admin = getSupabaseAdmin() || supabase;

    // Attempt native Supabase Auth sign-in
    let { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    // If user is not yet created in Supabase Auth, attempt automatic staff provisioning
    if (error && error.message.includes('Invalid login credentials')) {
      await ensureStaffAuthUsersExist();
      const retry = await supabase.auth.signInWithPassword({ email, password });
      data = retry.data;
      error = retry.error;
    }

    if (error || !data.user) {
      return {
        ok: false,
        error: error?.message || 'Invalid official email or password.',
      };
    }

    // Fetch authorized staff profile from Supabase profiles table
    let { data: profile } = await admin
      .from('profiles')
      .select('*')
      .or(`id.eq.${data.user.id},email.eq.${email}`)
      .maybeSingle();

    // If profile row was not yet created, create it from auth metadata
    if (!profile) {
      const meta = data.user.user_metadata || {};
      const newProfile: Partial<Profile> = {
        id: data.user.id,
        email,
        full_name: meta.full_name || email.split('@')[0],
        staff_id: meta.staff_id || 'STAFF-001',
        role: (meta.role as StaffRole) || 'it_support',
        role_id: `role-${(meta.role as string) || 'it-support'}`,
        job_title: meta.job_title || 'IT Systems Specialist',
        phone: meta.phone || null,
        department_name: meta.department_name || 'IT Operations & Infrastructure',
        is_active: true,
      };

      await admin.from('profiles').upsert([newProfile]);
      profile = newProfile as Profile;
    }

    if (!STAFF_ROLES.includes(profile.role as StaffRole)) {
      await supabase.auth.signOut();
      return {
        ok: false,
        error: 'Access restricted to registered IT personnel and administrators.',
      };
    }

    if (!profile.is_active) {
      await supabase.auth.signOut();
      return {
        ok: false,
        error: 'This personnel account is deactivated. Contact the administrator.',
      };
    }

    const nowIso = new Date().toISOString();
    const loginLog: TicketActivityLog = {
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: profile.id,
      actor_name: profile.full_name,
      actor_role: profile.role,
      action: 'user_login',
      old_value: null,
      new_value: 'Active Session',
      description: `${profile.full_name} (${profile.email}) signed in to the IT dashboard.`,
      created_at: nowIso,
    };

    mutateDatabase((db) => {
      db.ticket_activity_logs.unshift(loginLog);
      return { ok: true };
    });

    try {
      await syncActivityLogInsertToSupabase(loginLog);
    } catch (err) {
      console.error('[Auth Action] Failed to sync login audit log:', err);
    }

    return {
      ok: true,
      user: profile as Profile,
      redirectTo: homeForRole(profile.role),
    };
  } catch (err: unknown) {
    console.error('[Auth Action] Sign-in exception:', err);
    return {
      ok: false,
      error: 'An error occurred during authentication. Please verify your connection.',
    };
  }
}

/**
 * Signs out the current user session via Supabase Auth.
 */
export async function logoutAction(): Promise<{ ok: boolean }> {
  try {
    const userSession = await getCurrentUser();
    if (userSession?.profile) {
      const nowIso = new Date().toISOString();
      const logoutLog: TicketActivityLog = {
        id: generateUuid('act'),
        ticket_id: 'system-audit',
        actor_id: userSession.profile.id,
        actor_name: userSession.profile.full_name,
        actor_role: userSession.profile.role,
        action: 'user_logout',
        old_value: 'Active Session',
        new_value: null,
        description: `${userSession.profile.full_name} (${userSession.profile.email}) signed out of the system.`,
        created_at: nowIso,
      };

      mutateDatabase((db) => {
        db.ticket_activity_logs.unshift(logoutLog);
        return { ok: true };
      });

      try {
        await syncActivityLogInsertToSupabase(logoutLog);
      } catch (err) {
        console.error('[Auth Action] Failed to sync logout audit log:', err);
      }
    }

    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
  } catch (err) {
    console.error('[Auth Action] Sign-out exception:', err);
  }
  return { ok: true };
}

/**
 * Requests a password reset via Supabase Auth email service.
 */
/**
 * Requests a 6-digit password reset OTP and emails it directly to the user.
 */
export async function requestPasswordResetOtpAction(rawEmail: string): Promise<{
  ok: boolean;
  error?: string;
  message?: string;
}> {
  const parsed = requestPasswordResetOtpSchema.safeParse({ email: rawEmail });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid email address.' };
  }

  const email = parsed.data.email.trim().toLowerCase();

  try {
    const admin = getSupabaseAdmin();
    let recipientName = 'Staff Member';

    // Verify account existence in Supabase
    if (admin) {
      const { data: profile } = await admin
        .from('profiles')
        .select('full_name')
        .ilike('email', email)
        .maybeSingle();

      if (profile?.full_name) {
        recipientName = profile.full_name;
      } else {
        const { data: users } = await admin.auth.admin.listUsers();
        const found = users?.users.find((u) => u.email?.toLowerCase() === email);
        if (!found) {
          return { ok: false, error: 'No registered personnel account found with this email address.' };
        }
        recipientName = found.user_metadata?.full_name || 'Staff Member';
      }
    }

    // Generate guaranteed 6-digit numeric OTP (100000 to 999999)
    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = crypto.createHash('sha256').update(otp).digest('hex');
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 mins

    const tokenRecord: PasswordResetOtp = {
      id: generateUuid('prt'),
      email,
      otp_hash: otpHash,
      expires_at: expiresAt,
      attempts: 0,
      used: false,
      created_at: nowIso,
    };

    // Store in Supabase and local DB fallback
    await syncPasswordResetOtpToSupabase(tokenRecord);
    mutateDatabase((db) => {
      if (!db.password_reset_tokens) db.password_reset_tokens = [];
      db.password_reset_tokens.push(tokenRecord);
      return { ok: true };
    });

    // Deliver directly to the user's email inbox
    await sendPasswordResetOtpEmail({
      to: email,
      name: recipientName,
      otp,
    });

    return {
      ok: true,
      message: 'A 6-digit verification code has been sent to your email inbox.',
    };
  } catch (err) {
    console.error('[Auth Action] Password reset request error:', err);
    return { ok: false, error: 'Could not send reset instructions. Please try again.' };
  }
}

/**
 * Verifies the 6-digit OTP code and updates the password directly in Supabase Auth.
 */
export async function verifyOtpAndResetPasswordAction(rawInput: {
  email: string;
  otp: string;
  new_password: string;
  confirm_password: string;
}): Promise<{ ok: boolean; error?: string; message?: string }> {
  const parsed = verifyOtpAndResetPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid input.' };
  }

  const { email, otp, new_password: newPassword } = parsed.data;
  const cleanEmail = email.trim().toLowerCase();
  const cleanOtp = otp.trim();
  const hash = crypto.createHash('sha256').update(cleanOtp).digest('hex');

  try {
    const admin = getSupabaseAdmin();
    let isValid = false;

    // Check token in Supabase
    if (admin) {
      const { data: token } = await admin
        .from('password_reset_tokens')
        .select('*')
        .ilike('email', cleanEmail)
        .eq('used', false)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (token && token.otp_hash === hash) {
        isValid = true;
        await syncPasswordResetOtpUsedToSupabase(token.id);
      }
    }

    // Local fallback check
    if (!isValid) {
      const db = readDatabase();
      const localToken = db.password_reset_tokens?.find(
        (t) =>
          t.email.toLowerCase() === cleanEmail &&
          !t.used &&
          new Date(t.expires_at) > new Date() &&
          t.otp_hash === hash
      );
      if (localToken) {
        isValid = true;
        localToken.used = true;
      }
    }

    if (!isValid) {
      return { ok: false, error: 'Invalid or expired 6-digit verification code. Please request a new code.' };
    }

    // Update password in Supabase Auth
    if (admin) {
      const { data: users } = await admin.auth.admin.listUsers();
      const foundUser = users?.users.find((u) => u.email?.toLowerCase() === cleanEmail);
      if (foundUser) {
        const { error: adminUpdateError } = await admin.auth.admin.updateUserById(foundUser.id, {
          password: newPassword,
        });
        if (adminUpdateError) {
          return { ok: false, error: adminUpdateError.message };
        }
      }
    }

    // Keep password hash updated in local db
    mutateDatabase((db) => {
      const prof = db.profiles.find((p) => p.email.toLowerCase() === cleanEmail);
      if (prof) {
        prof.password_hash = hashPassword(newPassword);
      }
      return { ok: true };
    });

    return {
      ok: true,
      message: 'Your password has been successfully reset. You may now sign in with your new password.',
    };
  } catch (err) {
    console.error('[Auth Action] Reset password exception:', err);
    return { ok: false, error: 'Password update failed. Please try again.' };
  }
}

/**
 * Updates the current staff member's profile details in Supabase database.
 */
export async function updateOwnProfileAction(input: {
  full_name: string;
  job_title: string;
  phone: string;
  department_id: string;
}): Promise<{ ok: boolean; error?: string; profile?: Profile }> {
  const auth = await requireStaff();
  if (!auth.ok) return { ok: false, error: auth.error };

  const supabase = await createServerSupabaseClient();
  const admin = getSupabaseAdmin() || supabase;

  try {
    const updatePayload = {
      full_name: input.full_name.trim(),
      job_title: input.job_title.trim(),
      phone: input.phone.trim() || null,
      department_id: input.department_id || null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await admin
      .from('profiles')
      .update(updatePayload)
      .eq('id', auth.session.profile.id)
      .select('*')
      .maybeSingle();

    if (error || !data) {
      // Fallback to local store mutation
      return mutateDatabase((db) => {
        const p = db.profiles.find((x) => x.id === auth.session.profile.id);
        if (p) {
          p.full_name = updatePayload.full_name;
          p.job_title = updatePayload.job_title;
          p.phone = updatePayload.phone;
          p.department_id = updatePayload.department_id;
        }
        return { ok: true, profile: auth.session.profile };
      });
    }

    return { ok: true, profile: data as Profile };
  } catch (err) {
    console.error('[Auth Action] updateOwnProfileAction exception:', err);
    return { ok: false, error: 'Could not update profile.' };
  }
}
