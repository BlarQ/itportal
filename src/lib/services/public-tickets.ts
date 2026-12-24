import crypto from 'node:crypto';
import {
  allocateNextTicketReference,
  generateUuid,
  mutateDatabase,
  readDatabase,
} from '@/lib/store/server-db';
import { normalizeEmail, normalizeStaffId, sanitizeText } from '@/lib/security/sanitize';
import { storeUpload, type ValidatedFile } from '@/lib/security/files';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import {
  syncActivityLogInsertToSupabase,
  syncCommentInsertToSupabase,
  syncNotificationInsertToSupabase,
  syncTicketUpdateToSupabase,
} from '@/lib/supabase/db';
import { RESOLUTION_FEEDBACK_WINDOW_MS } from '@/lib/ticket-lifecycle';
import { parseHelpDeskConfigFromSettings } from '@/lib/help-desk';
import type {
  NotificationItem,
  PublicPersonnelOption,
  PublicTicketView,
  Ticket,
  TicketActivityLog,
  TicketComment,
  TicketPriority,
} from '@/types';
import type { PublicResolutionFeedbackInput, PublicTicketInput } from '@/lib/validations';

/** Only public-safe reference data — no contact details, no tickets, no profiles. */
export function getPublicFormOptions() {
  const db = readDatabase();
  return {
    organizations: (db.organizations || [])
      .filter((o) => o.is_active)
      .map((o) => ({ id: o.id, name: o.name, code: o.code, kind: o.kind })),
    departments: db.departments.filter((d) => d.is_active).map((d) => ({ id: d.id, name: d.name })),
    categories: db.ticket_categories
      .filter((c) => c.is_active)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((c) => ({ id: c.id, name: c.name, description: c.description, default_priority: c.default_priority })),
    personnel: db.it_personnel
      .filter((p) => p.account_status === 'active')
      .map<PublicPersonnelOption>((p) => ({
        id: p.id,
        full_name: p.full_name,
        staff_id: p.staff_id,
        designation: p.designation,
        department_unit: p.department_unit,
      })),
    helpDesk: parseHelpDeskConfigFromSettings(db.system_settings),
  };
}

export function getPublicSupportInfo() {
  const db = readDatabase();
  const get = (key: string) => {
    const v = db.system_settings.find((s) => s.key === key)?.value;
    return typeof v === 'string' && v.trim() ? v.trim() : null;
  };
  return {
    organization: get('organization_name') || 'JoeHan Network Marketing LTD',
    email: get('support_email'),
    phone: get('support_phone'),
    hours: get('support_hours'),
    location: get('support_location'),
  };
}

export interface PublicSubmissionReceipt {
  reference: string;
  title: string;
  requester_name: string;
  organization_name: string;
  department_name: string;
  status: Ticket['status'];
  created_at: string;
  attachment_count: number;
  referenced_personnel_name: string | null;
}

export type CreatePublicTicketResult =
  | {
    ok: true;
    receipt: PublicSubmissionReceipt;
    requesterEmail: string;
    ticket: Ticket;
    activityLog: TicketActivityLog;
    storedUploads: { storageName: string; file: ValidatedFile }[];
    itStaffRecipients: {
      id: string;
      email: string;
      name: string;
      role: string;
      isAssignedToThisPerson: boolean;
    }[];
  }
  | { ok: false; error: string; field?: string };

/**
 * Creates a ticket from the public form. The reference is allocated inside the same
 * synchronous read-modify-write as the insert, so concurrent submissions can never
 * receive the same ID (the Postgres equivalent uses a sequence + UNIQUE constraint).
 */
