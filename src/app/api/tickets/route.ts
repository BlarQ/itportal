import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { getWorkspaceSnapshotAction } from '@/actions/workspace';

const PRIVATE_NO_STORE = { 'Cache-Control': 'private, no-store' };

export async function GET(request: NextRequest) {
  const auth = await requireStaff();
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: 'Authentication required.' },
      { status: 401, headers: PRIVATE_NO_STORE }
    );
  }

  const snapshot = await getWorkspaceSnapshotAction();
  const ref = request.nextUrl.searchParams.get('reference');

  if (ref) {
    const matched = snapshot.tickets.find(
      (t) => t.reference.toUpperCase() === ref.trim().toUpperCase()
    );
    if (!matched) {
      return NextResponse.json(
        { ok: false, error: `Ticket reference ${ref} not found.` },
        { status: 404, headers: PRIVATE_NO_STORE }
      );
    }
    return NextResponse.json({ ok: true, ticket: matched }, { headers: PRIVATE_NO_STORE });
  }

  return NextResponse.json(
    {
      ok: true,
      tickets: snapshot.tickets,
      total: snapshot.tickets.length,
    },
    { headers: PRIVATE_NO_STORE }
  );
}
