'use server';

import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
  getSupabaseAdmin,
  isSupabaseNetworkError,
  isSupabaseTemporarilyUnreachable,
  markSupabaseUnreachable,
} from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/supabase/client';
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
import { burnPasswordCheck, hashPassword, verifyPassword } from '@/lib/security/password';
import {
  SESSION_COOKIE_NAME,
  SESSION_REMEMBER_TTL_SECONDS,
  SESSION_TTL_SECONDS,
  signSessionToken,
} from '@/lib/security/session-token';
import type { PasswordResetOtp, Profile, TicketActivityLog } from '@/types';

async function setLocalSessionCookie(
  uid: string,
  role: StaffRole,
  rememberMe: boolean
): Promise<void> {
  const ttlSeconds = rememberMe ? SESSION_REMEMBER_TTL_SECONDS : SESSION_TTL_SECONDS;
  const token = await signSessionToken(uid, role, ttlSeconds);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ttlSeconds,
  });
}

async function clearLocalSessionCookie(): Promise<void> {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(SESSION_COOKIE_NAME);
  } catch {
    // Ignore cookie errors outside request context
  }
}

async function recordLoginAudit(profile: Profile): Promise<void> {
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
}

/**
 * Signs in a staff member or administrator via Supabase Auth when reachable,
 * or falls back seamlessly to local database scrypt verification + signed HMAC session cookie.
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

  let shouldUseLocalFallback = !isSupabaseConfigured() || isSupabaseTemporarilyUnreachable();

  // 1. Try native Supabase Auth when configured and reachable
  if (!shouldUseLocalFallback) {
    try {
      const supabase = await createServerSupabaseClient({ rememberMe: isRememberMe });
      const admin = getSupabaseAdmin() || supabase;

      let { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error && isSupabaseNetworkError(error)) {
        markSupabaseUnreachable();
        shouldUseLocalFallback = true;
      } else {
        // If user is not yet created in Supabase Auth, attempt automatic staff provisioning
        if (error && error.message.includes('Invalid login credentials')) {
          await ensureStaffAuthUsersExist();
          const retry = await supabase.auth.signInWithPassword({ email, password });
          data = retry.data;
          error = retry.error;
        }

        if (error && isSupabaseNetworkError(error)) {
          markSupabaseUnreachable();
          shouldUseLocalFallback = true;
        } else if (error || !data.user) {
          return {
            ok: false,
            error: error?.message || 'Invalid official email or password.',
          };
        } else {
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

          await setLocalSessionCookie(profile.id, profile.role as StaffRole, isRememberMe);
          await recordLoginAudit(profile as Profile);

          return {
            ok: true,
            user: profile as Profile,
            redirectTo: homeForRole(profile.role),
          };
        }
      }
    } catch (err: unknown) {
      if (isSupabaseNetworkError(err)) {
        markSupabaseUnreachable();
        shouldUseLocalFallback = true;
      } else {
        console.error('[Auth Action] Sign-in exception:', err);
        return {
          ok: false,
          error: 'An error occurred during authentication. Please verify your connection.',
        };
      }
    }
  }

  // 2. Local database authentication fallback (when Supabase is unconfigured or unreachable)
  try {
    const db = readDatabase();
    const localProfile = db.profiles.find((p) => p.email.toLowerCase() === email);

    if (!localProfile) {
      burnPasswordCheck(password);
      return {
        ok: false,
        error: 'Invalid official email or password.',
      };
    }

    if (!localProfile.password_hash) {
      return {
        ok: false,
        error: 'No password is set for this account yet. Use "Forgot password?" to set one via email OTP.',
      };
    }

    const validPassword = verifyPassword(password, localProfile.password_hash);
    if (!validPassword) {
      return {
        ok: false,
        error: 'Invalid official email or password.',
      };
    }

    if (!STAFF_ROLES.includes(localProfile.role as StaffRole)) {
      return {
        ok: false,
        error: 'Access restricted to registered IT personnel and administrators.',
      };
    }

    if (!localProfile.is_active) {
      return {
        ok: false,
        error: 'This personnel account is deactivated. Contact the administrator.',
      };
    }

    const cleanProfile: Profile = { ...localProfile };
    delete (cleanProfile as { password_hash?: string }).password_hash;
    await setLocalSessionCookie(cleanProfile.id, cleanProfile.role as StaffRole, isRememberMe);
    await recordLoginAudit(cleanProfile);

    return {
      ok: true,
      user: cleanProfile,
      redirectTo: homeForRole(cleanProfile.role),
    };
  } catch (err) {
    console.error('[Auth Action] Local sign-in exception:', err);
    return {
      ok: false,
      error: 'An error occurred during authentication. Please try again.',
    };
  }
}

/**
 * Signs out the current user session (clears signed local cookie and Supabase session).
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

    await clearLocalSessionCookie();

    if (isSupabaseConfigured() && !isSupabaseTemporarilyUnreachable()) {
      const supabase = await createServerSupabaseClient();
      await supabase.auth.signOut();
    }
  } catch (err) {
    console.error('[Auth Action] Sign-out exception:', err);
  }
  return { ok: true };
}

/**
 * Requests a 6-digit password reset OTP and emails it directly to the user.
 * Checks Supabase when reachable and falls back to the local personnel database.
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
    let recipientName: string | null = null;

    // 1. Check Supabase first if configured and reachable
    if (admin) {
      try {
        const { data: profile, error: profErr } = await admin
          .from('profiles')
          .select('full_name, is_active')
          .ilike('email', email)
          .maybeSingle();

        if (profErr && isSupabaseNetworkError(profErr)) {
          markSupabaseUnreachable();
        } else if (profile?.full_name) {
          if (profile.is_active === false) {
            return { ok: false, error: 'This personnel account is deactivated. Contact the administrator.' };
          }
          recipientName = profile.full_name;
        } else if (!profErr) {
          const { data: users, error: listErr } = await admin.auth.admin.listUsers();
          if (listErr && isSupabaseNetworkError(listErr)) {
            markSupabaseUnreachable();
          } else {
            const found = users?.users.find((u) => u.email?.toLowerCase() === email);
            if (found) {
              recipientName = found.user_metadata?.full_name || 'Staff Member';
            }
          }
        }
      } catch (err) {
        if (isSupabaseNetworkError(err)) {
          markSupabaseUnreachable();
        }
      }
    }

    // 2. Fall back to local database (profiles + registered it_personnel)
    if (!recipientName) {
      const db = readDatabase();
      const localProfile = db.profiles.find((p) => p.email.toLowerCase() === email);
      const localPersonnel = db.it_personnel.find((p) => p.email.toLowerCase() === email);

      if (localProfile) {
        if (!localProfile.is_active) {
          return { ok: false, error: 'This personnel account is deactivated. Contact the administrator.' };
        }
        recipientName = localProfile.full_name;
      } else if (localPersonnel) {
        if (localPersonnel.account_status !== 'active') {
          return { ok: false, error: 'This personnel account is inactive. Contact the administrator.' };
        }
        recipientName = localPersonnel.full_name;
      }
    }

    if (!recipientName) {
      return { ok: false, error: 'No registered personnel account found with this email address.' };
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

    // Store in local DB and best-effort sync to Supabase
    mutateDatabase((db) => {
      if (!db.password_reset_tokens) db.password_reset_tokens = [];
      db.password_reset_tokens.push(tokenRecord);
      return { ok: true };
    });

    try {
      await syncPasswordResetOtpToSupabase(tokenRecord);
    } catch {
      // Non-fatal: local OTP store is authoritative fallback
    }

    // Deliver directly to the user's email inbox
    const mailRes = await sendPasswordResetOtpEmail({
      to: email,
      name: recipientName,
      otp,
    });

    if (!mailRes.ok) {
      return {
        ok: false,
        error: 'Unable to send the verification code email right now. Please check your mail server connection and try again.',
      };
    }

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
 * Verifies the 6-digit OTP code and updates the password in both Supabase Auth (when reachable)
 * and the local database so the user can sign in immediately.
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

    // 1. Check token in Supabase when reachable
    if (admin) {
      try {
        const { data: token, error: tokenErr } = await admin
          .from('password_reset_tokens')
          .select('*')
          .ilike('email', cleanEmail)
          .eq('used', false)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (tokenErr && isSupabaseNetworkError(tokenErr)) {
          markSupabaseUnreachable();
        } else if (token && token.otp_hash === hash) {
          isValid = true;
          await syncPasswordResetOtpUsedToSupabase(token.id);
        }
      } catch (err) {
        if (isSupabaseNetworkError(err)) {
          markSupabaseUnreachable();
        }
      }
    }

    // 2. Check & persist consumption in local DB
    if (!isValid) {
      const localCheck = mutateDatabase((db) => {
        const now = new Date();
        const matchingTokens = (db.password_reset_tokens || []).filter(
          (t) =>
            t.email.toLowerCase() === cleanEmail &&
            !t.used &&
            new Date(t.expires_at) > now &&
            t.otp_hash === hash
        );
        const latestMatch = matchingTokens[matchingTokens.length - 1];
        if (!latestMatch) {
          return { matched: false };
        }
        latestMatch.used = true;
        return { matched: true };
      });
      if (localCheck.matched) {
        isValid = true;
      }
    }

    if (!isValid) {
      return { ok: false, error: 'Invalid or expired 6-digit verification code. Please request a new code.' };
    }

    // 3. Best-effort update password in Supabase Auth if reachable
    const liveAdmin = getSupabaseAdmin();
    if (liveAdmin) {
      try {
        const { data: users, error: listErr } = await liveAdmin.auth.admin.listUsers();
        if (listErr && isSupabaseNetworkError(listErr)) {
          markSupabaseUnreachable();
        } else {
          const foundUser = users?.users.find((u) => u.email?.toLowerCase() === cleanEmail);
          if (foundUser) {
            const { error: adminUpdateError } = await liveAdmin.auth.admin.updateUserById(foundUser.id, {
              password: newPassword,
            });
            if (adminUpdateError && !isSupabaseNetworkError(adminUpdateError)) {
              return { ok: false, error: adminUpdateError.message };
            }
          }
        }
      } catch (err) {
        if (isSupabaseNetworkError(err)) {
          markSupabaseUnreachable();
        }
      }
    }

    // 4. Persist password hash in local DB (and ensure profile exists if user is in it_personnel)
    const newHash = hashPassword(newPassword);
    mutateDatabase((db) => {
      const prof = db.profiles.find((p) => p.email.toLowerCase() === cleanEmail);
      if (prof) {
        prof.password_hash = newHash;
        prof.is_active = true;
      } else {
        const itp = db.it_personnel.find((p) => p.email.toLowerCase() === cleanEmail);
        if (itp) {
          const newProfileId = itp.profile_id || generateUuid('usr');
          itp.profile_id = newProfileId;
          db.profiles.push({
            id: newProfileId,
            full_name: itp.full_name,
            staff_id: itp.staff_id,
            email: cleanEmail,
            department_id: 'dept-it',
            department_name: itp.department_unit || 'IT Support',
            role_id: 'role-it-support',
            role: 'it_support',
            job_title: itp.designation,
            phone: itp.contact_phone,
            avatar_url: itp.avatar_url,
            is_active: itp.account_status === 'active',
            password_hash: newHash,
            created_at: new Date().toISOString(),
          });
        }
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
 * Updates the current staff member's profile details in Supabase database (with local store persistence).
 */
