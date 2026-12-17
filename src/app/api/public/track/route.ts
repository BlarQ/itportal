import { NextRequest, NextResponse } from 'next/server';
import { publicTrackSchema } from '@/lib/validations';
import { consumeRateLimit, getClientIp, RATE_LIMITS } from '@/lib/security/rate-limit';
import { trackPublicTicket } from '@/lib/services/public-tickets';

const NO_STORE = { 'Cache-Control': 'no-store' };
const GENERIC_NOT_FOUND =
  'No report matches those details. Check the reference ID and use the same email address or Staff ID you submitted with.';

/** Public tracking with verification, rate limiting and enumeration-resistant responses. */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = consumeRateLimit(`track:${ip}`, RATE_LIMITS.publicTrackPerIp.limit, RATE_LIMITS.publicTrackPerIp.windowMs);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: `Too many lookups. Please wait ${Math.ceil(rl.retryAfterSeconds / 60)} minute(s) and try again.` },
      { status: 429, headers: { ...NO_STORE, 'Retry-After': String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400, headers: NO_STORE });
  }

  const parsed = publicTrackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid details.' }, { status: 422, headers: NO_STORE });
  }

  const started = Date.now();
  const view = await trackPublicTicket(parsed.data.reference, parsed.data.verifier);
  // Equalise response timing between hits and misses.
  const elapsed = Date.now() - started;
  if (elapsed < 250) await new Promise((r) => setTimeout(r, 250 - elapsed));

  if (!view) {
    return NextResponse.json({ ok: false, error: GENERIC_NOT_FOUND }, { status: 404, headers: NO_STORE });
  }
  return NextResponse.json({ ok: true, ticket: view }, { headers: NO_STORE });
}