export function createPublicTicket(
  input: PublicTicketInput,
  files: (ValidatedFile & { scanStatus: 'clean' | 'not_scanned' })[]
): CreatePublicTicketResult {
  return mutateDatabase<CreatePublicTicketResult>((db) => {
    const organization = (db.organizations || []).find(
      (o) => o.id === input.organization_id && o.is_active
    );
    if (!organization) {
      return {
        ok: false,
        error: 'Please select a valid organization or client.',
        field: 'organization_id',
      };
    }

    const department = db.departments.find((d) => d.id === input.department_id && d.is_active);
    if (!department) return { ok: false, error: 'Please select a valid department.', field: 'department_id' };

    const category = db.ticket_categories.find((c) => c.id === input.category_id && c.is_active);
    if (!category) return { ok: false, error: 'Please select a valid issue category.', field: 'category_id' };

    let referenced = null;
    if (input.referenced_personnel_id) {
      referenced =
        db.it_personnel.find((p) => p.id === input.referenced_personnel_id && p.account_status === 'active') || null;
      if (!referenced) {
        return { ok: false, error: 'The selected IT personnel is not available. Choose another or "Not Sure".', field: 'referenced_personnel_id' };
      }
    }

    const priority: TicketPriority = input.priority || category.default_priority;
    const now = new Date();
    const nowIso = now.toISOString();
    const reference = allocateNextTicketReference(db, now);
    if (db.tickets.some((t) => t.reference === reference)) {
      // Unique constraint guard — should be unreachable.
      return { ok: false, error: 'Could not allocate a unique reference. Please submit again.' };
    }
    const ticketId = generateUuid('tkt');
    const requesterName = sanitizeText(input.full_name);

    const isAssigned = !!referenced;

    const ticket: Ticket = {
      id: ticketId,
      reference,
      title: sanitizeText(input.title),
      description: sanitizeText(input.description, { multiline: true }),
      category_id: category.id,
      category_name: category.name,
      priority,
      priority_source: input.priority ? 'requester' : 'category_default',
      status: isAssigned ? 'assigned' : 'open',
      submission_channel: 'public_form',
      requester_id: null,
      requester_name: requesterName,
      requester_staff_id: normalizeStaffId(input.staff_id),
      requester_email: normalizeEmail(input.email),
      requester_phone: input.phone ? sanitizeText(input.phone) : null,
      department_id: department.id,
      department_name: department.name,
      organization_id: organization.id,
      organization_name: organization.name,
      target_personnel_id: referenced?.id || null,
      target_personnel_name: referenced?.full_name || null,
      target_personnel_staff_id: referenced?.staff_id || null,
      target_personnel_designation: referenced?.designation || null,
      assigned_personnel_id: referenced?.id || null,
      assigned_personnel_name: referenced?.full_name || null,
      assigned_personnel_staff_id: referenced?.staff_id || null,
      assigned_personnel_designation: referenced?.designation || null,
      assigned_at: isAssigned ? nowIso : null,
      is_personnel_complaint: false,
      troubleshooting_steps: null,
      resolution_notes: null,
      requester_confirmed_resolved: false,
      reopen_count: 0,
      created_at: nowIso,
      updated_at: nowIso,
      resolved_at: null,
      closed_at: null,
    };
    db.tickets.unshift(ticket);

    if (referenced) {
      db.ticket_assignments.push({
        id: generateUuid('asg'),
        ticket_id: ticketId,
        assigned_to: referenced.id,
        assigned_to_name: referenced.full_name,
        assigned_by: null,
        assigned_by_name: `${requesterName} (Requester)`,
        notes: 'Assigned to IT personnel selected upon submission.',
        is_active: true,
        created_at: nowIso,
        unassigned_at: null,
      });
    }

    const storedUploads: { storageName: string; file: ValidatedFile }[] = [];
    for (const file of files) {
      const storageName = storeUpload(ticketId, file);
      storedUploads.push({ storageName, file });
      db.ticket_attachments.push({
        id: generateUuid('att'),
        ticket_id: ticketId,
        comment_id: null,
        uploaded_by: 'public-requester',
        uploader_name: `${requesterName} (Requester)`,
        file_name: file.originalName,
        file_path: `attachments/${reference}/${file.originalName}`,
        storage_name: storageName,
        file_type: file.mime,
        file_size: file.size,
        scan_status: file.scanStatus,
        created_at: nowIso,
      });
    }

    const activityLog: TicketActivityLog = {
      id: generateUuid('act'),
      ticket_id: ticketId,
      ticket_reference: reference,
      actor_id: null,
      actor_name: `${requesterName} (${ticket.requester_staff_id})`,
      actor_role: 'employee',
      action: 'ticket_created',
      old_value: null,
      new_value: 'open',
      description: `Report ${reference} submitted via the public form by ${organization.name} (${department.name}) under "${category.name}" with ${priority.toUpperCase()} priority${ticket.priority_source === 'category_default' ? ' (category default — pending IT review)' : ''
        }${referenced ? `, referencing ${referenced.full_name} (${referenced.staff_id})` : ', routed to the General IT Support queue'}${files.length ? `, with ${files.length} attachment(s)` : ''
        }.`,
      created_at: nowIso,
    };
    db.ticket_activity_logs.unshift(activityLog);

    const recipients = new Set(
      db.profiles.filter((p) => p.is_active && (p.role === 'it_lead' || p.role === 'admin')).map((p) => p.id)
    );
    if (referenced?.profile_id) {
      recipients.delete(referenced.profile_id);
      db.notifications.unshift({
        id: generateUuid('notif'),
        user_id: referenced.profile_id,
        ticket_id: ticketId,
        ticket_reference: reference,
        title: `New Report Referencing You (${reference})`,
        body: `${requesterName} (${organization.name} · ${department.name}) reported "${ticket.title}". Awaiting assignment by a team lead.`,
        type: 'ticket_created',
        is_read: false,
        created_at: nowIso,
      });
    }
    for (const userId of recipients) {
      db.notifications.unshift({
        id: generateUuid('notif'),
        user_id: userId,
        ticket_id: ticketId,
        ticket_reference: reference,
        title: `New ${priority.toUpperCase()} Report: ${reference}`,
        body: `${requesterName} (${organization.name} · ${department.name}) reported "${ticket.title}" (${category.name}).`,
        type: 'ticket_created',
        is_read: false,
        created_at: nowIso,
      });
    }

    const itStaffRecipients = db.profiles
      .filter((p) => p.is_active && ['it_support', 'it_lead', 'admin'].includes(p.role))
      .map((p) => ({
        id: p.id,
        email: p.email,
        name: p.full_name,
        role: p.role,
        isAssignedToThisPerson: Boolean(
          referenced &&
          (referenced.profile_id === p.id ||
            referenced.email.toLowerCase() === p.email.toLowerCase())
        ),
      }));

    return {
      ok: true,
      requesterEmail: ticket.requester_email,
      ticket,
      activityLog,
      storedUploads,
      itStaffRecipients,
      receipt: {
        reference,
        title: ticket.title,
        requester_name: requesterName,
        organization_name: organization.name,
        department_name: department.name,
        status: ticket.status,
        created_at: nowIso,
        attachment_count: files.length,
        referenced_personnel_name: referenced?.full_name || null,
      },
    };
  });
}

