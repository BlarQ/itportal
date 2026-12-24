'use server';

import { requireStaff } from '@/lib/auth';
import { canViewTicket, canWorkTicket } from '@/lib/permissions';
import { TICKET_STATUS_CONFIG } from '@/lib/constants';
import {
  getCloseEligibility,
  RESOLUTION_FEEDBACK_WINDOW_MINUTES,
} from '@/lib/ticket-lifecycle';
import { allocateNextTicketReference, generateUuid, mutateDatabase } from '@/lib/store/server-db';
import { sendPublicUpdate } from '@/lib/notify/email';
import {
  syncTicketInsertToSupabase,
  syncTicketUpdateToSupabase,
  syncCommentInsertToSupabase,
  syncActivityLogInsertToSupabase,
} from '@/lib/supabase/db';
import type {
  Ticket,
  TicketActivityLog,
  TicketComment,
  TicketPriority,
  TicketStatus,
} from '@/types';

export async function assignTicketAction(input: {
  ticketId: string;
  personnelId: string;
  notes?: string;
  acceptAndStart?: boolean;
}): Promise<{ ok: boolean; error?: string; ticket?: Ticket }> {
  const auth = await requireStaff();
  if (!auth.ok) return { ok: false, error: auth.error };

  const { profile, personnelRecord } = auth.session;

  // Active IT personnel can self-assign, reassign logs assigned to them, or manage assignments across the team
  const isSelfAssign = personnelRecord && personnelRecord.id === input.personnelId;
  let createdLog: TicketActivityLog | undefined;

  const res = mutateDatabase((db) => {
    const ticket = db.tickets.find((t) => t.id === input.ticketId);
    if (!ticket) return { ok: false, error: 'Ticket not found.' };

    const targetPersonnel = db.it_personnel.find((itp) => itp.id === input.personnelId);
    if (!targetPersonnel || targetPersonnel.account_status !== 'active') {
      return { ok: false, error: 'Selected IT personnel is not active.' };
    }

    const nowIso = new Date().toISOString();
    const previousAssignee = ticket.assigned_personnel_name || 'Unassigned';

    for (const existing of db.ticket_assignments) {
      if (existing.ticket_id === ticket.id && existing.is_active) {
        existing.is_active = false;
        existing.unassigned_at = nowIso;
      }
    }

    ticket.assigned_personnel_id = targetPersonnel.id;
    ticket.assigned_personnel_name = targetPersonnel.full_name;
    ticket.assigned_personnel_staff_id = targetPersonnel.staff_id;
    ticket.assigned_personnel_designation = targetPersonnel.designation;
    ticket.assigned_at = nowIso;
    ticket.updated_at = nowIso;

    if (input.acceptAndStart) {
      ticket.status = 'in_progress';
    } else if (ticket.status === 'open') {
      ticket.status = 'assigned';
    }

    db.ticket_assignments.unshift({
      id: generateUuid('asg'),
      ticket_id: ticket.id,
      assigned_to: targetPersonnel.id,
      assigned_to_name: targetPersonnel.full_name,
      assigned_by: profile.id,
      assigned_by_name: profile.full_name,
      notes: input.notes?.trim() || null,
      is_active: true,
      created_at: nowIso,
      unassigned_at: null,
    });

    createdLog = {
      id: generateUuid('act'),
      ticket_id: ticket.id,
      ticket_reference: ticket.reference,
      actor_id: profile.id,
      actor_name: profile.full_name,
      actor_role: profile.role,
      action: 'ticket_assigned',
      old_value: previousAssignee,
      new_value: `${targetPersonnel.full_name} (${targetPersonnel.staff_id})`,
      description: isSelfAssign
        ? `${profile.full_name} accepted ownership of ticket ${ticket.reference}.`
        : previousAssignee !== 'Unassigned'
          ? `${profile.full_name} reassigned ticket ${ticket.reference} from ${previousAssignee} to ${targetPersonnel.full_name} (${targetPersonnel.staff_id})${input.notes ? ` — "${input.notes.trim()}"` : ''}.`
          : `Assigned ticket ${ticket.reference} to ${targetPersonnel.full_name} (${targetPersonnel.staff_id})${input.notes ? ` — "${input.notes.trim()}"` : ''}.`,
      created_at: nowIso,
    };
    db.ticket_activity_logs.unshift(createdLog);

    if (targetPersonnel.profile_id && targetPersonnel.profile_id !== profile.id) {
      db.notifications.unshift({
        id: generateUuid('notif'),
        user_id: targetPersonnel.profile_id,
        ticket_id: ticket.id,
        ticket_reference: ticket.reference,
        title: `Ticket Assigned to You: ${ticket.reference}`,
        body: `${profile.full_name} assigned "${ticket.title}" (${ticket.priority.toUpperCase()}) to your queue.`,
        type: 'ticket_assigned',
        is_read: false,
        created_at: nowIso,
      });
    }

    return { ok: true, ticket };
  });

  if (res.ok && res.ticket) {
    try {
      await syncTicketUpdateToSupabase(res.ticket.id, res.ticket);
      if (createdLog) {
        await syncActivityLogInsertToSupabase(createdLog);
      }
    } catch (err) {
      console.error('[Tickets Action] Supabase sync error in assignTicketAction:', err);
    }
  }

  return res;
}