export async function updateOwnProfileAction(input: {
  full_name: string;
  job_title: string;
  phone: string;
  department_id: string;
}): Promise<{ ok: boolean; error?: string; profile?: Profile }> {
  const auth = await requireStaff();
  if (!auth.ok) return { ok: false, error: auth.error };

  const updatePayload = {
    full_name: input.full_name.trim(),
    job_title: input.job_title.trim(),
    phone: input.phone.trim() || null,
    department_id: input.department_id || null,
    updated_at: new Date().toISOString(),
  };

  // Persist to local store
  const localResult = mutateDatabase((db) => {
    const p = db.profiles.find((x) => x.id === auth.session.profile.id);
    if (p) {
      p.full_name = updatePayload.full_name;
      p.job_title = updatePayload.job_title;
      p.phone = updatePayload.phone;
      p.department_id = updatePayload.department_id;
      const clean: Profile = { ...p };
      delete (clean as { password_hash?: string }).password_hash;
      return { ok: true, profile: clean };
    }
    return { ok: true, profile: auth.session.profile };
  });

  // Best-effort sync to Supabase
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('profiles')
        .update(updatePayload)
        .eq('id', auth.session.profile.id)
        .select('*')
        .maybeSingle();

      if (error && isSupabaseNetworkError(error)) {
        markSupabaseUnreachable();
      } else if (data) {
        return { ok: true, profile: data as Profile };
      }
    } catch (err) {
      if (isSupabaseNetworkError(err)) {
        markSupabaseUnreachable();
      } else {
        console.error('[Auth Action] updateOwnProfileAction sync exception:', err);
      }
    }
  }

  return localResult;
}
