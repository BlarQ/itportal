import {
  getSupabaseAdmin,
  isSupabaseNetworkError,
  markSupabaseUnreachable,
} from './admin';
import { isSupabaseConfigured } from './client';
import type {
  Department,
  ITPersonnel,
  NotificationItem,
  Organization,
  PasswordResetOtp,
  Profile,
  SystemSetting,
  Ticket,
  TicketActivityLog,
  TicketAssignment,
  TicketCategory,
  TicketComment,
} from '@/types';
import type { DatabaseSchema } from '@/lib/store/server-db';
import { createDefaultOrganizations, readDatabase } from '@/lib/store/server-db';

/**
 * Checks if Supabase is connected and ready.
 */
export function hasSupabaseConnection(): boolean {
  return isSupabaseConfigured() && Boolean(getSupabaseAdmin());
}

/**
 * Fetches all tables from Supabase to construct a complete DatabaseSchema.
 * Returns null if Supabase is not configured or if an error occurs.
 */
export async function fetchFromSupabase(): Promise<DatabaseSchema | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  try {
    const results = await Promise.all([
      supabase.from('departments').select('*'),
      supabase.from('ticket_categories').select('*').order('sort_order', { ascending: true }),
      supabase.from('it_personnel').select('*').order('created_at', { ascending: true }),
      supabase.from('profiles').select('*'),
      supabase.from('roles').select('*'),
      supabase.from('permissions').select('*'),
      supabase.from('tickets').select('*').order('created_at', { ascending: false }),
      supabase.from('ticket_comments').select('*').order('created_at', { ascending: true }),
      supabase.from('ticket_attachments').select('*').order('created_at', { ascending: true }),
      supabase.from('ticket_activity_logs').select('*').order('created_at', { ascending: false }),
      supabase.from('ticket_assignments').select('*').order('created_at', { ascending: false }),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }),
      supabase.from('system_settings').select('*'),
      supabase.from('organizations').select('*').order('created_at', { ascending: true }),
    ]);

    if (results.some((r) => r.error && isSupabaseNetworkError(r.error))) {
      markSupabaseUnreachable();
      return null;
    }

    const [
      { data: departments },
      { data: categories },
      { data: personnel },
      { data: profiles },
      { data: roles },
      { data: permissions },
      { data: tickets },
      { data: comments },
      { data: attachments },
      { data: activityLogs },
      { data: assignments },
      { data: notifications },
      { data: settings },
      { data: organizations },
    ] = results;

    if (!departments || !categories || !personnel || !tickets) {
      return null;
    }

    const resolvedOrganizations: Organization[] =
      Array.isArray(organizations) && organizations.length > 0
        ? (organizations as Organization[])
        : readDatabase().organizations || createDefaultOrganizations();

    return {
      nextSerial: (tickets.length || 0) + 1,
      roles: roles || [],
      permissions: permissions || [],
      organizations: resolvedOrganizations,
      departments: departments || [],
      profiles: profiles || [],
      it_personnel: personnel || [],
      ticket_categories: categories || [],
      tickets: tickets || [],
      ticket_comments: comments || [],
      ticket_attachments: attachments || [],
      ticket_activity_logs: activityLogs || [],
      ticket_assignments: assignments || [],
      notifications: notifications || [],
      system_settings: settings || [],
    };
  } catch (err) {
    if (isSupabaseNetworkError(err)) {
      markSupabaseUnreachable();
    } else {
      console.error('[Supabase DB] Error fetching workspace from Supabase:', err);
    }
    return null;
  }
}

/**
 * Inserts a new ticket into Supabase.
 */
export async function syncTicketInsertToSupabase(ticket: Ticket): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('tickets').insert([ticket]);
    if (error) {
      if (isSupabaseNetworkError(error)) {
        markSupabaseUnreachable();
        return false;
      }
      if (/organization_id|organization_name|requester_feedback/i.test(error.message || '')) {
        const {
          organization_id: _oid,
          organization_name: _oname,
          requester_feedback: _rf,
          requester_feedback_rating: _rfr,
          requester_feedback_at: _rfa,
          ...legacyTicket
        } = ticket;
        void _oid;
        void _oname;
        void _rf;
        void _rfr;
        void _rfa;
        const retry = await supabase.from('tickets').insert([legacyTicket]);
        if (!retry.error) return true;
      }
      console.error('[Supabase DB] Failed to insert ticket:', error);
      return false;
    }
    return true;
  } catch (err) {
    if (isSupabaseNetworkError(err)) {
      markSupabaseUnreachable();
    } else {
      console.error('[Supabase DB] Exception inserting ticket:', err);
    }
    return false;
  }
}

