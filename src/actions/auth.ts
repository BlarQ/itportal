'use server';

import crypto from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { createClient as createStatelessSupabaseClient } from '@supabase/supabase-js';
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
import {
  loginSchema,
  requestPasswordResetOtpSchema,
  verifyLoginOtpSchema,
  verifyOtpAndResetPasswordSchema,
} from '@/lib/validations';
import { generateUuid, mutateDatabase, readDatabase } from '@/lib/store/server-db';
import { sendLoginOtpEmail, sendPasswordResetOtpEmail } from '@/lib/notify/email';
import {
  syncPasswordResetOtpToSupabase,
  syncPasswordResetOtpUsedToSupabase,
  syncActivityLogInsertToSupabase,
} from '@/lib/supabase/db';
import { burnPasswordCheck, hashPassword, verifyPassword } from '@/lib/security/password';
import {
  consumeRateLimit,
  getClientIp,
  RATE_LIMITS,
  resetRateLimit,
} from '@/lib/security/rate-limit';
import {
  LOGIN_CHALLENGE_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  SESSION_REMEMBER_TTL_SECONDS,
  SESSION_TTL_SECONDS,
  TRUSTED_DEVICE_COOKIE_NAME,
  TRUSTED_DEVICE_TTL_SECONDS,
  signLoginChallengeToken,
  signSessionToken,
  signTrustedDeviceToken,
  verifyLoginChallengeToken,
  verifyTrustedDeviceToken,
} from '@/lib/security/session-token';
import type { LoginOtpToken, PasswordResetOtp, Profile, TicketActivityLog } from '@/types';

const MAX_LOGIN_OTP_ATTEMPTS = 5;
const LOGIN_OTP_RESEND_COOLDOWN_MS = 30 * 1000;

async function getActionClientIp(): Promise<string> {
  try {
    return getClientIp(await headers());
  } catch {
    return 'local';
  }
}

async function setLocalSessionCookie(
  uid: string,
  role: StaffRole,
  ttlSeconds: number
): Promise<void> {
  const safeTtl = Math.max(60, Math.floor(ttlSeconds));
  const token = await signSessionToken(uid, role, safeTtl);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: safeTtl,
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

async function setTrustedDeviceCookie(uid: string, email: string): Promise<string> {
  const { token, exp } = await signTrustedDeviceToken(uid, email, TRUSTED_DEVICE_TTL_SECONDS);
  const cookieStore = await cookies();
  cookieStore.set(TRUSTED_DEVICE_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: TRUSTED_DEVICE_TTL_SECONDS,
  });
  return new Date(exp * 1000).toISOString();
}

async function clearTrustedDeviceCookie(): Promise<void> {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(TRUSTED_DEVICE_COOKIE_NAME);
  } catch {
    // Ignore cookie errors outside request context
  }
}

async function recordLoginAudit(profile: Profile, detail: string): Promise<void> {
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
    description: `${profile.full_name} (${profile.email}) ${detail}`,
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
 * Verifies staff email + password WITHOUT writing any browser auth cookies,
 * so 2-step OTP can never be bypassed before verification completes.
 */
async function verifyStaffCredentials(
  email: string,
  password: string
): Promise<{ ok: true; profile: Profile } | { ok: false; error: string }> {
  let shouldUseLocalFallback = !isSupabaseConfigured() || isSupabaseTemporarilyUnreachable();

  // 1. Try stateless Supabase Auth password verification when configured and reachable
  if (!shouldUseLocalFallback) {
    try {
      const statelessSupabase = createStatelessSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        }
      );
      const admin = getSupabaseAdmin() || statelessSupabase;

      let { data, error } = await statelessSupabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error && isSupabaseNetworkError(error)) {
        markSupabaseUnreachable();
        shouldUseLocalFallback = true;
      } else {
        if (error && error.message.includes('Invalid login credentials')) {
          await ensureStaffAuthUsersExist();
          const retry = await statelessSupabase.auth.signInWithPassword({ email, password });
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
          let { data: profile } = await admin
            .from('profiles')
            .select('*')
            .or(`id.eq.${data.user.id},email.eq.${email}`)
            .maybeSingle();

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
            return {
              ok: false,
              error: 'Access restricted to registered IT personnel and administrators.',
            };
          }

          if (!profile.is_active) {
            return {
              ok: false,
              error: 'This personnel account is deactivated. Contact the administrator.',
            };
          }

          return { ok: true, profile: profile as Profile };
        }
      }
    } catch (err: unknown) {
      if (isSupabaseNetworkError(err)) {
        markSupabaseUnreachable();
        shouldUseLocalFallback = true;
      } else {
        console.error('[Auth Action] Sign-in verification exception:', err);
        return {
          ok: false,
          error: 'An error occurred during authentication. Please verify your connection.',
        };
      }
    }
  }

  // 2. Local database credential verification fallback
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
  return { ok: true, profile: cleanProfile };
}

