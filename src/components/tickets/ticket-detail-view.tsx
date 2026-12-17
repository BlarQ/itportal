'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Layers,
  Lock,
  MessageSquare,
  Send,
  ShieldAlert,
  User,
  UserCheck,
  Wrench,
  AlertCircle,
  FileCheck2,
} from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import {
  ComplaintTag,
  PriorityBadge,
  ReferenceBadge,
  StatusBadge,
} from '@/components/shared/badges';
import {
  addTicketCommentAction,
  assignTicketAction,
  updateTicketStatusAction,
  updateTroubleshootingAction,
} from '@/actions/tickets';
import { TICKET_STATUS_CONFIG } from '@/lib/constants';
import {
  cn,
  formatDateTime,
  formatFileSize,
  formatRelativeTime,
  getInitials,
} from '@/lib/utils';
import type { TicketStatus } from '@/types';
import { CustomSelect } from '@/components/shared/custom-select';

export function TicketDetailView({
  ticketId,
  backHref = '/it/queue',
  backLabel = 'Back to IT Support Queue',
}: {
  ticketId: string;
  backHref?: string;
  backLabel?: string;
}) {
  const {
    currentUser,
    currentPersonnel,
    tickets,
    comments,
    attachments,
    activityLogs,
    itPersonnel,
    refreshWorkspace,
  } = useWorkspace();

  const ticket = tickets.find((t) => t.id === ticketId || t.reference === ticketId);
  const ticketComments = comments.filter((c) => c.ticket_id === ticket?.id);
  const ticketAttachments = attachments.filter((a) => a.ticket_id === ticket?.id);
  const ticketActivities = activityLogs.filter((a) => a.ticket_id === ticket?.id);
  const activePersonnel = itPersonnel.filter((p) => p.account_status === 'active');

  const isAdmin = currentUser?.role === 'admin';
  const isLead = currentUser?.role === 'it_lead';
  const isAssignedToMe = currentPersonnel && ticket?.assigned_personnel_id === currentPersonnel.id;
  const canWork = isAdmin || isLead || isAssignedToMe;

  // Communication state
  const [replyBody, setReplyBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);

  // Status & Assignment state
  const [selectedStatus, setSelectedStatus] = useState<TicketStatus | ''>('');
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [assigneeId, setAssigneeId] = useState('');
  const [assignmentNote, setAssignmentNote] = useState('');
  const [assigning, setAssigning] = useState(false);

  const [troubleshootingText, setTroubleshootingText] = useState<string | null>(null);
  const [resolutionText, setResolutionText] = useState<string | null>(null);
  const [savingTechNotes, setSavingTechNotes] = useState(false);

  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  if (!ticket) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
        <p className="text-sm font-semibold text-slate-800">
          Ticket record not found or not permitted.
        </p>
        <p className="text-xs text-slate-500">
          This ticket may not exist or your IT role does not grant permission to view it.
        </p>
        <div className="pt-2">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backLabel}</span>
          </Link>
        </div>
      </div>
    );
  }

  const effectiveTroubleshooting =
    troubleshootingText !== null ? troubleshootingText : ticket.troubleshooting_steps || '';
  const effectiveResolution =
    resolutionText !== null ? resolutionText : ticket.resolution_notes || '';
  const effectiveStatus = (selectedStatus || ticket.status) as TicketStatus;
  const effectiveAssignee = assigneeId || ticket.assigned_personnel_id || '';

  async function handleSendComment(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket || !replyBody.trim()) return;
    setSendingReply(true);
    setFeedbackBanner(null);

    const res = await addTicketCommentAction({
      ticketId: ticket.id,
      body: replyBody,
      isInternal: isInternalNote,
    });

    setSendingReply(false);
    if (!res.ok) {
      setFeedbackBanner({ type: 'error', message: res.error || 'Failed to post message.' });
      return;
    }

    setReplyBody('');
    await refreshWorkspace();
    setFeedbackBanner({
      type: 'success',
      message: isInternalNote
        ? 'Internal IT note recorded (hidden from public).'
        : 'Public response posted and sent to employee.',
    });
  }

  async function handleAcceptOwnership() {
    if (!ticket) return;
    const targetItId = currentPersonnel?.id;

    if (!targetItId) {
      setFeedbackBanner({
        type: 'error',
        message: 'No active IT personnel profile linked to your user account.',
      });
      return;
    }

    setAssigning(true);
    const res = await assignTicketAction({
      ticketId: ticket.id,
      personnelId: targetItId,
      notes: 'Accepted ticket ownership from queue.',
      acceptAndStart: true,
    });
    setAssigning(false);

    if (!res.ok) {
      setFeedbackBanner({ type: 'error', message: res.error || 'Could not assign ticket.' });
      return;
    }

    await refreshWorkspace();
    setFeedbackBanner({
      type: 'success',
      message: 'You have accepted ownership of this ticket. Status moved to In Progress.',
    });
  }

  async function handleAssignPersonnel(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket || !effectiveAssignee) return;

    setAssigning(true);
    const res = await assignTicketAction({
      ticketId: ticket.id,
      personnelId: effectiveAssignee,
      notes: assignmentNote,
    });
    setAssigning(false);

    if (!res.ok) {
      setFeedbackBanner({ type: 'error', message: res.error || 'Assignment failed.' });
      return;
    }

    setAssignmentNote('');
    await refreshWorkspace();
    setFeedbackBanner({
      type: 'success',
      message: 'Ticket assignment updated successfully.',
    });
  }

  async function handleStatusTransition(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket) return;

    setUpdatingStatus(true);
    const res = await updateTicketStatusAction({
      ticketId: ticket.id,
      status: effectiveStatus,
      note: statusNote,
      troubleshootingSteps: effectiveTroubleshooting,
      resolutionNotes: effectiveResolution,
    });
    setUpdatingStatus(false);

    if (!res.ok) {
      setFeedbackBanner({ type: 'error', message: res.error || 'Status update failed.' });
      return;
    }

    setStatusNote('');
    await refreshWorkspace();
    setFeedbackBanner({
      type: 'success',
      message: `Status updated to ${TICKET_STATUS_CONFIG[effectiveStatus].label}.`,
    });
  }

  async function handleQuickClose() {
    if (!ticket) return;

    setUpdatingStatus(true);
    const res = await updateTicketStatusAction({
      ticketId: ticket.id,
      status: 'closed',
      note: 'Marked as closed after issue completion.',
      troubleshootingSteps: effectiveTroubleshooting,
      resolutionNotes: effectiveResolution,
    });
    setUpdatingStatus(false);

    if (!res.ok) {
      setFeedbackBanner({ type: 'error', message: res.error || 'Failed to close ticket.' });
      return;
    }

    await refreshWorkspace();
    setFeedbackBanner({
      type: 'success',
      message: `Ticket ${ticket.reference} marked as closed.`,
    });
  }

  async function handleSaveTechnicalDocumentation(e: React.FormEvent) {
    e.preventDefault();
    if (!ticket) return;

    setSavingTechNotes(true);
    const res = await updateTroubleshootingAction({
      ticketId: ticket.id,
      troubleshootingSteps: effectiveTroubleshooting,
      resolutionNotes: effectiveResolution,
    });
    setSavingTechNotes(false);

    if (!res.ok) {
      setFeedbackBanner({
        type: 'error',
        message: res.error || 'Could not save technical notes.',
      });
      return;
    }

    await refreshWorkspace();
    setFeedbackBanner({
      type: 'success',
      message: 'Troubleshooting steps and technical notes saved.',
    });
  }

  return (
    <div className="space-y-6 pb-16 animate-fade-in-up">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{backLabel}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <ReferenceBadge reference={ticket.reference} />
          <PriorityBadge priority={ticket.priority} />
          <StatusBadge status={ticket.status} />
          {ticket.is_personnel_complaint && <ComplaintTag />}
          {ticket.status !== 'closed' && (
            <button
              type="button"
              disabled={updatingStatus}
              onClick={() => void handleQuickClose()}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>{updatingStatus ? 'Closing…' : 'Mark as Closed'}</span>
            </button>
          )}
        </div>
      </div>

      {feedbackBanner && (
        <div
          className={cn(
            'px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between animate-pop',
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          )}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{feedbackBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-[11px] underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Grid: Details (Left) + IT Actions (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Issue Details & Activity */}
        <div className="lg:col-span-2 space-y-6">
          {/* Issue Header Card */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              {ticket.title}
            </h2>

            <div className="p-4 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-800 leading-relaxed whitespace-pre-line">
              {ticket.description}
            </div>

            {/* Attachments Section */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Supporting Attachments ({ticketAttachments.length})
              </h4>
              {ticketAttachments.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No attachments submitted with this ticket.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ticketAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 truncate">{att.file_name}</p>
                          <p className="text-[10px] text-slate-400">
                            {formatFileSize(att.file_size)} · {att.uploader_name}
                          </p>
                        </div>
                      </div>
                      <a
                        href={`/api/attachments/${att.id}`}
                        download={att.file_name}
                        className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-50"
                        title="Download securely"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Communication / Discussion */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-700" />
                <span>Ticket Communication ({ticketComments.length})</span>
              </h3>
            </div>

            {/* Comment List */}
            <div className="space-y-3">
              {ticketComments.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-2">No comments or notes posted yet.</p>
              ) : (
                ticketComments.map((c) => (
                  <div
                    key={c.id}
                    className={cn(
                      'p-4 rounded-lg border text-xs space-y-1.5',
                      c.is_internal
                        ? 'bg-amber-50/60 border-amber-200'
                        : 'bg-slate-50 border-slate-200'
                    )}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-900">{c.author_name}</span>
                        {c.is_internal ? (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-200/80 text-amber-900 font-bold uppercase tracking-wide">
                            Internal Note
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-500 font-normal">
                            ({c.author_role.replace('_', ' ')})
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 font-normal">
                        {formatRelativeTime(c.created_at)}
                      </span>
                    </div>
                    <p className="text-slate-700 leading-relaxed whitespace-pre-line">{c.body}</p>
                  </div>
                ))
              )}
            </div>

            {/* Reply Composer */}
            {canWork && (
              <form onSubmit={handleSendComment} className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Add a Response or Note</span>
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    <Lock className="w-3 h-3 text-amber-600" />
                    <span>Internal IT note (hidden from employee)</span>
                  </label>
                </div>

                <textarea
                  rows={3}
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder={
                    isInternalNote
                      ? 'Write private IT notes, root cause hypotheses, or internal handover details...'
                      : 'Type a message to the employee. This will appear on their tracking page and trigger an email notification...'
                  }
                  className="w-full p-3 rounded-lg border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 outline-none"
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={sendingReply || !replyBody.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold text-xs transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isInternalNote ? 'Post Internal Note' : 'Send Public Reply'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Activity Audit Timeline */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Audit & Activity History ({ticketActivities.length})
            </h3>
            <div className="space-y-3">
              {ticketActivities.map((act) => (
                <div key={act.id} className="flex items-start gap-3 text-xs">
                  <div className="w-2 h-2 rounded-full bg-slate-300 mt-1.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-slate-800 font-medium">{act.description}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {formatDateTime(act.created_at)} · {act.actor_name}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Metadata & IT Actions */}
        <div className="space-y-6">
          {/* Employee & Ticket Metadata */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 text-xs">
            <h3 className="font-bold uppercase tracking-wider text-slate-800 pb-2 border-b border-slate-100">
              Requester Information
            </h3>

            <div>
              <span className="text-slate-400 block text-[11px]">Employee Name</span>
              <span className="font-semibold text-slate-900">{ticket.requester_name}</span>
            </div>

            <div>
              <span className="text-slate-400 block text-[11px]">Staff ID</span>
              <span className="font-mono text-slate-800">{ticket.requester_staff_id}</span>
            </div>

            <div>
              <span className="text-slate-400 block text-[11px]">Department</span>
              <span className="text-slate-800">{ticket.department_name}</span>
            </div>

            <div>
              <span className="text-slate-400 block text-[11px]">Official Email</span>
              <span className="text-slate-800 font-mono">{ticket.requester_email}</span>
            </div>

            {ticket.requester_phone && (
              <div>
                <span className="text-slate-400 block text-[11px]">Phone / Ext.</span>
                <span className="text-slate-800 font-mono">{ticket.requester_phone}</span>
              </div>
            )}

            {ticket.target_personnel_name && (
              <div className="pt-2 border-t border-slate-100">
                <span className="text-amber-800 block text-[11px] font-semibold">
                  Referenced IT Personnel:
                </span>
                <span className="text-slate-800 font-medium">
                  {ticket.target_personnel_name} ({ticket.target_personnel_staff_id})
                </span>
              </div>
            )}
          </div>

          {/* Operational IT Controls */}
          {canWork && (
            <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs">
              <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between rounded-t-lg">
                <span className="font-semibold text-xs flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-emerald-400" />
                  IT Operations Workspace
                </span>
                <span className="text-[10px] font-mono text-slate-400 uppercase">
                  Authorized
                </span>
              </div>

              {/* Assignment */}
              <div className="p-5 space-y-3">
                <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                  Ownership & Assignment
                </span>

                {!isAssignedToMe && currentPersonnel && (
                  <button
                    type="button"
                    disabled={assigning}
                    onClick={() => void handleAcceptOwnership()}
                    className="w-full py-2 px-3 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs transition-colors"
                  >
                    Accept & Take Ownership
                  </button>
                )}

                {(isAdmin || isLead || isAssignedToMe || Boolean(currentPersonnel)) && (
                  <form onSubmit={handleAssignPersonnel} className="space-y-2.5 pt-1">
                    <label className="block text-[11px] font-medium text-slate-600">
                      {isAssignedToMe ? 'Reassign Ticket to Another Specialist:' : 'Assign / Reassign to Specialist:'}
                    </label>
                    <CustomSelect
                      value={effectiveAssignee}
                      onChange={(e) => setAssigneeId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-900"
                    >
                      <option value="">Select active IT specialist…</option>
                      {activePersonnel.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.full_name} ({person.staff_id}) — {person.designation}
                        </option>
                      ))}
                    </CustomSelect>

                    <input
                      type="text"
                      value={assignmentNote}
                      onChange={(e) => setAssignmentNote(e.target.value)}
                      placeholder="Optional assignment handover note..."
                      className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-xs"
                    />

                    <button
                      type="submit"
                      disabled={assigning || !effectiveAssignee}
                      className="w-full py-1.5 px-3 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {assigning ? 'Reassigning…' : isAssignedToMe ? 'Reassign Ticket' : 'Update Assignment'}
                    </button>
                  </form>
                )}
              </div>

              {/* Lifecycle Status Transition */}
              <form onSubmit={handleStatusTransition} className="p-5 space-y-3">
                <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-emerald-700" />
                  Update Ticket Lifecycle Status
                </span>

                <CustomSelect
                  value={effectiveStatus}
                  onChange={(e) => setSelectedStatus(e.target.value as TicketStatus)}
                  className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-900"
                >
                  <option value="open">Open (Unassigned / Pending)</option>
                  <option value="assigned">Assigned</option>
                  <option value="in_progress">In Progress</option>
                  <option value="pending_requester">Pending Requester (Waiting for user)</option>
                  <option value="pending_third_party">Pending Third Party (Vendor / ISP)</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed (Archived)</option>
                </CustomSelect>

                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Optional public note explaining the status change..."
                  className="w-full h-8 px-2.5 rounded-md border border-slate-200 text-xs"
                />

                <button
                  type="submit"
                  disabled={updatingStatus}
                  className="w-full py-1.5 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs"
                >
                  {updatingStatus ? 'Updating Status…' : 'Apply Status Change'}
                </button>
              </form>

              {/* Technical Documentation */}
              <form onSubmit={handleSaveTechnicalDocumentation} className="p-5 space-y-3">
                <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-emerald-700" />
                  Technical Documentation
                </span>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Troubleshooting Steps & Findings:
                  </label>
                  <textarea
                    rows={3}
                    value={effectiveTroubleshooting}
                    onChange={(e) => setTroubleshootingText(e.target.value)}
                    placeholder="Log diagnostic commands, hardware part replacements, network tests..."
                    className="w-full p-2.5 rounded-md border border-slate-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Resolution Notes:
                  </label>
                  <textarea
                    rows={2}
                    value={effectiveResolution}
                    onChange={(e) => setResolutionText(e.target.value)}
                    placeholder="Document root cause and final resolution for future knowledge base..."
                    className="w-full p-2.5 rounded-md border border-slate-300 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingTechNotes}
                  className="w-full py-1.5 px-3 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold text-xs"
                >
                  {savingTechNotes ? 'Saving…' : 'Save Technical Notes'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
