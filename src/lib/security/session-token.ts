/**
 * Signed session tokens (HMAC-SHA256) using Web Crypto so the same code runs
 * in the Proxy and in Server Components / Route Handlers / Server Actions.
 * Token format: base64url(JSON payload) + "." + base64url(signature)
 */

export const SESSION_COOKIE_NAME = 'joehan_staff_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 10; // 10-hour working session
export const SESSION_REMEMBER_TTL_SECONDS = 60 * 60 * 24 * 30; // 30-day persistent session

export type StaffRole = 'it_support' | 'it_lead' | 'admin';

export interface SessionPayload {
  uid: string;
  role: StaffRole;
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

export async function signSessionToken(
  uid: string,
  role: StaffRole,
  ttlSeconds: number = SESSION_TTL_SECONDS
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = { uid, role, iat: now, exp: now + ttlSeconds };
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign('HMAC', await getKey(), encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifySessionToken(token: string | undefined | null): Promise<SessionPayload | null> {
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
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as SessionPayload;
    if (!payload.uid || !payload.role || typeof payload.exp !== 'number') return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (!['it_support', 'it_lead', 'admin'].includes(payload.role)) return null;
    return payload;
  } catch {
    return null;
  }
}