/**
 * Generates and emails a fresh 6-digit login OTP challenge for the given verified staff profile.
 */
async function createAndSendLoginOtpChallenge(
  profile: Profile,
  rememberMe: boolean
): Promise<{ ok: true; challengeToken: string } | { ok: false; error: string }> {
  const otp = crypto.randomInt(100000, 1000000).toString();
  const otpHash = crypto.createHash('sha256').update(otp).digest('hex');
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + LOGIN_CHALLENGE_TTL_SECONDS * 1000).toISOString();
  const cleanEmail = profile.email.trim().toLowerCase();

  const tokenRecord: LoginOtpToken = {
    id: generateUuid('lotp'),
    user_id: profile.id,
    email: cleanEmail,
    otp_hash: otpHash,
    expires_at: expiresAt,
    attempts: 0,
    used: false,
    created_at: nowIso,
  };

  const pruneBeforeMs = nowMs - 24 * 60 * 60 * 1000;
  mutateDatabase((db) => {
    const existing = (db.login_otp_tokens || []).filter(
      (t) => new Date(t.created_at).getTime() > pruneBeforeMs
    );
    // Invalidate any previous pending login OTPs for this account
    for (const item of existing) {
      if (item.email.toLowerCase() === cleanEmail && !item.used) {
        item.used = true;
      }
    }
    existing.push(tokenRecord);
    db.login_otp_tokens = existing;
    return { ok: true };
  });

  const mailRes = await sendLoginOtpEmail({
    to: cleanEmail,
    name: profile.full_name,
    otp,
    rememberFor30Days: rememberMe,
  });

  if (!mailRes.ok) {
    mutateDatabase((db) => {
      const target = db.login_otp_tokens?.find((t) => t.id === tokenRecord.id);
      if (target) target.used = true;
      return { ok: true };
    });
    return {
      ok: false,
      error: 'Unable to send your sign-in OTP email right now. Please check mail server connectivity and try again.',
    };
  }

  const challengeToken = await signLoginChallengeToken({
    cid: tokenRecord.id,
    uid: profile.id,
    email: cleanEmail,
    role: profile.role as StaffRole,
    rememberMe,
  });

  return { ok: true, challengeToken };
}

/**
 * Checks whether this browser currently holds a valid, non-expired 30-day trusted-device cookie.
 * Automatically clears expired/invalid tokens so the 30-day trust resets cleanly.
 */
export async function getTrustedDeviceStatusAction(): Promise<{
  trusted: boolean;
  email?: string;
  expiresAt?: string;
}> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(TRUSTED_DEVICE_COOKIE_NAME)?.value;
    if (!raw) {
      return { trusted: false };
    }

    const payload = await verifyTrustedDeviceToken(raw);
    if (!payload) {
      await clearTrustedDeviceCookie();
      return { trusted: false };
    }

    return {
      trusted: true,
      email: payload.email,
      expiresAt: new Date(payload.exp * 1000).toISOString(),
    };
  } catch {
    return { trusted: false };
  }
}

/**
 * Manually revokes this browser's 30-day trusted-device exemption so the next login requires OTP.
 */
export async function revokeTrustedDeviceAction(): Promise<{ ok: boolean }> {
  await clearTrustedDeviceCookie();
  return { ok: true };
}

/**
 * Step 1 of Staff Sign-In:
 * - Verifies official email & password.
 * - Requires a 6-digit email OTP by default on every sign-in.
 * - Only skips OTP if this browser holds a valid, non-expired 30-day trusted-device cookie
 *   created when the user explicitly ticked "Remember me for 30 days" (and has not unticked it).
 * - After 30 days expire, trust resets automatically and OTP is required again.
 */
