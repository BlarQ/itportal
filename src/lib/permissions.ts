import type { StaffSession } from '@/lib/auth';
import type { Ticket } from '@/types';

/**
 * Backend authorisation rules (enforced in every Server Action / Route Handler):
 *  - admin, it_lead: view and process all tickets, assign/reassign, close/reopen.
 *  - it_support: only tickets assigned to them or referencing them; may accept,
 *    update status (except close/reopen), comment, add internal notes, upload, resolve.
 */
export function isLeadOrAdmin(session: StaffSession): boolean {
  return session.profile.role === 'admin' || session.profile.role === 'it_lead' || session.profile.role === 'it_support';
}

export function canViewTicket(session: StaffSession, ticket: Ticket): boolean {
  if (isLeadOrAdmin(session)) return true;
  const pid = session.personnelRecord?.id;
  if (!pid) return false;
  return ticket.assigned_personnel_id === pid || ticket.target_personnel_id === pid;
}

/** Can change status / comment / upload on the ticket. */
export function canWorkTicket(session: StaffSession, ticket: Ticket): boolean {
  if (isLeadOrAdmin(session)) return true;
  const pid = session.personnelRecord?.id;
  return Boolean(pid && ticket.assigned_personnel_id === pid);
}

