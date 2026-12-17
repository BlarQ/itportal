import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { readDatabase } from '@/lib/store/server-db';
import { readStoredUpload } from '@/lib/security/files';
import { canViewTicket } from '@/lib/permissions';

/** Authenticated attachment download. Files are never served from a public path. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireStaff();
  if (!auth.ok) return NextResponse.json({ ok: false, error: 'Authentication required.' }, { status: 401 });

  const { id } = await params;
  const db = readDatabase();
  const attachment = db.ticket_attachments.find((a) => a.id === id);
  const ticket = attachment ? db.tickets.find((t) => t.id === attachment.ticket_id) : undefined;
  if (!attachment || !ticket || !attachment.storage_name || !canViewTicket(auth.session, ticket)) {
    return NextResponse.json({ ok: false, error: 'Attachment not found.' }, { status: 404 });
  }

  const data = readStoredUpload(attachment.storage_name);
  if (!data) return NextResponse.json({ ok: false, error: 'Attachment not found.' }, { status: 404 });

  const isImage = attachment.file_type.startsWith('image/');
  const encodedName = encodeURIComponent(attachment.file_name);
  return new NextResponse(new Uint8Array(data), {
    headers: {
      'Content-Type': attachment.file_type,
      'Content-Length': String(data.length),
      'Content-Disposition': `${isImage ? 'inline' : 'attachment'}; filename*=UTF-8''${encodedName}`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; sandbox",
      'Cache-Control': 'private, no-store',
    },
  });
}