export async function updateTicketStatusAction(input: {
  ticketId: string;
  status: TicketStatus;
  note?: string;
  troubleshootingSteps?: string;
  resolutionNotes?: string;
}): Promise<{ ok: boolean; error?: string; ticket?: Ticket }> {
  const auth = await requireStaff();
  if (!auth.ok) return { ok: false, error: auth.error };

  const { profile } = auth.session;
  let createdLog: TicketActivityLog | undefined;
  let createdComment: TicketComment | undefined;

  const res = mutateDatabase((db) => {
    const ticket = db.tickets.find((t) => t.id === input.ticketId);
    if (!ticket) return { ok: false, error: 'Ticket not found.' };

    if (!canWorkTicket(auth.session, ticket)) {
      return { ok: false, error: 'You are not assigned to work on this ticket.' };
    }

    const oldStatus = ticket.status;
    const newStatus = input.status;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (newStatus === 'closed' && oldStatus !== 'closed') {
      const eligibility = getCloseEligibility(ticket, nowMs);
      if (!eligibility.canClose) {
        if (eligibility.reason === 'must_resolve_first') {
          return {
            ok: false,
            error: `Mark this log as Resolved first so the requester can share feedback. After ${RESOLUTION_FEEDBACK_WINDOW_MINUTES} minutes with no feedback (or immediately after requester feedback), you can mark it Closed.`,
          };
        }
        return {
          ok: false,
          error: `Waiting for requester feedback — this resolved log can be marked Closed in ${eligibility.remainingMinutes} minute(s) (after the ${RESOLUTION_FEEDBACK_WINDOW_MINUTES}-minute feedback window), or immediately once the requester submits feedback.`,
        };
      }
    }

    if (typeof input.troubleshootingSteps === 'string') {
      ticket.troubleshooting_steps = input.troubleshootingSteps.trim() || null;
    }
    if (typeof input.resolutionNotes === 'string') {
      ticket.resolution_notes = input.resolutionNotes.trim() || null;
    }

    ticket.status = newStatus;
    ticket.updated_at = nowIso;

    if (newStatus === 'resolved') {
      ticket.resolved_at = nowIso;
      ticket.closed_at = null;
      ticket.requester_confirmed_resolved = false;
      ticket.requester_feedback = null;
      ticket.requester_feedback_rating = null;
      ticket.requester_feedback_at = null;
    } else if (newStatus === 'closed') {
      ticket.closed_at = nowIso;
    } else if (
      (oldStatus === 'resolved' || oldStatus === 'closed') &&
      (newStatus === 'open' || newStatus === 'in_progress')
    ) {
      ticket.reopen_count = (ticket.reopen_count || 0) + 1;
      ticket.resolved_at = null;
      ticket.closed_at = null;
      ticket.requester_confirmed_resolved = false;
    }

    const oldLabel = TICKET_STATUS_CONFIG[oldStatus]?.label || oldStatus;
    const newLabel = TICKET_STATUS_CONFIG[newStatus]?.label || newStatus;

    let actionDescription = `Changed status from ${oldLabel} to ${newLabel}.`;
    if (input.note?.trim()) {
      actionDescription = `Changed status from ${oldLabel} to ${newLabel} — "${input.note.trim()}"`;
    }

    createdLog = {
      id: generateUuid('act'),
      ticket_id: ticket.id,
      ticket_reference: ticket.reference,
      actor_id: profile.id,
      actor_name: profile.full_name,
      actor_role: profile.role,
      action: 'status_changed',
      old_value: oldStatus,
      new_value: newStatus,
      description: actionDescription,
      created_at: nowIso,
    };
    db.ticket_activity_logs.unshift(createdLog);

      const trimmedNote = input.note?.trim() || '';
      if (trimmedNote) {
        createdComment = {
          id: generateUuid('cmt'),
          ticket_id: ticket.id,
          author_id: profile.id,
          author_name: profile.full_name,
          author_role: profile.role,
          author_designation: profile.job_title || undefined,
          body: trimmedNote,
          is_internal: false,
          created_at: nowIso,
        };
        db.ticket_comments.push(createdComment);

        // Send update email to employee
        void sendPublicUpdate({
          to: ticket.requester_email,
          name: ticket.requester_name,
          reference: ticket.reference,
          title: ticket.title,
          message:
            newStatus === 'resolved'
              ? `${trimmedNote}\n\nYour log has been marked as Resolved. You can search for reference ${ticket.reference} on the IT Support portal to confirm resolution or share feedback.`
              : trimmedNote,
        });
      } else if (newStatus === 'resolved' && oldStatus !== 'resolved') {
        void sendPublicUpdate({
          to: ticket.requester_email,
          name: ticket.requester_name,
          reference: ticket.reference,
          title: ticket.title,
          message: `Your IT support log (${ticket.reference}) has been marked as Resolved. You can search for this log on the IT Support portal to submit your feedback or confirm resolution. If no feedback is received within ${RESOLUTION_FEEDBACK_WINDOW_MINUTES} minutes, IT Support may mark the log as Closed.`,
        });
      }

      return { ok: true, ticket };
    });

  if (res.ok && res.ticket) {
    try {
      await syncTicketUpdateToSupabase(res.ticket.id, res.ticket);
      if (createdLog) {
        await syncActivityLogInsertToSupabase(createdLog);
      }
      if (createdComment) {
        await syncCommentInsertToSupabase(createdComment);
      }
    } catch (err) {
      console.error('[Tickets Action] Supabase sync error in updateTicketStatusAction:', err);
    }
  }

  return res;
}

