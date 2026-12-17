import { NextRequest, NextResponse } from 'next/server';
import { issueFormToken } from '@/lib/security/anti-bot';
import { consumeRateLimit, getClientIp, RATE_LIMITS } from '@/lib/security/rate-limit';

/** Issues a short-lived signed token that must accompany a public submission. */
export async function GET(request: NextRequest) {
  try {
    const ip = getClientIp(request.headers);
    const rl = consumeRateLimit(`form-token:${ip}`, RATE_LIMITS.formTokenPerIp.limit, RATE_LIMITS.formTokenPerIp.windowMs);
    if (!rl.allowed) {
      return NextResponse.json({ ok: false, error: 'Too many requests.' }, { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } });
    }
    return NextResponse.json({ ok: true, token: issueFormToken() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[form-token] Error issuing form token:', err);
    return NextResponse.json({ ok: false, error: 'Failed to issue token' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}

