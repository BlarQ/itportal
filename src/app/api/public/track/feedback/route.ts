import { NextRequest, NextResponse } from 'next/server';
import { publicResolutionFeedbackSchema } from '@/lib/validations';
import { consumeRateLimit, getClientIp, RATE_LIMITS } from '@/lib/security/rate-limit';
import { submitPublicResolutionFeedback } from '@/lib/services/public-tickets';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * Public resolution feedback endpoint.
 * Re-verifies the ticket reference and requester email/Staff ID on every submission.
 * Allows confirmed feedback (unlocking immediate closure) or reopening a resolved log.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = consumeRateLimit(
    `track-feedback:${ip}`,
    RATE_LIMITS.publicTrackPerIp.limit,
    RATE_LIMITS.publicTrackPerIp.windowMs
  );
  if (!rl.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: `Too many requests. Please wait ${Math.ceil(rl.retryAfterSeconds / 60)} minute(s) and try again.`,
      },
      { status: 429, headers: { ...NO_STORE, 'Retry-After': String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request body.' }, { status: 400, headers: NO_STORE });
  }

  const parsed = publicResolutionFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message || 'Invalid feedback details.' },
      { status: 422, headers: NO_STORE }
    );
  }

  const started = Date.now();
  const res = await submitPublicResolutionFeedback(parsed.data);
  const elapsed = Date.now() - started;
  if (elapsed < 250) await new Promise((r) => setTimeout(r, 250 - elapsed));

  if (!res.ok) {
    return NextResponse.json({ ok: false, error: res.error }, { status: res.status, headers: NO_STORE });
  }

  return NextResponse.json(
    { ok: true, ticket: res.ticket, message: res.message },
    { headers: NO_STORE }
  );
}