export async function updateTroubleshootingAction(input: {
  ticketId: string;
  troubleshootingSteps: string;
  resolutionNotes: string;
}): Promise<{ ok: boolean; error?: string; ticket?: Ticket }> {
  const auth = await requireStaff();
  if (!auth.ok) return { ok: false, error: auth.error };

  let createdLog: TicketActivityLog | undefined;

  const res = mutateDatabase((db) => {
    const ticket = db.tickets.find((t) => t.id === input.ticketId);
    if (!ticket) return { ok: false, error: 'Ticket not found.' };

    if (!canWorkTicket(auth.session, ticket)) {
      return { ok: false, error: 'You are not assigned to work on this ticket.' };
    }

    const nowIso = new Date().toISOString();
    ticket.troubleshooting_steps = input.troubleshootingSteps.trim() || null;
    ticket.resolution_notes = input.resolutionNotes.trim() || null;
    ticket.updated_at = nowIso;

    createdLog = {
      id: generateUuid('act'),
      ticket_id: ticket.id,
      ticket_reference: ticket.reference,
      actor_id: auth.session.profile.id,
      actor_name: auth.session.profile.full_name,
      actor_role: auth.session.profile.role,
      action: 'technical_log_updated',
      old_value: null,
      new_value: 'Updated',
      description: `${auth.session.profile.full_name} updated troubleshooting steps and technical documentation.`,
      created_at: nowIso,
    };
    db.ticket_activity_logs.unshift(createdLog);

    return { ok: true, ticket };
  });

  if (res.ok && res.ticket) {
    try {
      await syncTicketUpdateToSupabase(res.ticket.id, res.ticket);
      if (createdLog) {
        await syncActivityLogInsertToSupabase(createdLog);
      }
    } catch (err) {
      console.error('[Tickets Action] Supabase sync error in updateTroubleshootingAction:', err);
    }
  }

  return res;
}

