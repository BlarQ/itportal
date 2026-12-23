'use server';

import { getCurrentUser } from '@/lib/auth';
import {
  deleteStoredUpload,
  deleteUploadsFromSupabaseStorage,
  getLocalDatabaseFileSize,
  scanLocalUploadsDisk,
  type LocalUploadDiskStats,
} from '@/lib/security/files';
import {
  generateUuid,
  mutateDatabase,
  readDatabase,
  type DatabaseSchema,
} from '@/lib/store/server-db';
import {
  deleteActivityLogsByIdsFromSupabase,
  deleteAttachmentsFromSupabase,
  deleteNotificationsByIdsFromSupabase,
  deleteTicketsFromSupabase,
  fetchFromSupabase,
  hasSupabaseConnection,
  syncActivityLogInsertToSupabase,
} from '@/lib/supabase/db';
import { formatFileSize } from '@/lib/utils';
import type { TicketActivityLog, TicketStatus } from '@/types';

export type CleanupDateMode = 'before' | 'range';
export type TicketStatusScope = 'resolved_closed' | 'closed_only' | 'all';

export interface DatabaseCleanupInput {
  dateMode: CleanupDateMode;
  cutoffDate?: string;
  startDate?: string;
  endDate?: string;
  ticketStatusScope: TicketStatusScope;
  includeAttachments: boolean;
  includeTickets: boolean;
  includeActivityLogs: boolean;
  includeNotifications: boolean;
  includeOrphanFiles: boolean;
}

export interface StorageOverview {
  totalTickets: number;
  openTickets: number;
  resolvedOrClosedTickets: number;
  totalAttachments: number;
  totalAttachmentBytes: number;
  diskAttachmentFiles: number;
  diskAttachmentBytes: number;
  orphanDiskFiles: number;
  orphanDiskBytes: number;
  totalComments: number;
  totalActivityLogs: number;
  totalNotifications: number;
  localDbBytes: number;
  oldestTicketDate: string | null;
  oldestAttachmentDate: string | null;
  supabaseConnected: boolean;
}

export interface CleanupSampleAttachment {
  id: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  ticketReference: string;
  ticketStatus: string;
  createdAt: string;
  cascadedFromTicket: boolean;
}

export interface CleanupSampleTicket {
  id: string;
  reference: string;
  title: string;
  status: string;
  attachmentCount: number;
  attachmentBytes: number;
  createdAt: string;
}

export interface CleanupSampleOrphan {
  storageName: string;
  size: number;
  modifiedAt: string;
}

export interface DatabaseCleanupPreview {
  dateRangeLabel: string;
  attachmentsCount: number;
  attachmentsBytes: number;
  ticketsCount: number;
  commentsCount: number;
  assignmentsCount: number;
  activityLogsCount: number;
  notificationsCount: number;
  orphanFilesCount: number;
  orphanFilesBytes: number;
  estimatedBytesFreed: number;
  totalRecordsToRemove: number;
  sampleAttachments: CleanupSampleAttachment[];
  sampleTickets: CleanupSampleTicket[];
  sampleOrphans: CleanupSampleOrphan[];
}

