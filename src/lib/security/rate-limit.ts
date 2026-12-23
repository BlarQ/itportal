/**
 * Fixed-window in-memory rate limiter.
 * Suitable for a single Node.js instance. For multi-instance deployments,
 * back this with Redis / Upstash or a Postgres table using the same interface.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const globalStore = globalThis as unknown as { __joehanRateLimits?: Map<string, Bucket> };
const buckets: Map<string, Bucket> = globalStore.__joehanRateLimits ?? new Map();
buckets.clear(); // Clear existing cached limits on reload
globalStore.__joehanRateLimits = buckets;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function consumeRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  // Never rate-limit in development or for local connections
  if (
    process.env.NODE_ENV !== 'production' ||
    key.includes('local') ||
    key.includes('127.0.0.1') ||
    key.includes('::1') ||
    process.env.DISABLE_RATE_LIMIT === 'true'
  ) {
    return {
      allowed: true,
      remaining: 9999,
      retryAfterSeconds: 0,
    };
  }

  const now = Date.now();

  if (buckets.size > 20000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }

  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }

  bucket.count += 1;
  const allowed = bucket.count <= limit;
  return {
    allowed,
    remaining: Math.max(0, limit - bucket.count),
    retryAfterSeconds: allowed ? 0 : Math.ceil((bucket.resetAt - now) / 1000),
  };
}

export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

/**
 * Resolves the client IP. Prefers `x-real-ip` (set by Vercel / nginx), then the
 * right-most `x-forwarded-for` hop (the address the nearest trusted proxy saw),
 * which cannot be spoofed by prepending values.
 */
export function getClientIp(headers: Headers): string {
  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const hops = forwarded.split(',').map((h) => h.trim()).filter(Boolean);
    if (hops.length) return hops[hops.length - 1].slice(0, 64);
  }
  return 'local';
}

export const RATE_LIMITS = {
  publicSubmitPerIp: { limit: Number(process.env.RATE_LIMIT_SUBMIT_PER_IP) || 15, windowMs: 10 * 60 * 1000 },
  publicSubmitGlobal: { limit: Number(process.env.RATE_LIMIT_SUBMIT_GLOBAL) || 500, windowMs: 60 * 60 * 1000 },
  publicTrackPerIp: { limit: Number(process.env.RATE_LIMIT_TRACK_PER_IP) || 30, windowMs: 10 * 60 * 1000 },
  formTokenPerIp: { limit: 120, windowMs: 10 * 60 * 1000 },
  loginPerIp: { limit: 20, windowMs: 15 * 60 * 1000 },
  loginPerAccount: { limit: 10, windowMs: 15 * 60 * 1000 },
  otpVerifyPerIp: { limit: 20, windowMs: 15 * 60 * 1000 },
  passwordResetPerIp: { limit: 10, windowMs: 15 * 60 * 1000 },
  passwordResetPerAccount: { limit: 5, windowMs: 15 * 60 * 1000 },
} as const;