export async function addTicketCommentAction(input: {
  ticketId: string;
  body: string;
  isInternal?: boolean;
}): Promise<{ ok: boolean; error?: string; comment?: TicketComment }> {
  const auth = await requireStaff();
  if (!auth.ok) return { ok: false, error: auth.error };

  const { profile } = auth.session;
  const trimmedBody = input.body.trim();

  if (trimmedBody.length < 2) {
    return { ok: false, error: 'Please enter a message before sending.' };
  }

  let createdLog: TicketActivityLog | undefined;

  const res = mutateDatabase((db) => {
    const ticket = db.tickets.find((t) => t.id === input.ticketId);
    if (!ticket) return { ok: false, error: 'Ticket not found.' };

    if (!canViewTicket(auth.session, ticket)) {
      return { ok: false, error: 'You do not have access to this ticket.' };
    }

    const isInternal = Boolean(input.isInternal);
    const nowIso = new Date().toISOString();
    const commentId = generateUuid('cmt');

    const newComment: TicketComment = {
      id: commentId,
      ticket_id: ticket.id,
      author_id: profile.id,
      author_name: profile.full_name,
      author_role: profile.role,
      author_designation: profile.job_title || undefined,
      body: trimmedBody,
      is_internal: isInternal,
      created_at: nowIso,
    };

    db.ticket_comments.push(newComment);
    ticket.updated_at = nowIso;

    createdLog = {
      id: generateUuid('act'),
      ticket_id: ticket.id,
      ticket_reference: ticket.reference,
      actor_id: profile.id,
      actor_name: profile.full_name,
      actor_role: profile.role,
      action: isInternal ? 'internal_note_added' : 'comment_added',
      old_value: null,
      new_value: isInternal ? 'Internal Note' : 'Public Reply',
      description: isInternal
        ? `${profile.full_name} recorded an internal IT note.`
        : `${profile.full_name} posted a public update on report ${ticket.reference}.`,
      created_at: nowIso,
    };
    db.ticket_activity_logs.unshift(createdLog);

    // Send email to employee only if public update
    if (!isInternal) {
      void sendPublicUpdate({
        to: ticket.requester_email,
        name: ticket.requester_name,
        reference: ticket.reference,
        title: ticket.title,
        message: trimmedBody,
      });
    }

    return { ok: true, comment: newComment };
  });

  if (res.ok && res.comment) {
    try {
      await syncCommentInsertToSupabase(res.comment);
      await syncTicketUpdateToSupabase(input.ticketId, { updated_at: res.comment.created_at });
      if (createdLog) {
        await syncActivityLogInsertToSupabase(createdLog);
      }
    } catch (err) {
      console.error('[Tickets Action] Supabase sync error in addTicketCommentAction:', err);
    }
  }

  return res;
}

export async function markNotificationReadAction(notificationId: string): Promise<{ ok: boolean }> {
  const auth = await requireStaff();
  if (!auth.ok) return { ok: false };

  return mutateDatabase((db) => {
    const item = db.notifications.find((n) => n.id === notificationId && n.user_id === auth.session.profile.id);
    if (item) item.is_read = true;
    return { ok: true };
  });
}

