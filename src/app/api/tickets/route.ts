import { NextRequest, NextResponse } from 'next/server';
import { getWorkspaceSnapshotAction } from '@/actions/workspace';

export async function GET(request: NextRequest) {
  const snapshot = await getWorkspaceSnapshotAction();
  const ref = request.nextUrl.searchParams.get('reference');

  if (ref) {
    const matched = snapshot.tickets.find(
      (t) => t.reference.toUpperCase() === ref.trim().toUpperCase()
    );
    if (!matched) {
      return NextResponse.json(
        { ok: false, error: `Ticket reference ${ref} not found.` },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, ticket: matched });
  }

  return NextResponse.json({
    ok: true,
    tickets: snapshot.tickets,
    total: snapshot.tickets.length,
  });
}
