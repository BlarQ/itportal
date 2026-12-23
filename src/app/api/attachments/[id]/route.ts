import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { readDatabase, type DatabaseSchema } from '@/lib/store/server-db';
import { fetchFromSupabase, hasSupabaseConnection } from '@/lib/supabase/db';
import { readStoredUploadAsync } from '@/lib/security/files';
import { canViewTicket } from '@/lib/permissions';

/**
 * Authenticated attachment preview and download endpoint.
 * Files are never served from a public path.
 * - Default (no query): serves images, PDFs, and plain-text files inline for the in-app viewer.
 * - `?download=1`: forces a file download (`Content-Disposition: attachment`) for any file type.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireStaff();
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: 'Authentication required.' }, { status: 401 });
  }

  const { id } = await params;

  let db: DatabaseSchema | null = null;
  if (hasSupabaseConnection()) {
    try {
      db = await fetchFromSupabase();
    } catch (err) {
      console.warn('[Attachments] Supabase lookup fallback to local:', err);
    }
  }

  let attachment = db?.ticket_attachments.find((a) => a.id === id);
  let ticket =
    attachment && db
      ? db.tickets.find((t) => t.id === attachment?.ticket_id)
      : undefined;

  if (!attachment || !ticket) {
    const localDb = readDatabase();
    const localAttachment = localDb.ticket_attachments.find((a) => a.id === id);
    attachment = localAttachment;
    ticket = localAttachment
      ? localDb.tickets.find((t) => t.id === localAttachment.ticket_id)
      : undefined;
  }

  if (!attachment || !ticket || !attachment.storage_name || !canViewTicket(auth.session, ticket)) {
    return NextResponse.json({ ok: false, error: 'Attachment not found.' }, { status: 404 });
  }

  const data = await readStoredUploadAsync(attachment.storage_name);
  if (!data) {
    return NextResponse.json({ ok: false, error: 'Attachment not found.' }, { status: 404 });
  }

  const forceDownload = request.nextUrl.searchParams.get('download') === '1';
  const mimeType = (attachment.file_type || 'application/octet-stream').toLowerCase();
  const isImage = mimeType.startsWith('image/');
  const isPdf = mimeType === 'application/pdf';
  const isText = mimeType.startsWith('text/');
  const canPreviewInline = !forceDownload && (isImage || isPdf || isText);

  const asciiFallback = attachment.file_name
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_');
  const encodedName = encodeURIComponent(attachment.file_name);
  const contentType = isText ? `${mimeType}; charset=utf-8` : attachment.file_type || 'application/octet-stream';

  let csp = "default-src 'none'; sandbox";
  let frameOptions = 'DENY';

  if (canPreviewInline) {
    frameOptions = 'SAMEORIGIN';
    if (isImage) {
      csp = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'";
    } else if (isPdf) {
      csp = "default-src 'self'; object-src 'self'; frame-ancestors 'self'";
    } else if (isText) {
      csp = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'";
    }
  }

  return new NextResponse(new Uint8Array(data), {
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(data.length),
      'Content-Disposition': `${canPreviewInline ? 'inline' : 'attachment'}; filename="${asciiFallback}"; filename*=UTF-8''${encodedName}`,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': frameOptions,
      'Content-Security-Policy': csp,
      'Cache-Control': 'private, no-store',
    },
  });
}
