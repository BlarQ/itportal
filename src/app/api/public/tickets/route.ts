import { NextRequest, NextResponse } from 'next/server';
import { publicTicketSchema } from '@/lib/validations';
import { HONEYPOT_FIELD, verifyFormToken, verifyTurnstile } from '@/lib/security/anti-bot';
import { consumeRateLimit, getClientIp, RATE_LIMITS } from '@/lib/security/rate-limit';
import { syncUploadToSupabaseStorage, UPLOAD_LIMITS, validateUpload, type ValidatedFile } from '@/lib/security/files';
import { scanBuffer } from '@/lib/security/malware-scan';
import { createPublicTicket } from '@/lib/services/public-tickets';
import {
  sendSubmissionConfirmationToRequester,
  sendSubmissionNotificationToITPersonnel,
} from '@/lib/notify/email';
import {
  syncTicketInsertToSupabase,
  syncActivityLogInsertToSupabase,
} from '@/lib/supabase/db';

const NO_STORE = { 'Cache-Control': 'no-store' };

function fail(error: string, status = 400, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  return NextResponse.json({ ok: false, error, ...extra }, { status, headers: { ...NO_STORE, ...headers } });
}

/**
 * Public, unauthenticated IT issue submission endpoint.
 * The ONLY write this endpoint can perform is creating a new ticket (+ its attachments).
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);

  const contentType = request.headers.get('content-type') || '';
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
    return fail('Unsupported request format.', 415);
  }
  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (declaredLength > UPLOAD_LIMITS.maxTotalBytes + 1024 * 1024) {
    return fail('The total size of your attachments exceeds 25 MB.', 413);
  }

  const isDevOrLocal = process.env.NODE_ENV !== 'production' || ip === 'local' || ip === '127.0.0.1' || ip === '::1';
  if (!isDevOrLocal) {
    const perIp = consumeRateLimit(`submit:${ip}`, RATE_LIMITS.publicSubmitPerIp.limit, RATE_LIMITS.publicSubmitPerIp.windowMs);
    const global = consumeRateLimit('submit:global', RATE_LIMITS.publicSubmitGlobal.limit, RATE_LIMITS.publicSubmitGlobal.windowMs);
    if (!perIp.allowed || !global.allowed) {
      const retry = Math.max(perIp.retryAfterSeconds, global.retryAfterSeconds);
      return fail(
        `Too many reports have been submitted from this connection. Please wait ${Math.ceil(retry / 60)} minute(s) and try again.`,
        429,
        {},
        { 'Retry-After': String(retry) }
      );
    }
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail('The submission could not be read. Please try again.');
  }

  // Anti-bot: honeypot (silently accept-looking rejection is avoided to keep behaviour predictable)
  const honeypot = form.get(HONEYPOT_FIELD);
  if (typeof honeypot === 'string' && honeypot.trim() !== '') {
    return fail('Your submission was flagged as automated. Please reload the page and try again.', 400);
  }
  const tokenCheck = verifyFormToken(form.get('form_token'));
  if (!tokenCheck.ok) return fail(tokenCheck.error, 400);
  if (!(await verifyTurnstile(form.get('cf-turnstile-response'), ip))) {
    return fail('Please complete the security check and submit again.', 400);
  }

  const str = (key: string) => {
    const v = form.get(key);
    return typeof v === 'string' ? v : undefined;
  };
  const parsed = publicTicketSchema.safeParse({
    full_name: str('full_name')?.trim(),
    staff_id: str('staff_id')?.trim(),
    organization_id: str('organization_id'),
    department_id: str('department_id'),
    email: str('email')?.trim(),
    phone: str('phone')?.trim(),
    title: str('title')?.trim(),
    category_id: str('category_id'),
    description: str('description')?.trim(),
    priority: str('priority') ?? '',
    referenced_personnel_id: str('referenced_personnel_id') ?? '',
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'form');
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return fail(parsed.error.issues[0]?.message || 'Please check the form.', 422, { fieldErrors });
  }

  // Attachments: count, size, extension whitelist, declared MIME and magic-byte validation
  const rawFiles = form.getAll('attachments').filter((f): f is File => typeof f !== 'string');
  if (rawFiles.length > UPLOAD_LIMITS.maxFiles) {
    return fail(`You can attach up to ${UPLOAD_LIMITS.maxFiles} files.`, 422, { fieldErrors: { attachments: `Maximum ${UPLOAD_LIMITS.maxFiles} files.` } });
  }
  const totalBytes = rawFiles.reduce((sum, f) => sum + f.size, 0);
  if (totalBytes > UPLOAD_LIMITS.maxTotalBytes) {
    return fail('The total size of your attachments exceeds 25 MB.', 413, { fieldErrors: { attachments: 'Total exceeds 25 MB.' } });
  }

  const validated: (ValidatedFile & { scanStatus: 'clean' | 'not_scanned' })[] = [];
  for (const file of rawFiles) {
    const result = await validateUpload(file);
    if (!result.ok) return fail(result.error, 422, { fieldErrors: { attachments: result.error } });
    const scan = await scanBuffer(result.file.buffer);
    if (scan.status === 'infected') {
      return fail(`"${result.file.originalName}" was blocked by the malware scanner.`, 422, { fieldErrors: { attachments: 'File blocked by malware scan.' } });
    }
    if (scan.status === 'error') {
      console.error('[upload] malware scan failed', scan.message);
      return fail('Attachments could not be scanned right now. Please try again shortly or submit without attachments.', 503);
    }
    validated.push({ ...result.file, scanStatus: scan.status });
  }

  const created = createPublicTicket(parsed.data, validated);
  if (!created.ok) {
    return fail(created.error, 422, created.field ? { fieldErrors: { [created.field]: created.error } } : {});
  }

  if (validated.length > 0 && created.storedUploads.length > 0) {
    await Promise.all(
      created.storedUploads.map((item) =>
        syncUploadToSupabaseStorage(item.storageName, item.file)
      )
    );
  }

  try {
    await syncTicketInsertToSupabase(created.ticket);
    if (created.activityLog) {
      await syncActivityLogInsertToSupabase(created.activityLog);
    }
  } catch (err) {
    console.error('[Public Ticket] Supabase sync error:', err);
  }

  // 1. Send confirmation to the person logging the issue (requester)
  void sendSubmissionConfirmationToRequester({
    ticket: created.ticket,
    requesterName: created.receipt.requester_name,
    requesterEmail: created.requesterEmail,
    assignedPersonnelName: created.ticket.assigned_personnel_name || null,
    assignedPersonnelDesignation: created.ticket.assigned_personnel_designation || null,
  });

  // 2. Send notification to all active IT personnel on the platform
  for (const itStaff of created.itStaffRecipients) {
    void sendSubmissionNotificationToITPersonnel({
      recipientEmail: itStaff.email,
      recipientName: itStaff.name,
      isAssignedToThisPerson: itStaff.isAssignedToThisPerson,
      ticket: created.ticket,
      assignedPersonnelName: created.ticket.assigned_personnel_name || null,
      assignedPersonnelDesignation: created.ticket.assigned_personnel_designation || null,
    });
  }

  return NextResponse.json({ ok: true, receipt: created.receipt }, { status: 201, headers: NO_STORE });
}