const GENERIC_PLACEHOLDER_STAFF_IDS = new Set([
  'STAFF',
  'N/A',
  'NA',
  'NONE',
  'UNKNOWN',
  'EMPLOYEE',
  'GUEST',
]);

function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function verifyRequesterMatch(ticket: Ticket, verifier: string): boolean {
  const v = verifier.trim();
  const normalizedStoredStaffId = normalizeStaffId(ticket.requester_staff_id);
  const allowStaffIdMatch =
    Boolean(normalizedStoredStaffId) && !GENERIC_PLACEHOLDER_STAFF_IDS.has(normalizedStoredStaffId);

  const emailMatch = safeEqual(normalizeEmail(v), ticket.requester_email);
  const staffMatch =
    allowStaffIdMatch && safeEqual(normalizeStaffId(v), normalizedStoredStaffId);
  return emailMatch || staffMatch;
}

function buildPublicTicketView(ticket: Ticket, comments: TicketComment[]): PublicTicketView {
  const responses = comments
    .filter((c) => !c.is_internal)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((c) => ({
      author:
        c.author_role === 'employee'
          ? `${c.author_name} · Requester Feedback`
          : `${c.author_name} · IT Support`,
      body: c.body,
      created_at: c.created_at,
      is_requester: c.author_role === 'employee',
    }));

  const last = responses[responses.length - 1];
  const resolvedMs = ticket.resolved_at ? Date.parse(ticket.resolved_at) : NaN;
  const feedbackWindowEndsAt =
    ticket.status === 'resolved' && Number.isFinite(resolvedMs)
      ? new Date(resolvedMs + RESOLUTION_FEEDBACK_WINDOW_MS).toISOString()
      : null;

  return {
    reference: ticket.reference,
    title: ticket.title,
    status: ticket.status,
    category_name: ticket.category_name,
    created_at: ticket.created_at,
    updated_at: ticket.updated_at,
    resolved_at: ticket.resolved_at ?? null,
    closed_at: ticket.closed_at ?? null,
    requester_confirmed_resolved: Boolean(ticket.requester_confirmed_resolved),
    requester_feedback: ticket.requester_feedback ?? null,
    requester_feedback_rating: ticket.requester_feedback_rating ?? null,
    requester_feedback_at: ticket.requester_feedback_at ?? null,
    feedback_window_ends_at: feedbackWindowEndsAt,
    can_submit_feedback: ticket.status === 'resolved' && !ticket.requester_confirmed_resolved,
    last_public_update: last ? last.created_at : null,
    responses,
  };
}