/**
 * Updates an existing ticket in Supabase.
 * Gracefully falls back if optional newer feedback columns have not yet been migrated on remote Postgres.
 */
export async function syncTicketUpdateToSupabase(
  ticketId: string,
  updates: Partial<Ticket>
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase
      .from('tickets')
      .update(updates)
      .eq('id', ticketId);

    if (error) {
      if (isSupabaseNetworkError(error)) {
        markSupabaseUnreachable();
        return false;
      }
      // Retry without newly introduced optional feedback/organization columns if schema migration hasn't been applied yet
      if (/requester_feedback|organization_id|organization_name/i.test(error.message || '')) {
        const {
          requester_feedback: _rf,
          requester_feedback_rating: _rfr,
          requester_feedback_at: _rfa,
          organization_id: _oid,
          organization_name: _oname,
          ...legacyUpdates
        } = updates;
        void _rf;
        void _rfr;
        void _rfa;
        void _oid;
        void _oname;
        const retry = await supabase.from('tickets').update(legacyUpdates).eq('id', ticketId);
        if (!retry.error) return true;
      }
      console.error('[Supabase DB] Failed to update ticket:', error);
      return false;
    }
    return true;
  } catch (err) {
    if (isSupabaseNetworkError(err)) {
      markSupabaseUnreachable();
    } else {
      console.error('[Supabase DB] Exception updating ticket:', err);
    }
    return false;
  }
}

/**
 * Inserts a ticket comment into Supabase.
 */
export async function syncCommentInsertToSupabase(comment: TicketComment): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('ticket_comments').insert([comment]);
    if (error) {
      console.error('[Supabase DB] Failed to insert comment:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception inserting comment:', err);
    return false;
  }
}

/**
 * Inserts an activity log into Supabase.
 */
export async function syncActivityLogInsertToSupabase(
  activityLog: TicketActivityLog
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('ticket_activity_logs').insert([activityLog]);
    if (error) {
      console.error('[Supabase DB] Failed to insert activity log:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception inserting activity log:', err);
    return false;
  }
}

/**
 * Inserts a ticket assignment into Supabase and updates prior assignments.
 */
export async function syncAssignmentToSupabase(
  newAssignment: TicketAssignment,
  deactivatedAssignmentIds: string[] = []
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    if (deactivatedAssignmentIds.length > 0) {
      await supabase
        .from('ticket_assignments')
        .update({ is_active: false, unassigned_at: new Date().toISOString() })
        .in('id', deactivatedAssignmentIds);
    }

    const { error } = await supabase.from('ticket_assignments').insert([newAssignment]);
    if (error) {
      console.error('[Supabase DB] Failed to insert assignment:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception updating assignments:', err);
    return false;
  }
}

/**
 * Inserts a notification into Supabase.
 */
export async function syncNotificationInsertToSupabase(
  notification: NotificationItem
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('notifications').insert([notification]);
    if (error) {
      console.error('[Supabase DB] Failed to insert notification:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception inserting notification:', err);
    return false;
  }
}

/**
 * Inserts or updates an IT personnel in Supabase.
 */
export async function syncPersonnelToSupabase(personnel: ITPersonnel): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  // Resolve target profile_id and personnel id in Supabase
  let targetId = personnel.id;
  let resolvedProfileId = personnel.profile_id;

  if (personnel.email) {
    const { data: matchedProfile } = await supabase
      .from('profiles')
      .select('id')
      .ilike('email', personnel.email.trim())
      .maybeSingle();
    if (matchedProfile?.id) {
      resolvedProfileId = matchedProfile.id;
    }

    const { data: matchedPersonnel } = await supabase
      .from('it_personnel')
      .select('id')
      .ilike('email', personnel.email.trim())
      .maybeSingle();
    if (matchedPersonnel?.id) {
      targetId = matchedPersonnel.id;
    }
  }

  const payload = {
    id: targetId,
    profile_id: resolvedProfileId,
    full_name: personnel.full_name,
    staff_id: personnel.staff_id,
    email: personnel.email,
    department_unit: personnel.department_unit,
    designation: personnel.designation,
    contact_phone: personnel.contact_phone,
    avatar_url: personnel.avatar_url,
    specialisation: personnel.specialisation,
    account_status: personnel.account_status,
    created_at: personnel.created_at,
    updated_at: personnel.updated_at || new Date().toISOString(),
  };

  try {
    const { error } = await supabase.from('it_personnel').upsert([payload]);
    if (error) {
      console.error('[Supabase DB] Failed to upsert personnel:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception upserting personnel:', err);
    return false;
  }
}