export interface DatabaseCleanupExecutionResult {
  dateRangeLabel: string;
  attachmentsDeleted: number;
  attachmentBytesFreed: number;
  ticketsDeleted: number;
  commentsDeleted: number;
  assignmentsDeleted: number;
  activityLogsDeleted: number;
  notificationsDeleted: number;
  orphanFilesDeleted: number;
  orphanBytesFreed: number;
  totalBytesFreed: number;
  totalRecordsRemoved: number;
  supabaseSynced: boolean;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function requireSuperadmin() {
  const session = await getCurrentUser();
  if (!session || session.profile.role !== 'admin') {
    return {
      allowed: false as const,
      error: 'Only a System Administrator (Superadmin) can perform database and storage cleanup.',
    };
  }
  return { allowed: true as const, profile: session.profile };
}

async function loadAuthoritativeDatabase(): Promise<{
  db: DatabaseSchema;
  supabaseConnected: boolean;
}> {
  if (hasSupabaseConnection()) {
    try {
      const remote = await fetchFromSupabase();
      if (remote) {
        return { db: remote, supabaseConnected: true };
      }
    } catch (err) {
      console.warn('[Storage Cleanup] Supabase read fallback to local:', err);
    }
  }
  return { db: readDatabase(), supabaseConnected: false };
}

function getReferencedStorageNames(db: DatabaseSchema): Set<string> {
  const set = new Set<string>();
  for (const att of db.ticket_attachments) {
    if (att.storage_name) {
      set.add(att.storage_name.replace(/\\/g, '/'));
    }
  }
  return set;
}

function parseDateWindow(input: DatabaseCleanupInput):
  | { ok: true; startMs: number; endMs: number; label: string }
  | { ok: false; error: string } {
  const needsDate =
    input.includeAttachments ||
    input.includeTickets ||
    input.includeActivityLogs ||
    input.includeNotifications;

  if (!needsDate && input.includeOrphanFiles) {
    return {
      ok: true,
      startMs: Number.POSITIVE_INFINITY,
      endMs: Number.NEGATIVE_INFINITY,
      label: 'Orphaned disk files only',
    };
  }

  if (input.dateMode === 'before') {
    const cutoff = (input.cutoffDate || '').trim();
    if (!ISO_DATE_RE.test(cutoff)) {
      return { ok: false, error: 'Select a valid cut-off date.' };
    }
    const endMs = Date.parse(`${cutoff}T23:59:59.999+01:00`);
    if (!Number.isFinite(endMs)) {
      return { ok: false, error: 'Invalid cut-off date selected.' };
    }
    return {
      ok: true,
      startMs: Number.NEGATIVE_INFINITY,
      endMs,
      label: `On or before ${cutoff} (WAT)`,
    };
  }

  const start = (input.startDate || '').trim();
  const end = (input.endDate || '').trim();
  if (!ISO_DATE_RE.test(start) || !ISO_DATE_RE.test(end)) {
    return { ok: false, error: 'Select both a valid start date and end date.' };
  }
  const startMs = Date.parse(`${start}T00:00:00.000+01:00`);
  const endMs = Date.parse(`${end}T23:59:59.999+01:00`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return { ok: false, error: 'Invalid date range selected.' };
  }
  if (startMs > endMs) {
    return { ok: false, error: 'Start date cannot be later than end date.' };
  }
  return {
    ok: true,
    startMs,
    endMs,
    label: `${start} to ${end} (WAT)`,
  };
}

function matchesTicketStatusScope(
  status: TicketStatus,
  scope: TicketStatusScope
): boolean {
  if (scope === 'all') return true;
  if (scope === 'closed_only') return status === 'closed';
  return status === 'resolved' || status === 'closed';
}

function computeCleanupSelection(
  db: DatabaseSchema,
  diskStats: LocalUploadDiskStats,
  input: DatabaseCleanupInput
) {
  if (
    !input.includeAttachments &&
    !input.includeTickets &&
    !input.includeActivityLogs &&
    !input.includeNotifications &&
    !input.includeOrphanFiles
  ) {
    return { ok: false as const, error: 'Select at least one cleanup category.' };
  }

  const parsedWindow = parseDateWindow(input);
  if (!parsedWindow.ok) {
    return { ok: false as const, error: parsedWindow.error };
  }

  const { startMs, endMs, label: dateRangeLabel } = parsedWindow;
  const inDateWindow = (iso: string | null | undefined): boolean => {
    if (!iso) return false;
    const ts = Date.parse(iso);
    return Number.isFinite(ts) && ts >= startMs && ts <= endMs;
  };

  const ticketMap = new Map(db.tickets.map((t) => [t.id, t]));

  // 1. Tickets matching date window & status scope
  const matchedTickets = input.includeTickets
    ? db.tickets.filter(
        (t) =>
          inDateWindow(t.created_at) &&
          matchesTicketStatusScope(t.status, input.ticketStatusScope)
      )
    : [];
  const matchedTicketIds = new Set(matchedTickets.map((t) => t.id));

  // 2. Attachments: directly matched by date/status OR cascaded from matched tickets
  const matchedAttachments = db.ticket_attachments.filter((att) => {
    if (matchedTicketIds.has(att.ticket_id)) return true;
    if (!input.includeAttachments) return false;
    if (!inDateWindow(att.created_at)) return false;
    const parentTicket = ticketMap.get(att.ticket_id);
    if (!parentTicket) return true;
    return matchesTicketStatusScope(parentTicket.status, input.ticketStatusScope);
  });
  const matchedAttachmentIds = new Set(matchedAttachments.map((a) => a.id));

  // 3. Comments & assignments cascaded from matched tickets
  const matchedComments =
    matchedTicketIds.size > 0
      ? db.ticket_comments.filter((c) => matchedTicketIds.has(c.ticket_id))
      : [];
  const matchedAssignments =
    matchedTicketIds.size > 0
      ? db.ticket_assignments.filter((a) => matchedTicketIds.has(a.ticket_id))
      : [];

  // 4. Activity logs: directly matched by date OR linked to deleted tickets
  const matchedActivityLogs = db.ticket_activity_logs.filter((log) => {
    if (matchedTicketIds.has(log.ticket_id)) return true;
    return input.includeActivityLogs && inDateWindow(log.created_at);
  });
  const matchedActivityLogIds = new Set(matchedActivityLogs.map((l) => l.id));

  // 5. Notifications: directly matched by date OR linked to deleted tickets
  const matchedNotifications = db.notifications.filter((n) => {
    if (n.ticket_id && matchedTicketIds.has(n.ticket_id)) return true;
    return input.includeNotifications && inDateWindow(n.created_at);
  });
  const matchedNotificationIds = new Set(matchedNotifications.map((n) => n.id));

  // 6. Unreferenced orphan upload files on disk
  const matchedOrphans = input.includeOrphanFiles ? diskStats.orphanFiles : [];

  const attachmentsBytes = matchedAttachments.reduce((acc, a) => acc + (a.file_size || 0), 0);
  const orphanFilesBytes = matchedOrphans.reduce((acc, f) => acc + f.size, 0);

  // Estimate JSON/DB text overhead (~1.2 KB per ticket, ~0.4 KB per comment/log/notification)
  const metadataBytesEstimate =
    matchedTickets.length * 1200 +
    matchedComments.length * 400 +
    matchedAssignments.length * 300 +
    matchedActivityLogs.length * 350 +
    matchedNotifications.length * 250;

  const estimatedBytesFreed = attachmentsBytes + orphanFilesBytes + metadataBytesEstimate;
  const totalRecordsToRemove =
    matchedAttachments.length +
    matchedTickets.length +
    matchedComments.length +
    matchedAssignments.length +
    matchedActivityLogs.length +
    matchedNotifications.length +
    matchedOrphans.length;

  const sampleAttachments: CleanupSampleAttachment[] = [...matchedAttachments]
    .sort((a, b) => b.file_size - a.file_size)
    .slice(0, 30)
    .map((att) => {
      const parent = ticketMap.get(att.ticket_id);
      return {
        id: att.id,
        fileName: att.file_name,
        fileSize: att.file_size,
        fileType: att.file_type,
        ticketReference: parent?.reference || 'Unlinked',
        ticketStatus: parent?.status || 'unknown',
        createdAt: att.created_at,
        cascadedFromTicket: matchedTicketIds.has(att.ticket_id) && !input.includeAttachments,
      };
    });

  const sampleTickets: CleanupSampleTicket[] = [...matchedTickets]
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .slice(0, 25)
    .map((t) => {
      const tAtts = db.ticket_attachments.filter((a) => a.ticket_id === t.id);
      return {
        id: t.id,
        reference: t.reference,
        title: t.title,
        status: t.status,
        attachmentCount: tAtts.length,
        attachmentBytes: tAtts.reduce((sum, a) => sum + (a.file_size || 0), 0),
        createdAt: t.created_at,
      };
    });

  const sampleOrphans: CleanupSampleOrphan[] = [...matchedOrphans]
    .sort((a, b) => b.size - a.size)
    .slice(0, 20);

  return {
    ok: true as const,
    dateRangeLabel,
    matchedTickets,
    matchedTicketIds,
    matchedAttachments,
    matchedAttachmentIds,
    matchedComments,
    matchedAssignments,
    matchedActivityLogs,
    matchedActivityLogIds,
    matchedNotifications,
    matchedNotificationIds,
    matchedOrphans,
    preview: {
      dateRangeLabel,
      attachmentsCount: matchedAttachments.length,
      attachmentsBytes,
      ticketsCount: matchedTickets.length,
      commentsCount: matchedComments.length,
      assignmentsCount: matchedAssignments.length,
      activityLogsCount: matchedActivityLogs.length,
      notificationsCount: matchedNotifications.length,
      orphanFilesCount: matchedOrphans.length,
      orphanFilesBytes,
      estimatedBytesFreed,
      totalRecordsToRemove,
      sampleAttachments,
      sampleTickets,
      sampleOrphans,
    } satisfies DatabaseCleanupPreview,
  };
}

/**
 * Superadmin-only: returns live database record counts, attachment storage footprint,
 * and orphaned local upload statistics.
 */
export async function getStorageOverviewAction(): Promise<{
  ok: boolean;
  error?: string;
  overview?: StorageOverview;
}> {
  const auth = await requireSuperadmin();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const { db, supabaseConnected } = await loadAuthoritativeDatabase();
  const referencedNames = getReferencedStorageNames(db);
  // Also preserve any storage names referenced only in local DB if remote was authoritative
  if (supabaseConnected) {
    const localDb = readDatabase();
    for (const name of getReferencedStorageNames(localDb)) {
      referencedNames.add(name);
    }
  }
  const diskStats = scanLocalUploadsDisk(referencedNames);

  const openTickets = db.tickets.filter(
    (t) => !['resolved', 'closed'].includes(t.status)
  ).length;
  const resolvedOrClosedTickets = db.tickets.length - openTickets;
  const totalAttachmentBytes = db.ticket_attachments.reduce(
    (sum, a) => sum + (a.file_size || 0),
    0
  );

  const sortedTicketDates = db.tickets
    .map((t) => t.created_at)
    .filter(Boolean)
    .sort((a, b) => Date.parse(a) - Date.parse(b));
  const sortedAttachmentDates = db.ticket_attachments
    .map((a) => a.created_at)
    .filter(Boolean)
    .sort((a, b) => Date.parse(a) - Date.parse(b));

  return {
    ok: true,
    overview: {
      totalTickets: db.tickets.length,
      openTickets,
      resolvedOrClosedTickets,
      totalAttachments: db.ticket_attachments.length,
      totalAttachmentBytes,
      diskAttachmentFiles: diskStats.totalFiles,
      diskAttachmentBytes: diskStats.totalBytes,
      orphanDiskFiles: diskStats.orphanFiles.length,
      orphanDiskBytes: diskStats.orphanBytes,
      totalComments: db.ticket_comments.length,
      totalActivityLogs: db.ticket_activity_logs.length,
      totalNotifications: db.notifications.length,
      localDbBytes: getLocalDatabaseFileSize(),
      oldestTicketDate: sortedTicketDates[0] ?? null,
      oldestAttachmentDate: sortedAttachmentDates[0] ?? null,
      supabaseConnected,
    },
  };
}

/**
 * Superadmin-only dry run: computes exact records and storage space matching the selected dates.
 */
export async function previewDatabaseCleanupAction(
  input: DatabaseCleanupInput
): Promise<{ ok: boolean; error?: string; preview?: DatabaseCleanupPreview }> {
  const auth = await requireSuperadmin();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const { db, supabaseConnected } = await loadAuthoritativeDatabase();
  const referencedNames = getReferencedStorageNames(db);
  if (supabaseConnected) {
    const localDb = readDatabase();
    for (const name of getReferencedStorageNames(localDb)) {
      referencedNames.add(name);
    }
  }
  const diskStats = scanLocalUploadsDisk(referencedNames);

  const computed = computeCleanupSelection(db, diskStats, input);
  if (!computed.ok) {
    return { ok: false, error: computed.error };
  }

  return { ok: true, preview: computed.preview };
}

/**
 * Superadmin-only permanent cleanup: deletes selected old attachments, logs, and/or
 * orphaned upload files across local disk, local DB, Supabase Storage, and Supabase DB.
 */
export async function executeDatabaseCleanupAction(
  input: DatabaseCleanupInput
): Promise<{
  ok: boolean;
  error?: string;
  result?: DatabaseCleanupExecutionResult;
}> {
  const auth = await requireSuperadmin();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const { db: snapshotDb, supabaseConnected } = await loadAuthoritativeDatabase();
  const referencedNames = getReferencedStorageNames(snapshotDb);
  if (supabaseConnected) {
    const localDb = readDatabase();
    for (const name of getReferencedStorageNames(localDb)) {
      referencedNames.add(name);
    }
  }
  const diskStats = scanLocalUploadsDisk(referencedNames);

  const computed = computeCleanupSelection(snapshotDb, diskStats, input);
  if (!computed.ok) {
    return { ok: false, error: computed.error };
  }

  if (computed.preview.totalRecordsToRemove === 0) {
    return {
      ok: false,
      error: 'No matching attachments, logs, or orphan files were found for the selected criteria.',
    };
  }

  // 1. Delete binary attachment files from local disk & Supabase Storage
  let attachmentBytesFreed = 0;
  const storageNamesToDeleteFromCloud: string[] = [];

  for (const att of computed.matchedAttachments) {
    if (att.storage_name) {
      storageNamesToDeleteFromCloud.push(att.storage_name);
      const localDel = deleteStoredUpload(att.storage_name);
      attachmentBytesFreed += localDel.deleted ? localDel.bytesFreed : att.file_size || 0;
    } else {
      attachmentBytesFreed += att.file_size || 0;
    }
  }

  // 2. Delete unreferenced orphan upload files on local disk
  let orphanFilesDeleted = 0;
  let orphanBytesFreed = 0;
  for (const orphan of computed.matchedOrphans) {
    if (!referencedNames.has(orphan.storageName)) {
      const del = deleteStoredUpload(orphan.storageName);
      if (del.deleted) {
        orphanFilesDeleted += 1;
        orphanBytesFreed += del.bytesFreed;
      }
    }
  }

  const nowIso = new Date().toISOString();
  const totalBytesFreed = attachmentBytesFreed + orphanBytesFreed;

  const summaryParts: string[] = [];
  if (computed.matchedAttachments.length > 0) {
    summaryParts.push(
      `${computed.matchedAttachments.length} attachment(s) (${formatFileSize(attachmentBytesFreed)})`
    );
  }
  if (computed.matchedTickets.length > 0) {
    summaryParts.push(`${computed.matchedTickets.length} ticket log(s)`);
  }
  if (computed.matchedActivityLogs.length > 0) {
    summaryParts.push(`${computed.matchedActivityLogs.length} audit log(s)`);
  }
  if (computed.matchedNotifications.length > 0) {
    summaryParts.push(`${computed.matchedNotifications.length} notification(s)`);
  }
  if (orphanFilesDeleted > 0) {
    summaryParts.push(
      `${orphanFilesDeleted} orphan upload file(s) (${formatFileSize(orphanBytesFreed)})`
    );
  }

  const cleanupAuditEntry: TicketActivityLog = {
    id: generateUuid('act'),
    ticket_id: 'system-audit',
    actor_id: auth.profile.id,
    actor_name: auth.profile.full_name,
    actor_role: auth.profile.role,
    action: 'storage_cleanup',
    old_value: computed.dateRangeLabel,
    new_value: `${formatFileSize(totalBytesFreed)} freed`,
    description: `Executed database & storage cleanup (${computed.dateRangeLabel}): removed ${summaryParts.join(', ')}.`,
    created_at: nowIso,
  };

  // 3. Remove matched records from local database atomically and record cleanup audit event
  mutateDatabase((localDb) => {
    if (computed.matchedAttachmentIds.size > 0) {
      localDb.ticket_attachments = localDb.ticket_attachments.filter(
        (a) => !computed.matchedAttachmentIds.has(a.id)
      );
    }
    if (computed.matchedTicketIds.size > 0) {
      localDb.tickets = localDb.tickets.filter((t) => !computed.matchedTicketIds.has(t.id));
      localDb.ticket_comments = localDb.ticket_comments.filter(
        (c) => !computed.matchedTicketIds.has(c.ticket_id)
      );
      localDb.ticket_assignments = localDb.ticket_assignments.filter(
        (a) => !computed.matchedTicketIds.has(a.ticket_id)
      );
    }
    if (computed.matchedActivityLogIds.size > 0) {
      localDb.ticket_activity_logs = localDb.ticket_activity_logs.filter(
        (l) => !computed.matchedActivityLogIds.has(l.id)
      );
    }
    if (computed.matchedNotificationIds.size > 0) {
      localDb.notifications = localDb.notifications.filter(
        (n) => !computed.matchedNotificationIds.has(n.id)
      );
    }

    localDb.ticket_activity_logs.unshift(cleanupAuditEntry);
    return { ok: true };
  });

  // 4. Sync deletions to Supabase Storage and Supabase Postgres sequentially (avoids FK cascade lock contention)
  let supabaseSynced = false;
  if (hasSupabaseConnection()) {
    try {
      const storageOk = await deleteUploadsFromSupabaseStorage(storageNamesToDeleteFromCloud);
      const standaloneAttachmentIds = computed.matchedAttachments
        .filter((a) => !computed.matchedTicketIds.has(a.ticket_id))
        .map((a) => a.id);
      const attOk = await deleteAttachmentsFromSupabase(standaloneAttachmentIds);
      const tktOk = await deleteTicketsFromSupabase(Array.from(computed.matchedTicketIds));
      const logOk = await deleteActivityLogsByIdsFromSupabase(
        Array.from(computed.matchedActivityLogIds)
      );
      const notifOk = await deleteNotificationsByIdsFromSupabase(
        Array.from(computed.matchedNotificationIds)
      );
      const auditOk = await syncActivityLogInsertToSupabase(cleanupAuditEntry);
      supabaseSynced = storageOk && attOk && tktOk && logOk && notifOk && auditOk;
    } catch (err) {
      console.warn('[Storage Cleanup] Supabase sync error:', err);
      supabaseSynced = false;
    }
  }

  return {
    ok: true,
    result: {
      dateRangeLabel: computed.dateRangeLabel,
      attachmentsDeleted: computed.matchedAttachments.length,
      attachmentBytesFreed,
      ticketsDeleted: computed.matchedTickets.length,
      commentsDeleted: computed.matchedComments.length,
      assignmentsDeleted: computed.matchedAssignments.length,
      activityLogsDeleted: computed.matchedActivityLogs.length,
      notificationsDeleted: computed.matchedNotifications.length,
      orphanFilesDeleted,
      orphanBytesFreed,
      totalBytesFreed,
      totalRecordsRemoved: computed.preview.totalRecordsToRemove,
      supabaseSynced,
    },
  };
}