/**
 * Public tracking: requires the reference AND a matching email or genuine Staff ID.
 * Generic placeholders like "STAFF" (from the quick homepage form) are rejected so
 * homepage submissions always require the requester's actual email address.
 * Returns null for both "not found" and "wrong verifier" so IDs cannot be enumerated.
 */
export async function trackPublicTicket(reference: string, verifier: string): Promise<PublicTicketView | null> {
  const cleanRef = reference.trim().toUpperCase();

  let ticket: Ticket | undefined;
  let comments: TicketComment[] = [];

  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { data: supaTickets } = await supabase
        .from('tickets')
        .select('*')
        .or(`reference.ilike.${cleanRef},reference.ilike.${cleanRef.replace(/-/g, '')}`)
        .limit(1);

      if (supaTickets && supaTickets.length > 0) {
        ticket = supaTickets[0] as Ticket;
        const { data: supaComments } = await supabase
          .from('ticket_comments')
          .select('*')
          .eq('ticket_id', ticket.id)
          .eq('is_internal', false)
          .order('created_at', { ascending: true });
        if (supaComments) {
          comments = supaComments as TicketComment[];
        }
      }
    } catch (err) {
      console.warn('[Public Tracker] Supabase lookup error, falling back to local DB:', err);
    }
  }

  if (!ticket) {
    const db = readDatabase();
    ticket = db.tickets.find(
      (t) =>
        t.reference.toUpperCase() === cleanRef ||
        t.reference.replace(/-/g, '').toUpperCase() === cleanRef.replace(/-/g, '')
    );
    if (ticket) {
      comments = db.ticket_comments.filter((c) => c.ticket_id === ticket!.id && !c.is_internal);
    }
  }

  if (!ticket || !verifyRequesterMatch(ticket, verifier)) return null;

  return buildPublicTicketView(ticket, comments);
}

export type SubmitPublicFeedbackResult =
  | { ok: true; ticket: PublicTicketView; message: string }
  | { ok: false; status: 404 | 409; error: string };

/**
 * Allows the verified requester of a Resolved log to confirm resolution with feedback
 * (allowing IT to close immediately) or reopen the log if the issue still persists.
 */
