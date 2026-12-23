import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth';
import { generateUuid, mutateDatabase, readDatabase } from '@/lib/store/server-db';
import { storeUpload, syncUploadToSupabaseStorage, UPLOAD_LIMITS, validateUpload } from '@/lib/security/files';
import { scanBuffer } from '@/lib/security/malware-scan';
import { canWorkTicket } from '@/lib/permissions';

/** IT staff upload of supporting files to a ticket (optionally linked to a comment). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireStaff();
  if (!auth.ok) return NextResponse.json({ ok: false, error: auth.error }, { status: 401 });
  const { profile } = auth.session;

  const { id } = await params;
  const ticket = readDatabase().tickets.find((t) => t.id === id);
  if (!ticket || !canWorkTicket(auth.session, ticket)) {
    return NextResponse.json({ ok: false, error: 'Ticket not found or not permitted.' }, { status: 404 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid upload.' }, { status: 400 });
  }
  const file = form.get('file');
  if (!file || typeof file === 'string') {
    return NextResponse.json({ ok: false, error: 'No file provided.' }, { status: 400 });
  }
  if (file.size > UPLOAD_LIMITS.maxFileBytes) {
    return NextResponse.json({ ok: false, error: 'File exceeds the 10 MB limit.' }, { status: 413 });
  }
  const result = await validateUpload(file);
  if (!result.ok) return NextResponse.json({ ok: false, error: result.error }, { status: 422 });
  const scan = await scanBuffer(result.file.buffer);
  if (scan.status === 'infected' || scan.status === 'error') {
    return NextResponse.json({ ok: false, error: 'File was rejected by the malware scanner.' }, { status: 422 });
  }

  const commentIdRaw = form.get('comment_id');
  const commentId = typeof commentIdRaw === 'string' && commentIdRaw ? commentIdRaw : null;

  const attachment = mutateDatabase((db) => {
    const t = db.tickets.find((x) => x.id === id)!;
    const validComment = commentId && db.ticket_comments.some((c) => c.id === commentId && c.ticket_id === id) ? commentId : null;
    const nowIso = new Date().toISOString();
    const record = {
      id: generateUuid('att'),
      ticket_id: id,
      comment_id: validComment,
      uploaded_by: profile.id,
      uploader_name: profile.full_name,
      file_name: result.file.originalName,
      file_path: `attachments/${t.reference}/${result.file.originalName}`,
      storage_name: storeUpload(id, result.file),
      file_type: result.file.mime,
      file_size: result.file.size,
      scan_status: scan.status,
      created_at: nowIso,
    };
    db.ticket_attachments.push(record);
    t.updated_at = nowIso;
    db.ticket_activity_logs.unshift({
      id: generateUuid('act'),
      ticket_id: id,
      ticket_reference: t.reference,
      actor_id: profile.id,
      actor_name: profile.full_name,
      actor_role: profile.role,
      action: 'attachment_added',
      old_value: null,
      new_value: record.file_name,
      description: `${profile.full_name} uploaded supporting file "${record.file_name}".`,
      created_at: nowIso,
    });
    return record;
  });

  if (attachment.storage_name) {
    await syncUploadToSupabaseStorage(attachment.storage_name, result.file);
  }

  return NextResponse.json({ ok: true, attachment: { id: attachment.id, file_name: attachment.file_name } }, { status: 201 });
}

