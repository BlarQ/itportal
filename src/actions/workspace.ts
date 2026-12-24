'use server';

import { getCurrentUser } from '@/lib/auth';
import { canViewTicket, isLeadOrAdmin } from '@/lib/permissions';
import { readDatabase, type DatabaseSchema } from '@/lib/store/server-db';
import { fetchFromSupabase, hasSupabaseConnection } from '@/lib/supabase/db';
import type {
  Department,
  ITPersonnel,
  NotificationItem,
  Organization,
  Permission,
  Profile,
  Role,
  SystemSetting,
  Ticket,
  TicketActivityLog,
  TicketAssignment,
  TicketAttachment,
  TicketCategory,
  TicketComment,
} from '@/types';

export interface WorkspaceSnapshot {
  authenticated: boolean;
  currentUser: Profile | null;
  currentPersonnel: ITPersonnel | null;
  demoAccounts: Profile[];
  roles: Role[];
  permissions: Permission[];
  organizations: Organization[];
  departments: Department[];
  categories: TicketCategory[];
  itPersonnel: ITPersonnel[];
  tickets: Ticket[];
  comments: TicketComment[];
  attachments: TicketAttachment[];
  activityLogs: TicketActivityLog[];
  assignments: TicketAssignment[];
  notifications: NotificationItem[];
  systemSettings: SystemSetting[];
  allProfiles: Profile[];
}

export async function getWorkspaceSnapshotAction(): Promise<WorkspaceSnapshot> {
  const session = await getCurrentUser();
  let db: DatabaseSchema | null = null;
  if (hasSupabaseConnection()) {
    try {
      db = await fetchFromSupabase();
    } catch (err) {
      console.warn('[Workspace] Supabase fetch fallback to local:', err);
    }
  }
  if (!db) {
    db = readDatabase();
  }

  const cleanProfiles: Profile[] = db.profiles.map(({ password_hash: _unused, ...rest }) => rest);

  // Enrich IT personnel with live ticket counts
  const enrichedPersonnel: ITPersonnel[] = db.it_personnel.map((person) => {
    const activeCount = db.tickets.filter(
      (t) => t.assigned_personnel_id === person.id && !['resolved', 'closed'].includes(t.status)
    ).length;
    const resolvedCount = db.tickets.filter(
      (t) => t.assigned_personnel_id === person.id && ['resolved', 'closed'].includes(t.status)
    ).length;
    const complaintsCount = db.tickets.filter(
      (t) => t.target_personnel_id === person.id && t.is_personnel_complaint
    ).length;

    return {
      ...person,
      active_ticket_count: activeCount,
      resolved_ticket_count: resolvedCount,
      complaints_against_count: complaintsCount,
    };
  });

  if (!session) {
    return {
      authenticated: false,
      currentUser: null,
      currentPersonnel: null,
      demoAccounts: cleanProfiles.filter((p) => p.is_active),
      roles: db.roles,
      permissions: db.permissions,
      organizations: db.organizations || [],
      departments: db.departments,
      categories: db.ticket_categories,
      itPersonnel: enrichedPersonnel,
      tickets: [],
      comments: [],
      attachments: [],
      activityLogs: [],
      assignments: [],
      notifications: [],
      systemSettings: db.system_settings,
      allProfiles: [],
    };
  }

  const { profile, personnelRecord } = session;
  const leadOrAdmin = isLeadOrAdmin(session);

  // Filter tickets by IT permissions
  const visibleTickets = leadOrAdmin
    ? db.tickets
    : db.tickets.filter((t) => canViewTicket(session, t));

  const visibleTicketIds = new Set(visibleTickets.map((t) => t.id));

  const visibleComments = db.ticket_comments.filter((c) => visibleTicketIds.has(c.ticket_id));
  const visibleAttachments = db.ticket_attachments.filter((a) => visibleTicketIds.has(a.ticket_id));
  const visibleActivityLogs = leadOrAdmin
    ? db.ticket_activity_logs
    : db.ticket_activity_logs.filter((l) => visibleTicketIds.has(l.ticket_id) || l.ticket_id === 'system-audit');
  const visibleAssignments = db.ticket_assignments.filter((asg) => visibleTicketIds.has(asg.ticket_id));
  const userNotifications = db.notifications.filter((n) => n.user_id === profile.id);

  return {
    authenticated: true,
    currentUser: profile,
    currentPersonnel: personnelRecord
      ? enrichedPersonnel.find((p) => p.id === personnelRecord.id) || personnelRecord
      : null,
    demoAccounts: cleanProfiles.filter((p) => p.is_active),
    roles: db.roles,
    permissions: db.permissions,
    organizations: db.organizations || [],
    departments: db.departments,
    categories: db.ticket_categories,
    itPersonnel: enrichedPersonnel,
    tickets: visibleTickets,
    comments: visibleComments,
    attachments: visibleAttachments,
    activityLogs: visibleActivityLogs,
    assignments: visibleAssignments,
    notifications: userNotifications,
    systemSettings: db.system_settings,
    allProfiles: cleanProfiles,
  };
}