/**
 * Upserts an organization / client option in Supabase.
 */
export async function syncOrganizationToSupabase(org: Organization): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('organizations').upsert([org]);
    if (error) {
      if (isSupabaseNetworkError(error)) {
        markSupabaseUnreachable();
        return false;
      }
      console.error('[Supabase DB] Failed to upsert organization:', error);
      return false;
    }
    return true;
  } catch (err) {
    if (isSupabaseNetworkError(err)) {
      markSupabaseUnreachable();
    } else {
      console.error('[Supabase DB] Exception upserting organization:', err);
    }
    return false;
  }
}

/**
 * Deletes an organization / client option from Supabase.
 */
export async function deleteOrganizationFromSupabase(id: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('organizations').delete().eq('id', id);
    if (error) {
      if (isSupabaseNetworkError(error)) {
        markSupabaseUnreachable();
        return false;
      }
      console.error('[Supabase DB] Failed to delete organization from Supabase:', error);
      return false;
    }
    return true;
  } catch (err) {
    if (isSupabaseNetworkError(err)) {
      markSupabaseUnreachable();
    } else {
      console.error('[Supabase DB] Exception deleting organization from Supabase:', err);
    }
    return false;
  }
}

/**
 * Upserts a department in Supabase.
 */
export async function syncDepartmentToSupabase(dept: Department): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('departments').upsert([dept]);
    if (error) {
      console.error('[Supabase DB] Failed to upsert department:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception upserting department:', err);
    return false;
  }
}

/**
 * Upserts a ticket category in Supabase.
 */
export async function syncCategoryToSupabase(cat: TicketCategory): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('ticket_categories').upsert([cat]);
    if (error) {
      console.error('[Supabase DB] Failed to upsert category:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception upserting category:', err);
    return false;
  }
}

/**
 * Upserts a system setting in Supabase.
 */
export async function syncSettingToSupabase(setting: SystemSetting): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('system_settings').upsert([setting], { onConflict: 'key' });
    if (error) {
      console.error('[Supabase DB] Failed to upsert setting:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception upserting setting:', err);
    return false;
  }
}

/**
 * Inserts a password reset OTP record into Supabase.
 */
export async function syncPasswordResetOtpToSupabase(token: PasswordResetOtp): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('password_reset_tokens').insert([token]);
    if (error) {
      console.error('[Supabase DB] Failed to insert password reset token:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception inserting password reset token:', err);
    return false;
  }
}

/**
 * Marks a password reset OTP token as used in Supabase.
 */
export async function syncPasswordResetOtpUsedToSupabase(tokenId: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase
      .from('password_reset_tokens')
      .update({ used: true })
      .eq('id', tokenId);
    if (error) {
      console.error('[Supabase DB] Failed to mark OTP token as used:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception marking OTP as used:', err);
    return false;
  }
}

/**
 * Syncs updated password hash for a user to Supabase profiles.
 */
export async function syncPasswordUpdateToSupabase(
  email: string,
  passwordHash: string
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase
      .from('profiles')
      .update({
        password_hash: passwordHash,
        updated_at: new Date().toISOString(),
      })
      .ilike('email', email.trim());
    if (error) {
      console.error('[Supabase DB] Failed to sync updated password hash:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception updating password in Supabase:', err);
    return false;
  }
}

/**
 * Upserts a staff profile in Supabase profiles table.
 */
