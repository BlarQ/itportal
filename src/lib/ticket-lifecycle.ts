import type { Ticket } from '@/types';

/**
 * After IT marks a log as Resolved, the requester gets a 30-minute feedback
 * grace window before IT can mark the log Closed without feedback.
 * If the requester submits confirmation feedback sooner, IT may close immediately.
 */
export const RESOLUTION_FEEDBACK_WINDOW_MINUTES = 30;
export const RESOLUTION_FEEDBACK_WINDOW_MS =
  RESOLUTION_FEEDBACK_WINDOW_MINUTES * 60 * 1000;

export type CloseEligibilityReason =
  | 'already_closed'
  | 'must_resolve_first'
  | 'awaiting_feedback_window'
  | 'feedback_received'
  | 'window_elapsed';

export interface CloseEligibility {
  canClose: boolean;
  reason: CloseEligibilityReason;
  label: string;
  remainingMs: number;
  remainingMinutes: number;
  closeableAtIso: string | null;
}

export function getCloseEligibility(
  ticket: Pick<
    Ticket,
    | 'status'
    | 'resolved_at'
    | 'updated_at'
    | 'requester_confirmed_resolved'
    | 'requester_feedback_at'
  >,
  nowMs: number = Date.now()
): CloseEligibility {
  if (ticket.status === 'closed') {
    return {
      canClose: false,
      reason: 'already_closed',
      label: 'Already closed',
      remainingMs: 0,
      remainingMinutes: 0,
      closeableAtIso: null,
    };
  }

  if (ticket.status !== 'resolved') {
    return {
      canClose: false,
      reason: 'must_resolve_first',
      label: 'Mark as Resolved first',
      remainingMs: 0,
      remainingMinutes: 0,
      closeableAtIso: null,
    };
  }

  if (ticket.requester_confirmed_resolved || Boolean(ticket.requester_feedback_at)) {
    return {
      canClose: true,
      reason: 'feedback_received',
      label: 'Feedback received — Ready to close',
      remainingMs: 0,
      remainingMinutes: 0,
      closeableAtIso: null,
    };
  }

  const resolvedTimestamp = ticket.resolved_at || ticket.updated_at;
  const resolvedMs = resolvedTimestamp ? Date.parse(resolvedTimestamp) : NaN;

  if (!Number.isFinite(resolvedMs)) {
    return {
      canClose: true,
      reason: 'window_elapsed',
      label: 'Ready to close',
      remainingMs: 0,
      remainingMinutes: 0,
      closeableAtIso: null,
    };
  }

  const closeableAtMs = resolvedMs + RESOLUTION_FEEDBACK_WINDOW_MS;
  const remainingMs = closeableAtMs - nowMs;

  if (remainingMs <= 0) {
    return {
      canClose: true,
      reason: 'window_elapsed',
      label: '30m window elapsed — Ready to close',
      remainingMs: 0,
      remainingMinutes: 0,
      closeableAtIso: new Date(closeableAtMs).toISOString(),
    };
  }

  const remainingMinutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  return {
    canClose: false,
    reason: 'awaiting_feedback_window',
    label: `Awaiting feedback (${remainingMinutes}m left)`,
    remainingMs,
    remainingMinutes,
    closeableAtIso: new Date(closeableAtMs).toISOString(),
  };
}

/** Returns `YYYY-MM` in Africa/Lagos timezone for month-level filtering and grouping. */
export function getTicketMonthKey(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'unknown';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(d);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  return year && month ? `${year}-${month}` : 'unknown';
}

/** Returns `YYYY-MM-DD` in Africa/Lagos timezone for date-level filtering. */
export function getTicketDateKey(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return year && month && day ? `${year}-${month}-${day}` : '';
}

/** Formats a `YYYY-MM` key into a human label like `"December 2026"`. */
export function formatMonthKeyLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const d = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}