export async function submitPublicResolutionFeedback(
  input: PublicResolutionFeedbackInput
): Promise<SubmitPublicFeedbackResult> {
  const cleanRef = input.reference.trim().toUpperCase();
  const cleanFeedback = input.feedback ? sanitizeText(input.feedback, { multiline: true }) : '';
  const rating = typeof input.rating === 'number' ? input.rating : null;

  let updatedTicket: Ticket | undefined;
  let createdComment: TicketComment | undefined;
  let createdLog: TicketActivityLog | undefined;
  let createdNotifications: NotificationItem[] = [];
  let publicView: PublicTicketView | undefined;
  let successMessage = '';

  const mutation = mutateDatabase<
    { ok: true } | { ok: false; status: 404 | 409; error: string }
  >((db) => {
    const ticket = db.tickets.find(
      (t) =>
        t.reference.toUpperCase() === cleanRef ||
        t.reference.replace(/-/g, '').toUpperCase() === cleanRef.replace(/-/g, '')
    );

    if (!ticket || !verifyRequesterMatch(ticket, input.verifier)) {
      return {
        ok: false,
        status: 404,
        error:
          'No report matches those details. Check the reference ID and use the same email address or Staff ID you submitted with.',
      };
    }

    if (ticket.status === 'closed') {
      return {
        ok: false,
        status: 409,
        error: 'This log has already been marked as closed and can no longer accept feedback.',
      };
    }

    if (ticket.status !== 'resolved') {
      return {
        ok: false,
        status: 409,
        error: 'Feedback can only be submitted once IT marks your log as Resolved.',
      };
    }

    if (ticket.requester_confirmed_resolved) {
      return {
        ok: false,
        status: 409,
        error: 'Your resolution feedback has already been recorded for this log.',
      };
    }

    const nowIso = new Date().toISOString();
    const ratingPrefix = rating ? `[Rating: ${rating}/5] ` : '';

    if (input.outcome === 'resolved') {
      const commentBody = cleanFeedback
        ? `${ratingPrefix}Resolution confirmed by requester: ${cleanFeedback}`
        : `${ratingPrefix}Requester confirmed that the issue has been resolved.`;

      ticket.requester_confirmed_resolved = true;
      ticket.requester_feedback = cleanFeedback || 'Confirmed issue is resolved.';
      ticket.requester_feedback_rating = rating;
      ticket.requester_feedback_at = nowIso;
      ticket.updated_at = nowIso;

      createdComment = {
        id: generateUuid('cmt'),
        ticket_id: ticket.id,
        author_id: ticket.requester_id || 'public-requester',
        author_name: ticket.requester_name,
        author_role: 'employee',
        body: commentBody,
        is_internal: false,
        created_at: nowIso,
      };
      db.ticket_comments.push(createdComment);

      createdLog = {
        id: generateUuid('act'),
        ticket_id: ticket.id,
        ticket_reference: ticket.reference,
        actor_id: ticket.requester_id,
        actor_name: `${ticket.requester_name} (Requester)`,
        actor_role: 'employee',
        action: 'requester_feedback',
        old_value: 'resolved',
        new_value: rating ? `Confirmed (${rating}/5)` : 'Confirmed',
        description: cleanFeedback
          ? `Requester confirmed resolution of ${ticket.reference}${rating ? ` (${rating}/5)` : ''}: "${cleanFeedback.slice(0, 180)}"`
          : `Requester confirmed resolution of ${ticket.reference}${rating ? ` (${rating}/5)` : ''}. Log is ready to be marked Closed.`,
        created_at: nowIso,
      };
      db.ticket_activity_logs.unshift(createdLog);

      // Notify assigned IT rep (or leads/admins if unassigned)
      const recipientIds = new Set<string>();
      if (ticket.assigned_personnel_id) {
        const assigned = db.it_personnel.find((p) => p.id === ticket.assigned_personnel_id);
        if (assigned?.profile_id) recipientIds.add(assigned.profile_id);
      }
      if (recipientIds.size === 0) {
        for (const p of db.profiles) {
          if (p.is_active && (p.role === 'it_lead' || p.role === 'admin')) {
            recipientIds.add(p.id);
          }
        }
      }

      createdNotifications = Array.from(recipientIds).map((userId) => ({
        id: generateUuid('notif'),
        user_id: userId,
        ticket_id: ticket.id,
        ticket_reference: ticket.reference,
        title: `Requester Feedback Received: ${ticket.reference}`,
        body: `${ticket.requester_name} confirmed resolution${rating ? ` (${rating}/5)` : ''}. You can now mark this log as Closed.`,
        type: 'ticket_resolved',
        is_read: false,
        created_at: nowIso,
      }));
      for (const notif of createdNotifications) {
        db.notifications.unshift(notif);
      }

      successMessage =
        'Thank you for your feedback! IT Support has been notified and can now close this log.';
    } else {
      const nextStatus = ticket.assigned_personnel_id ? 'in_progress' : 'open';
      const commentBody = `${ratingPrefix}Requester reported issue still persists (log reopened): ${cleanFeedback}`;

      ticket.status = nextStatus;
      ticket.resolved_at = null;
      ticket.closed_at = null;
      ticket.requester_confirmed_resolved = false;
      ticket.requester_feedback = cleanFeedback;
      ticket.requester_feedback_rating = rating;
      ticket.requester_feedback_at = nowIso;
      ticket.reopen_count = (ticket.reopen_count || 0) + 1;
      ticket.updated_at = nowIso;

      createdComment = {
        id: generateUuid('cmt'),
        ticket_id: ticket.id,
        author_id: ticket.requester_id || 'public-requester',
        author_name: ticket.requester_name,
        author_role: 'employee',
        body: commentBody,
        is_internal: false,
        created_at: nowIso,
      };
      db.ticket_comments.push(createdComment);

      createdLog = {
        id: generateUuid('act'),
        ticket_id: ticket.id,
        ticket_reference: ticket.reference,
        actor_id: ticket.requester_id,
        actor_name: `${ticket.requester_name} (Requester)`,
        actor_role: 'employee',
        action: 'ticket_reopened',
        old_value: 'resolved',
        new_value: nextStatus,
        description: `Requester reopened ${ticket.reference} with feedback: "${cleanFeedback.slice(0, 180)}"`,
        created_at: nowIso,
      };
      db.ticket_activity_logs.unshift(createdLog);

      const recipientIds = new Set<string>(
        db.profiles
          .filter((p) => p.is_active && (p.role === 'it_lead' || p.role === 'admin'))
          .map((p) => p.id)
      );
      if (ticket.assigned_personnel_id) {
        const assigned = db.it_personnel.find((p) => p.id === ticket.assigned_personnel_id);
        if (assigned?.profile_id) recipientIds.add(assigned.profile_id);
      }

      createdNotifications = Array.from(recipientIds).map((userId) => ({
        id: generateUuid('notif'),
        user_id: userId,
        ticket_id: ticket.id,
        ticket_reference: ticket.reference,
        title: `Log Reopened by Requester: ${ticket.reference}`,
        body: `${ticket.requester_name} reported that "${ticket.title}" still requires attention.`,
        type: 'status_changed',
        is_read: false,
        created_at: nowIso,
      }));
      for (const notif of createdNotifications) {
        db.notifications.unshift(notif);
      }

      successMessage =
        'Your feedback has been submitted and your log has been reopened for IT Support follow-up.';
    }

    updatedTicket = { ...ticket };
    const ticketComments = db.ticket_comments.filter((c) => c.ticket_id === ticket.id);
    publicView = buildPublicTicketView(ticket, ticketComments);

    return { ok: true };
  });

  if (!mutation.ok) {
    return mutation;
  }

  if (updatedTicket) {
    try {
      await syncTicketUpdateToSupabase(updatedTicket.id, updatedTicket);
      if (createdComment) await syncCommentInsertToSupabase(createdComment);
      if (createdLog) await syncActivityLogInsertToSupabase(createdLog);
      for (const notif of createdNotifications) {
        await syncNotificationInsertToSupabase(notif);
      }
    } catch (err) {
      console.warn('[Public Feedback] Supabase sync warning:', err);
    }
  }

  return {
    ok: true,
    ticket: publicView!,
    message: successMessage,
  };
}