export async function markAllNotificationsReadAction(): Promise<{ ok: boolean }> {
  const auth = await requireStaff();
  if (!auth.ok) return { ok: false };

  return mutateDatabase((db) => {
    for (const item of db.notifications) {
      if (item.user_id === auth.session.profile.id) item.is_read = true;
    }
    return { ok: true };
  });
}

export async function manualCreateTicketAction(input: {
  fullName: string;
  email: string;
  staffId?: string;
  organizationId?: string;
  departmentId?: string;
  categoryId: string;
  title: string;
  description: string;
  priority?: TicketPriority;
}): Promise<{ ok: boolean; error?: string; reference?: string }> {
  const auth = await requireStaff();
  if (!auth.ok) return { ok: false, error: auth.error };

  const { profile } = auth.session;
  let createdTicket: Ticket | undefined;
  let createdLog: TicketActivityLog | undefined;

  const res = mutateDatabase((db) => {
    const reference = allocateNextTicketReference(db);
    const nowIso = new Date().toISOString();
    const ticketId = generateUuid('tkt');

    const org = (db.organizations || []).find((o) => o.id === input.organizationId) || (db.organizations || [])[0];
    const dept = db.departments.find((d) => d.id === input.departmentId);
    const cat = db.ticket_categories.find((c) => c.id === input.categoryId);
    if (!cat) return { ok: false, error: 'Category not found.' };

    const priority: TicketPriority = input.priority || cat.default_priority || 'medium';

    const newTicket: Ticket = {
      id: ticketId,
      reference,
      title: input.title.trim(),
      description: input.description.trim(),
      category_id: cat.id,
      category_name: cat.name,
      priority,
      status: 'open',
      requester_id: null,
      requester_name: input.fullName.trim(),
      requester_email: input.email.trim().toLowerCase(),
      requester_staff_id: input.staffId?.trim().toUpperCase() || 'MANUAL-ENTRY',
      department_id: dept?.id || db.departments[0]?.id || 'dept-gen',
      department_name: dept?.name || db.departments[0]?.name || 'General Operations',
      organization_id: org?.id || null,
      organization_name: org?.name || null,
      assigned_personnel_id: null,
      assigned_personnel_name: null,
      target_personnel_id: null,
      target_personnel_name: null,
      submission_channel: 'staff_portal',
      troubleshooting_steps: null,
      resolution_notes: null,
      requester_confirmed_resolved: false,
      reopen_count: 0,
      created_at: nowIso,
      updated_at: nowIso,
      assigned_at: null,
      resolved_at: null,
      closed_at: null,
    };

    db.tickets.unshift(newTicket);
    createdTicket = newTicket;

    createdLog = {
      id: generateUuid('act'),
      ticket_id: newTicket.id,
      ticket_reference: newTicket.reference,
      actor_id: profile.id,
      actor_name: profile.full_name,
      actor_role: profile.role,
      action: 'ticket_created',
      old_value: null,
      new_value: 'open',
      description: `Manual IT log ${reference} registered by ${profile.full_name}.`,
      created_at: nowIso,
    };
    db.ticket_activity_logs.unshift(createdLog);

    return { ok: true, reference, ticket: newTicket };
  });

  if (res.ok && createdTicket) {
    try {
      await syncTicketInsertToSupabase(createdTicket);
      if (createdLog) {
        await syncActivityLogInsertToSupabase(createdLog);
      }
    } catch (err) {
      console.error('[Tickets Action] Supabase sync error in manualCreateTicketAction:', err);
    }
  }

  return res;
}

export interface BulkCloseTicketsResult {
  ok: boolean;
  error?: string;
  closedCount: number;
  closedReferences: string[];
  skipped: { id: string; reference: string; reason: string }[];
}

/**
 * Bulk-closes multiple resolved logs selected by an IT rep.
 * Enforces the 30-minute requester feedback grace window per ticket (or immediate close if feedback was given).
 */