export async function loginAction(rawInput: {
  email: string;
  password: string;
  rememberMe?: boolean;
  remember_me?: boolean;
}): Promise<{
  ok: boolean;
  requiresOtp?: boolean;
  trustedDeviceActive?: boolean;
  challengeToken?: string;
  email?: string;
  rememberMe?: boolean;
  message?: string;
  error?: string;
  user?: Profile;
  redirectTo?: string;
}> {
  const parsed = loginSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid credentials.' };
  }

  const email = parsed.data.email.trim().toLowerCase();
  const password = parsed.data.password;
  const isRememberMe = Boolean(rawInput.rememberMe ?? rawInput.remember_me);

  const ip = await getActionClientIp();
  const ipLimit = consumeRateLimit(
    `login:ip:${ip}`,
    RATE_LIMITS.loginPerIp.limit,
    RATE_LIMITS.loginPerIp.windowMs
  );
  const acctLimit = consumeRateLimit(
    `login:acct:${email}`,
    RATE_LIMITS.loginPerAccount.limit,
    RATE_LIMITS.loginPerAccount.windowMs
  );
  if (!ipLimit.allowed || !acctLimit.allowed) {
    const retryMins = Math.max(
      1,
      Math.ceil(Math.max(ipLimit.retryAfterSeconds, acctLimit.retryAfterSeconds) / 60)
    );
    return {
      ok: false,
      error: `Too many sign-in attempts. Please wait ${retryMins} minute(s) and try again.`,
    };
  }

  try {
    const verified = await verifyStaffCredentials(email, password);
    if (!verified.ok) {
      return { ok: false, error: verified.error };
    }

    const profile = verified.profile;
    const cookieStore = await cookies();
    const rawTrusted = cookieStore.get(TRUSTED_DEVICE_COOKIE_NAME)?.value;
    const trustedDevice = await verifyTrustedDeviceToken(rawTrusted);
    const nowSec = Math.floor(Date.now() / 1000);

    // Clear expired or invalid trusted-device cookie so the 30-day period resets cleanly
    if (rawTrusted && !trustedDevice) {
      await clearTrustedDeviceCookie();
    }

    const isMatchingTrustedDevice = Boolean(
      trustedDevice &&
        trustedDevice.uid === profile.id &&
        trustedDevice.email === profile.email.toLowerCase() &&
        trustedDevice.exp > nowSec
    );

    // Active 30-day trusted window: skip OTP, cap session strictly to the remaining trusted period (no silent extension).
    // Note: if user unchecked "Remember me (30 days)", we require OTP and only revoke the trusted-device cookie
    // once OTP verification succeeds in Step 2 (so a transient email failure never destroys an active trusted device).
    if (isRememberMe && isMatchingTrustedDevice && trustedDevice) {
      const remainingSeconds = Math.max(60, trustedDevice.exp - nowSec);
      const sessionTtl = Math.min(SESSION_REMEMBER_TTL_SECONDS, remainingSeconds);

      await setLocalSessionCookie(profile.id, profile.role as StaffRole, sessionTtl);
      resetRateLimit(`login:acct:${email}`);
      await recordLoginAudit(
        profile,
        `signed in to the IT dashboard using a remembered trusted device (valid until ${new Date(
          trustedDevice.exp * 1000
        ).toISOString()}).`
      );

      return {
        ok: true,
        requiresOtp: false,
        trustedDeviceActive: true,
        user: profile,
        redirectTo: homeForRole(profile.role),
      };
    }

    // Default security behavior: require 6-digit email OTP
    const challenge = await createAndSendLoginOtpChallenge(profile, isRememberMe);
    if (!challenge.ok) {
      return {
        ok: false,
        trustedDeviceActive: isMatchingTrustedDevice,
        error: challenge.error,
      };
    }

    return {
      ok: true,
      requiresOtp: true,
      trustedDeviceActive: isMatchingTrustedDevice,
      challengeToken: challenge.challengeToken,
      email: profile.email,
      rememberMe: isRememberMe,
      message: 'A 6-digit verification code has been sent to your email address.',
    };
  } catch (err) {
    console.error('[Auth Action] Sign-in exception:', err);
    return {
      ok: false,
      error: 'An error occurred during authentication. Please try again.',
    };
  }
}

/**
 * Step 2 of Staff Sign-In:
 * Verifies the 6-digit email OTP, issues the authenticated session cookie,
 * and (only if the user ticked "Remember me for 30 days") stores a fixed 30-day trusted-device cookie.
 */
