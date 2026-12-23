/**
 * Signed session, 30-day trusted-device, and login-OTP challenge tokens (HMAC-SHA256)
 * using Web Crypto so the same code runs in Proxy, Server Components, Route Handlers,
 * and Server Actions.
 * Token format: base64url(JSON payload) + "." + base64url(signature)
 */

export const SESSION_COOKIE_NAME = 'joehan_staff_session';
export const TRUSTED_DEVICE_COOKIE_NAME = 'joehan_trusted_device';

export const SESSION_TTL_SECONDS = 60 * 60 * 10; // 10-hour standard session
export const SESSION_REMEMBER_TTL_SECONDS = 60 * 60 * 24 * 30; // 30-day hard cap
export const TRUSTED_DEVICE_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days exact (non-sliding)
export const LOGIN_CHALLENGE_TTL_SECONDS = 60 * 10; // 10-minute OTP challenge window

export type StaffRole = 'it_support' | 'it_lead' | 'admin';

export interface SessionPayload {
  kind?: 'session';
  uid: string;
  role: StaffRole;
  exp: number; // unix seconds
  iat: number;
}

export interface TrustedDevicePayload {
  kind: 'trusted_device';
  uid: string;
  email: string;
  exp: number; // unix seconds (fixed 30 days from OTP verification; never silently extended)
  iat: number;
}

export interface LoginChallengePayload {
  kind: 'login_challenge';
  cid: string; // matches LoginOtpToken.id in DB
  uid: string;
  email: string;
  role: StaffRole;
  rememberMe: boolean;
  exp: number; // unix seconds
  iat: number;
}

const encoder = new TextEncoder();

function getSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret && secret.length >= 32) {
    return secret;
  }
  const fallbackKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (fallbackKey && fallbackKey.length >= 32) {
    return `joehan-staff-session:${fallbackKey}`;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'SESSION_SECRET (minimum 32 characters) must be configured in production environment variables.'
    );
  }
  return 'joehan-it-service-desk-local-session-secret-fallback-2026';
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function getKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(getSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signPayload(payload: object): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign('HMAC', await getKey(), encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyPayload<T>(token: string | undefined | null): Promise<T | null> {
  if (!token || token.length > 2048) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  try {
    const valid = await crypto.subtle.verify(
      'HMAC',
      await getKey(),
      fromBase64Url(sig) as BufferSource,
      encoder.encode(body)
    );
    if (!valid) return null;
    return JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as T;
  } catch {
    return null;
  }
}

export async function signSessionToken(
  uid: string,
  role: StaffRole,
  ttlSeconds: number = SESSION_TTL_SECONDS
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    kind: 'session',
    uid,
    role,
    iat: now,
    exp: now + Math.max(60, Math.floor(ttlSeconds)),
  };
  return signPayload(payload);
}

export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionPayload | null> {
  const payload = await verifyPayload<SessionPayload>(token);
  if (!payload) return null;
  if (payload.kind && payload.kind !== 'session') return null;
  if (!payload.uid || !payload.role || typeof payload.exp !== 'number') return null;
  if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
  if (!['it_support', 'it_lead', 'admin'].includes(payload.role)) return null;
  return payload;
}

export async function signTrustedDeviceToken(
  uid: string,
  email: string,
  ttlSeconds: number = TRUSTED_DEVICE_TTL_SECONDS
): Promise<{ token: string; exp: number }> {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + ttlSeconds;
  const payload: TrustedDevicePayload = {
    kind: 'trusted_device',
    uid,
    email: email.trim().toLowerCase(),
    iat: now,
    exp,
  };
  return { token: await signPayload(payload), exp };
}

export async function verifyTrustedDeviceToken(
  token: string | undefined | null
): Promise<TrustedDevicePayload | null> {
  const payload = await verifyPayload<TrustedDevicePayload>(token);
  if (!payload) return null;
  if (payload.kind !== 'trusted_device') return null;
  if (!payload.uid || !payload.email || typeof payload.exp !== 'number') return null;
  if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
  return payload;
}

export async function signLoginChallengeToken(input: {
  cid: string;
  uid: string;
  email: string;
  role: StaffRole;
  rememberMe: boolean;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload: LoginChallengePayload = {
    kind: 'login_challenge',
    cid: input.cid,
    uid: input.uid,
    email: input.email.trim().toLowerCase(),
    role: input.role,
    rememberMe: input.rememberMe,
    iat: now,
    exp: now + LOGIN_CHALLENGE_TTL_SECONDS,
  };
  return signPayload(payload);
}

export async function verifyLoginChallengeToken(
  token: string | undefined | null
): Promise<LoginChallengePayload | null> {
  const payload = await verifyPayload<LoginChallengePayload>(token);
  if (!payload) return null;
  if (payload.kind !== 'login_challenge') return null;
  if (!payload.cid || !payload.uid || !payload.email || !payload.role) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)) return null;
  if (!['it_support', 'it_lead', 'admin'].includes(payload.role)) return null;
  return payload;
}