export async function syncProfileToSupabase(profile: Partial<Profile> & { id: string }): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  let targetId = profile.id;
  if (profile.email) {
    const { data: matchedProfile } = await supabase
      .from('profiles')
      .select('id')
      .ilike('email', profile.email.trim())
      .maybeSingle();
    if (matchedProfile?.id) {
      targetId = matchedProfile.id;
    }
  }

  const payload: Record<string, unknown> = {
    id: targetId,
  };
  if (profile.full_name) payload.full_name = profile.full_name;
  if (profile.staff_id) payload.staff_id = profile.staff_id;
  if (profile.email) payload.email = profile.email;
  if (profile.department_id !== undefined) payload.department_id = profile.department_id;
  if (profile.department_name !== undefined) payload.department_name = profile.department_name;
  if (profile.role_id) payload.role_id = profile.role_id;
  if (profile.role) payload.role = profile.role;
  if (profile.job_title !== undefined) payload.job_title = profile.job_title;
  if (profile.phone !== undefined) payload.phone = profile.phone;
  if (profile.avatar_url !== undefined) payload.avatar_url = profile.avatar_url;
  if (profile.is_active !== undefined) payload.is_active = profile.is_active;
  payload.updated_at = new Date().toISOString();

  try {
    const { error } = await supabase.from('profiles').upsert([payload]);
    if (error) {
      console.error('[Supabase DB] Failed to upsert profile in Supabase:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception upserting profile in Supabase:', err);
    return false;
  }
}

/**
 * Deletes an IT personnel record from Supabase.
 */
export async function deletePersonnelFromSupabase(id: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('it_personnel').delete().eq('id', id);
    if (error) {
      console.error('[Supabase DB] Failed to delete personnel from Supabase:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception deleting personnel from Supabase:', err);
    return false;
  }
}

/**
 * Deletes a corporate department from Supabase.
 */
export async function deleteDepartmentFromSupabase(id: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('departments').delete().eq('id', id);
    if (error) {
      console.error('[Supabase DB] Failed to delete department from Supabase:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception deleting department from Supabase:', err);
    return false;
  }
}

/**
 * Deletes a ticket category from Supabase.
 */
export async function deleteCategoryFromSupabase(id: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('ticket_categories').delete().eq('id', id);
    if (error) {
      console.error('[Supabase DB] Failed to delete category from Supabase:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception deleting category from Supabase:', err);
    return false;
  }
}

/**
 * Clears all activity/audit logs from Supabase.
 */
export async function clearAllActivityLogsInSupabase(): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    const { error } = await supabase.from('ticket_activity_logs').delete().neq('id', 'keep-none');
    if (error) {
      console.error('[Supabase DB] Failed to clear activity logs:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase DB] Exception clearing activity logs:', err);
    return false;
  }
}

async function batchDeleteByIds(table: string, ids: string[]): Promise<boolean> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return true;

  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  try {
    for (let i = 0; i < uniqueIds.length; i += 200) {
      const chunk = uniqueIds.slice(i, i + 200);
      const { error } = await supabase.from(table).delete().in('id', chunk);
      if (error) {
        if (isSupabaseNetworkError(error)) {
          markSupabaseUnreachable();
          return false;
        }
        console.error(`[Supabase DB] Failed to delete from ${table}:`, error);
        return false;
      }
    }
    return true;
  } catch (err) {
    if (isSupabaseNetworkError(err)) {
      markSupabaseUnreachable();
    } else {
      console.error(`[Supabase DB] Exception deleting from ${table}:`, err);
    }
    return false;
  }
}

/** Deletes selected ticket attachment metadata rows from Supabase. */
export async function deleteAttachmentsFromSupabase(ids: string[]): Promise<boolean> {
  return batchDeleteByIds('ticket_attachments', ids);
}

/** Deletes selected ticket records from Supabase (cascades comments, attachments, and assignments). */
export async function deleteTicketsFromSupabase(ids: string[]): Promise<boolean> {
  return batchDeleteByIds('tickets', ids);
}

/** Deletes selected activity/audit log rows from Supabase. */
export async function deleteActivityLogsByIdsFromSupabase(ids: string[]): Promise<boolean> {
  return batchDeleteByIds('ticket_activity_logs', ids);
}

/** Deletes selected notification rows from Supabase. */
export async function deleteNotificationsByIdsFromSupabase(ids: string[]): Promise<boolean> {
  return batchDeleteByIds('notifications', ids);
}