export async function verifyLoginOtpAction(rawInput: {
  challengeToken: string;
  otp: string;
  rememberMe?: boolean;
}): Promise<{ ok: boolean; error?: string; user?: Profile; redirectTo?: string }> {
  const parsed = verifyLoginOtpSchema.safeParse({
    challenge_token: rawInput.challengeToken,
    otp: rawInput.otp,
    remember_me: rawInput.rememberMe,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid verification input.' };
  }

  const ip = await getActionClientIp();
  const otpLimit = consumeRateLimit(
    `login-otp:ip:${ip}`,
    RATE_LIMITS.otpVerifyPerIp.limit,
    RATE_LIMITS.otpVerifyPerIp.windowMs
  );
  if (!otpLimit.allowed) {
    return {
      ok: false,
      error: `Too many verification attempts. Please wait ${Math.max(1, Math.ceil(otpLimit.retryAfterSeconds / 60))} minute(s) and try again.`,
    };
  }

  try {
    const challenge = await verifyLoginChallengeToken(parsed.data.challenge_token);
    if (!challenge) {
      return {
        ok: false,
        error: 'Your sign-in verification session has expired. Please enter your credentials again.',
      };
    }

    const suppliedHashBuf = crypto
      .createHash('sha256')
      .update(parsed.data.otp.trim())
      .digest();

    const checkResult = mutateDatabase((db) => {
      const token = (db.login_otp_tokens || []).find(
        (t) =>
          t.id === challenge.cid &&
          t.user_id === challenge.uid &&
          t.email.toLowerCase() === challenge.email
      );

      if (!token || token.used) {
        return {
          ok: false as const,
          error: 'This verification code has already been used or invalidated. Please sign in again.',
        };
      }

      if (new Date(token.expires_at) <= new Date()) {
        token.used = true;
        return {
          ok: false as const,
          error: 'This 6-digit verification code has expired. Please request a new code.',
        };
      }

      if (token.attempts >= MAX_LOGIN_OTP_ATTEMPTS) {
        token.used = true;
        return {
          ok: false as const,
          error: 'Too many invalid attempts. Please request a new verification code.',
        };
      }

      const expectedHashBuf = Buffer.from(token.otp_hash, 'hex');
      const isMatch =
        expectedHashBuf.length === suppliedHashBuf.length &&
        crypto.timingSafeEqual(expectedHashBuf, suppliedHashBuf);

      if (!isMatch) {
        token.attempts += 1;
        const remaining = MAX_LOGIN_OTP_ATTEMPTS - token.attempts;
        if (remaining <= 0) {
          token.used = true;
          return {
            ok: false as const,
            error: 'Too many invalid attempts. Please request a new verification code.',
          };
        }
        return {
          ok: false as const,
          error: `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        };
      }

      token.used = true;
      return { ok: true as const };
    });

    if (!checkResult.ok) {
      return { ok: false, error: checkResult.error };
    }

    // Load active profile (local DB primary + Supabase fallback if needed)
    let profile: Profile | null = null;
    const db = readDatabase();
    const localProfile = db.profiles.find(
      (p) => p.id === challenge.uid || p.email.toLowerCase() === challenge.email
    );
    if (localProfile) {
      const cleanProfile: Profile = { ...localProfile };
      delete (cleanProfile as { password_hash?: string }).password_hash;
      profile = cleanProfile;
    } else {
      const admin = getSupabaseAdmin();
      if (admin) {
        try {
          const { data } = await admin
            .from('profiles')
            .select('*')
            .or(`id.eq.${challenge.uid},email.eq.${challenge.email}`)
            .maybeSingle();
          if (data) profile = data as Profile;
        } catch (err) {
          if (isSupabaseNetworkError(err)) markSupabaseUnreachable();
        }
      }
    }

    if (!profile || !profile.is_active || !STAFF_ROLES.includes(profile.role as StaffRole)) {
      return {
        ok: false,
        error: 'This personnel account is inactive or unauthorized. Contact the administrator.',
      };
    }

    const shouldRemember30Days =
      typeof rawInput.rememberMe === 'boolean' ? rawInput.rememberMe : challenge.rememberMe;

    if (shouldRemember30Days) {
      const trustedUntil = await setTrustedDeviceCookie(profile.id, profile.email);
      await setLocalSessionCookie(profile.id, profile.role as StaffRole, SESSION_REMEMBER_TTL_SECONDS);
      await recordLoginAudit(
        profile,
        `signed in via 6-digit email OTP and enabled 30-day device trust (expires ${trustedUntil}).`
      );
    } else {
      await clearTrustedDeviceCookie();
      await setLocalSessionCookie(profile.id, profile.role as StaffRole, SESSION_TTL_SECONDS);
      await recordLoginAudit(profile, 'signed in to the IT dashboard via 6-digit email OTP.');
    }

    resetRateLimit(`login:acct:${profile.email.toLowerCase()}`);

    return {
      ok: true,
      user: profile,
      redirectTo: homeForRole(profile.role),
    };
  } catch (err) {
    console.error('[Auth Action] Verify login OTP exception:', err);
    return { ok: false, error: 'Could not verify your code. Please try again.' };
  }
}

/**
 * Resends a fresh 6-digit login OTP for an active sign-in challenge (with 30s server cooldown).
 */
export async function resendLoginOtpAction(rawInput: {
  challengeToken: string;
  rememberMe?: boolean;
}): Promise<{ ok: boolean; challengeToken?: string; message?: string; error?: string }> {
  try {
    const challenge = await verifyLoginChallengeToken(rawInput.challengeToken);
    if (!challenge) {
      return {
        ok: false,
        error: 'Your sign-in session expired. Please enter your email and password again.',
      };
    }

    const db = readDatabase();
    const currentToken = (db.login_otp_tokens || []).find((t) => t.id === challenge.cid);
    if (currentToken) {
      const elapsed = Date.now() - new Date(currentToken.created_at).getTime();
      if (elapsed < LOGIN_OTP_RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((LOGIN_OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
        return {
          ok: false,
          error: `Please wait ${waitSec} second${waitSec === 1 ? '' : 's'} before requesting another code.`,
        };
      }
    }

    const localProfile = db.profiles.find(
      (p) => p.id === challenge.uid || p.email.toLowerCase() === challenge.email
    );
    if (!localProfile || !localProfile.is_active) {
      return { ok: false, error: 'Account not found or inactive.' };
    }

    const cleanProfile: Profile = { ...localProfile };
    delete (cleanProfile as { password_hash?: string }).password_hash;

    const rememberMe =
      typeof rawInput.rememberMe === 'boolean' ? rawInput.rememberMe : challenge.rememberMe;
    const nextChallenge = await createAndSendLoginOtpChallenge(cleanProfile, rememberMe);
    if (!nextChallenge.ok) {
      return { ok: false, error: nextChallenge.error };
    }

    return {
      ok: true,
      challengeToken: nextChallenge.challengeToken,
      message: 'A new 6-digit verification code has been sent to your email.',
    };
  } catch (err) {
    console.error('[Auth Action] Resend login OTP exception:', err);
    return { ok: false, error: 'Failed to resend verification code. Please try again.' };
  }
}

/**
 * Signs out the current user session (clears signed session cookie & Supabase session).
 * Preserves an active 30-day trusted-device cookie until its 30-day window expires
 * or the user manually resets/unticks it.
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

  const ip = await getActionClientIp();
  const ipLimit = consumeRateLimit(
    `reset-otp:ip:${ip}`,
    RATE_LIMITS.passwordResetPerIp.limit,
    RATE_LIMITS.passwordResetPerIp.windowMs
  );
  const acctLimit = consumeRateLimit(
    `reset-otp:acct:${email}`,
    RATE_LIMITS.passwordResetPerAccount.limit,
    RATE_LIMITS.passwordResetPerAccount.windowMs
  );
  if (!ipLimit.allowed || !acctLimit.allowed) {
    const retryMins = Math.max(
      1,
      Math.ceil(Math.max(ipLimit.retryAfterSeconds, acctLimit.retryAfterSeconds) / 60)
    );
    return {
      ok: false,
      error: `Too many password reset requests. Please wait ${retryMins} minute(s) and try again.`,
    };
  }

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
 * and the local database, revoking any remembered 30-day device trust so next login requires OTP.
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

  const ip = await getActionClientIp();
  const verifyLimit = consumeRateLimit(
    `reset-verify:ip:${ip}`,
    RATE_LIMITS.otpVerifyPerIp.limit,
    RATE_LIMITS.otpVerifyPerIp.windowMs
  );
  if (!verifyLimit.allowed) {
    return {
      ok: false,
      error: `Too many verification attempts. Please wait ${Math.max(1, Math.ceil(verifyLimit.retryAfterSeconds / 60))} minute(s) and try again.`,
    };
  }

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

    // Security: reset trusted-device exemption on password reset
    await clearTrustedDeviceCookie();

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
