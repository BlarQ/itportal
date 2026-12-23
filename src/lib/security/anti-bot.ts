import crypto from 'node:crypto';

/**
 * Anti-bot protection for the public form:
 *  1. Signed form token (issued by the server) with a minimum fill time and expiry.
 *  2. Honeypot field that real users never see.
 *  3. Optional Cloudflare Turnstile CAPTCHA when TURNSTILE_SECRET_KEY is configured.
 */

const MIN_FILL_MS = Number(process.env.FORM_MIN_FILL_MS ?? 3000);
const MAX_TOKEN_AGE_MS = 2 * 60 * 60 * 1000;
export const HONEYPOT_FIELD = 'company_website';

function secret(): string {
  const s = process.env.SESSION_SECRET?.trim();
  if (s && s.length >= 32) {
    return s;
  }
  const fallbackKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (fallbackKey && fallbackKey.length >= 32) {
    return `joehan-form-token:${fallbackKey}`;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'SESSION_SECRET (minimum 32 characters) must be configured in production environment variables.'
    );
  }
  return 'default-dev-session-secret-joehan-service-desk-32-chars-long';
}

function sign(value: string): string {
  return crypto.createHmac('sha256', secret()).update(`form:${value}`).digest('base64url');
}

export function issueFormToken(): string {
  const issuedAt = Date.now().toString();
  const nonce = crypto.randomBytes(8).toString('base64url');
  const body = `${issuedAt}.${nonce}`;
  return `${body}.${sign(body)}`;
}

export function verifyFormToken(token: unknown): { ok: true } | { ok: false; error: string } {
  if (typeof token !== 'string' || token.length > 200) return { ok: false, error: 'Form session is invalid. Please reload the page.' };
  const [issuedAt, nonce, sig] = token.split('.');
  if (!issuedAt || !nonce || !sig) return { ok: false, error: 'Form session is invalid. Please reload the page.' };
  const expected = sign(`${issuedAt}.${nonce}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Form session is invalid. Please reload the page.' };
  }
  const age = Date.now() - Number(issuedAt);
  if (!Number.isFinite(age) || age > MAX_TOKEN_AGE_MS) return { ok: false, error: 'Your form session expired. Please reload the page and try again.' };
  if (age < MIN_FILL_MS) return { ok: false, error: 'The form was submitted too quickly. Please review your details and submit again.' };
  return { ok: true };
}

export function isTurnstileEnabled(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY);
}

export async function verifyTurnstile(token: unknown, ip: string): Promise<boolean> {
  if (!isTurnstileEnabled()) return true;
  if (typeof token !== 'string' || !token) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!, response: token, remoteip: ip }),
    });
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