export async function bulkCloseTicketsAction(input: {
  ticketIds: string[];
  note?: string;
}): Promise<BulkCloseTicketsResult> {
  const auth = await requireStaff();
  if (!auth.ok) {
    return { ok: false, error: auth.error, closedCount: 0, closedReferences: [], skipped: [] };
  }

  const uniqueIds = Array.from(new Set((input.ticketIds || []).filter(Boolean))).slice(0, 500);
  if (uniqueIds.length === 0) {
    return {
      ok: false,
      error: 'Select at least one resolved log to mark as closed.',
      closedCount: 0,
      closedReferences: [],
      skipped: [],
    };
  }

  const { profile } = auth.session;
  const trimmedNote = input.note?.trim() || '';
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const updatedTickets: Ticket[] = [];
  const createdLogs: TicketActivityLog[] = [];
  const createdComments: TicketComment[] = [];
  const closedReferences: string[] = [];
  const skipped: { id: string; reference: string; reason: string }[] = [];

  mutateDatabase((db) => {
    const ticketById = new Map(db.tickets.map((t) => [t.id, t]));

    for (const ticketId of uniqueIds) {
      const ticket = ticketById.get(ticketId);
      if (!ticket) {
        skipped.push({ id: ticketId, reference: ticketId, reason: 'Ticket not found.' });
        continue;
      }

      if (!canWorkTicket(auth.session, ticket)) {
        skipped.push({
          id: ticket.id,
          reference: ticket.reference,
          reason: 'Not authorized to close this log.',
        });
        continue;
      }

      const eligibility = getCloseEligibility(ticket, nowMs);
      if (!eligibility.canClose) {
        skipped.push({
          id: ticket.id,
          reference: ticket.reference,
          reason: eligibility.label,
        });
        continue;
      }

      ticket.status = 'closed';
      ticket.closed_at = nowIso;
      ticket.updated_at = nowIso;
      updatedTickets.push({ ...ticket });
      closedReferences.push(ticket.reference);

      const closeReasonText =
        eligibility.reason === 'feedback_received'
          ? 'requester feedback received'
          : `${RESOLUTION_FEEDBACK_WINDOW_MINUTES}-minute feedback window elapsed`;

      const logEntry: TicketActivityLog = {
        id: generateUuid('act'),
        ticket_id: ticket.id,
        ticket_reference: ticket.reference,
        actor_id: profile.id,
        actor_name: profile.full_name,
        actor_role: profile.role,
        action: 'status_changed',
        old_value: 'resolved',
        new_value: 'closed',
        description: trimmedNote
          ? `Bulk closed log (${closeReasonText}) — "${trimmedNote}"`
          : `Bulk closed log (${closeReasonText}).`,
        created_at: nowIso,
      };
      db.ticket_activity_logs.unshift(logEntry);
      createdLogs.push(logEntry);

      if (trimmedNote) {
        const comment: TicketComment = {
          id: generateUuid('cmt'),
          ticket_id: ticket.id,
          author_id: profile.id,
          author_name: profile.full_name,
          author_role: profile.role,
          author_designation: profile.job_title || undefined,
          body: trimmedNote,
          is_internal: false,
          created_at: nowIso,
        };
        db.ticket_comments.push(comment);
        createdComments.push(comment);
      }
    }

    return { ok: true };
  });

  if (updatedTickets.length === 0) {
    const firstReason = skipped[0]?.reason || 'No selected logs are eligible to be closed yet.';
    return {
      ok: false,
      error: `No logs were closed. ${firstReason}`,
      closedCount: 0,
      closedReferences: [],
      skipped,
    };
  }

  try {
    for (const ticket of updatedTickets) {
      await syncTicketUpdateToSupabase(ticket.id, ticket);
    }
    for (const log of createdLogs) {
      await syncActivityLogInsertToSupabase(log);
    }
    for (const comment of createdComments) {
      await syncCommentInsertToSupabase(comment);
    }
  } catch (err) {
    console.error('[Tickets Action] Supabase sync error in bulkCloseTicketsAction:', err);
  }

  return {
    ok: true,
    closedCount: updatedTickets.length,
    closedReferences,
    skipped,
  };
}
