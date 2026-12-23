'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Database,
  FileText,
  HardDrive,
  Loader2,
  Paperclip,
  RotateCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { CustomSelect } from '@/components/shared/custom-select';
import { ReferenceBadge, StatusBadge } from '@/components/shared/badges';
import {
  executeDatabaseCleanupAction,
  getStorageOverviewAction,
  previewDatabaseCleanupAction,
  type CleanupDateMode,
  type DatabaseCleanupExecutionResult,
  type DatabaseCleanupInput,
  type DatabaseCleanupPreview,
  type StorageOverview,
  type TicketStatusScope,
} from '@/actions/storage-cleanup';
import { cn, formatDateTime, formatFileSize, formatLagosDateTime } from '@/lib/utils';
import type { TicketStatus } from '@/types';

function toLagosIsoDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function getDaysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toLagosIsoDate(d);
}

const RETENTION_PRESETS = [
  { label: 'Older than 30 days', days: 30 },
  { label: 'Older than 60 days', days: 60 },
  { label: 'Older than 90 days', days: 90 },
  { label: 'Older than 6 months', days: 180 },
  { label: 'Older than 1 year', days: 365 },
  { label: 'Up to Today', days: 0 },
] as const;

export default function AdminStorageCleanupPage() {
  const { currentUser, refreshWorkspace } = useWorkspace();

  const [overview, setOverview] = useState<StorageOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  // Filter controls
  const [dateMode, setDateMode] = useState<CleanupDateMode>('before');
  const [cutoffDate, setCutoffDate] = useState<string>(() => getDaysAgoIso(90));
  const [startDate, setStartDate] = useState<string>(() => getDaysAgoIso(365));
  const [endDate, setEndDate] = useState<string>(() => getDaysAgoIso(30));
  const [activePresetDays, setActivePresetDays] = useState<number | null>(90);

  const [ticketStatusScope, setTicketStatusScope] =
    useState<TicketStatusScope>('resolved_closed');

  // Cleanup targets (Attachments checked by default to prioritize storage reclamation)
  const [includeAttachments, setIncludeAttachments] = useState(true);
  const [includeTickets, setIncludeTickets] = useState(false);
  const [includeActivityLogs, setIncludeActivityLogs] = useState(false);
  const [includeNotifications, setIncludeNotifications] = useState(false);
  const [includeOrphanFiles, setIncludeOrphanFiles] = useState(false);

  // Preview & Execution state
  const [preview, setPreview] = useState<DatabaseCleanupPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewTab, setPreviewTab] = useState<'attachments' | 'tickets' | 'orphans'>(
    'attachments'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [lastResult, setLastResult] = useState<DatabaseCleanupExecutionResult | null>(null);

  const isSuperadmin = currentUser?.role === 'admin';

  const buildInput = useCallback((): DatabaseCleanupInput => {
    return {
      dateMode,
      cutoffDate,
      startDate,
      endDate,
      ticketStatusScope,
      includeAttachments,
      includeTickets,
      includeActivityLogs,
      includeNotifications,
      includeOrphanFiles,
    };
  }, [
    dateMode,
    cutoffDate,
    startDate,
    endDate,
    ticketStatusScope,
    includeAttachments,
    includeTickets,
    includeActivityLogs,
    includeNotifications,
    includeOrphanFiles,
  ]);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const res = await getStorageOverviewAction();
      if (res.ok && res.overview) {
        setOverview(res.overview);
      }
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const runPreview = useCallback(async (input: DatabaseCleanupInput) => {
    setPreviewing(true);
    setErrorMessage(null);
    try {
      const res = await previewDatabaseCleanupAction(input);
      if (!res.ok || !res.preview) {
        setPreview(null);
        setErrorMessage(res.error || 'Could not calculate cleanup preview.');
        return;
      }
      setPreview(res.preview);
      if (res.preview.attachmentsCount > 0) {
        setPreviewTab('attachments');
      } else if (res.preview.ticketsCount > 0) {
        setPreviewTab('tickets');
      } else if (res.preview.orphanFilesCount > 0) {
        setPreviewTab('orphans');
      }
    } finally {
      setPreviewing(false);
    }
  }, []);

  // Load initial storage overview for Superadmin
  useEffect(() => {
    if (!isSuperadmin) return;
    let cancelled = false;

    getStorageOverviewAction()
      .then((res) => {
        if (!cancelled && res.ok && res.overview) {
          setOverview(res.overview);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingOverview(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isSuperadmin]);

  // Auto-update dry-run preview whenever criteria change (debounced slightly for smooth typing)
  useEffect(() => {
    if (!isSuperadmin) return;
    const timer = window.setTimeout(() => {
      void runPreview(buildInput());
    }, 180);
    return () => window.clearTimeout(timer);
  }, [isSuperadmin, buildInput, runPreview]);

  function handleSelectPreset(days: number) {
    setDateMode('before');
    setCutoffDate(getDaysAgoIso(days));
    setActivePresetDays(days);
    setLastResult(null);
  }

  function handleOpenConfirm() {
    if (!preview || preview.totalRecordsToRemove === 0) return;
    setConfirmChecked(false);
    setShowConfirmModal(true);
  }

  async function handleExecuteCleanup() {
    if (!confirmChecked) return;
    setExecuting(true);
    setErrorMessage(null);
    try {
      const input = buildInput();
      const res = await executeDatabaseCleanupAction(input);
      if (!res.ok || !res.result) {
        setErrorMessage(res.error || 'Database cleanup failed.');
        setShowConfirmModal(false);
        return;
      }
      setLastResult(res.result);
      setShowConfirmModal(false);
      setConfirmChecked(false);
      await Promise.all([loadOverview(), refreshWorkspace(), runPreview(input)]);
    } catch (err) {
      console.error('[Storage Cleanup] Execution failed:', err);
      setErrorMessage('An unexpected error occurred while executing database cleanup.');
      setShowConfirmModal(false);
    } finally {
      setExecuting(false);
    }
  }

  if (!isSuperadmin) {
    return (
      <PortalShell
        section="admin"
        title="Storage & Log Cleanup — Restricted"
        subtitle="Only System Administrators (Superadmins) may purge historical logs and attachments."
      >
        <div className="max-w-xl bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-amber-800 font-semibold text-sm">
            <ShieldAlert className="w-5 h-5 text-amber-600" />
            <span>Superadmin Privileges Required</span>
          </div>
          <p className="text-xs font-normal text-slate-600 leading-relaxed">
            Database and attachment cleanup permanently deletes historical files and records to free
            storage space. Only accounts with the <code className="font-mono">admin</code> role may
            access this module.
          </p>
          <Link
            href="/it"
            className="inline-flex items-center px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            Return to IT Workspace
          </Link>
        </div>
      </PortalShell>
    );
  }

  const showTicketStatusFilter = includeAttachments || includeTickets;
  const needsDateSelection =
    includeAttachments || includeTickets || includeActivityLogs || includeNotifications;

  const confirmModal = showConfirmModal && preview ? (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm permanent database and attachment cleanup"
      onClick={() => {
        if (!executing) setShowConfirmModal(false);
      }}
    >
      <div
        className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900">
              Confirm Permanent Cleanup
            </h3>
            <p className="text-xs font-normal text-slate-600 leading-relaxed">
              This action permanently deletes the matched files and records from storage and cannot
              be undone.
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Date Selection</span>
            <span className="font-semibold text-slate-900">{preview.dateRangeLabel}</span>
          </div>
          {preview.attachmentsCount > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Attachments to delete</span>
              <span className="font-semibold text-rose-700">
                {preview.attachmentsCount} file(s) ({formatFileSize(preview.attachmentsBytes)})
              </span>
            </div>
          )}
          {preview.ticketsCount > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Ticket logs (+ linked comments/assignments)</span>
              <span className="font-semibold text-rose-700">
                {preview.ticketsCount} ticket(s)
              </span>
            </div>
          )}
          {preview.activityLogsCount > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Activity &amp; audit logs</span>
              <span className="font-semibold text-rose-700">
                {preview.activityLogsCount} entry(s)
              </span>
            </div>
          )}
          {preview.notificationsCount > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Notifications</span>
              <span className="font-semibold text-rose-700">
                {preview.notificationsCount} item(s)
              </span>
            </div>
          )}
          {preview.orphanFilesCount > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Orphaned upload files on disk</span>
              <span className="font-semibold text-rose-700">
                {preview.orphanFilesCount} file(s) ({formatFileSize(preview.orphanFilesBytes)})
              </span>
            </div>
          )}
          <div className="pt-2 mt-2 border-t border-slate-200 flex items-center justify-between">
            <span className="font-semibold text-slate-800">Estimated space reclaimed</span>
            <span className="font-mono font-semibold text-emerald-700">
              {formatFileSize(preview.estimatedBytesFreed)}
            </span>
          </div>
        </div>

        <label className="flex items-start gap-2.5 p-3 rounded-lg border border-rose-200 bg-rose-50/70 cursor-pointer text-xs text-rose-900">
          <input
            type="checkbox"
            checked={confirmChecked}
            onChange={(e) => setConfirmChecked(e.target.checked)}
            disabled={executing}
            className="mt-0.5 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
          />
          <span className="font-normal leading-relaxed">
            I understand that these selected files and log records will be permanently erased and a
            cleanup summary will be recorded in the security audit trail.
          </span>
        </label>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setShowConfirmModal(false)}
            disabled={executing}
            className="px-4 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleExecuteCleanup()}
            disabled={!confirmChecked || executing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold"
          >
            {executing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Cleaning Up…</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                <span>Permanently Delete</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <PortalShell
      section="admin"
      title="Storage & Old Log Cleanup"
      subtitle="Reclaim database and file storage space by purging old attachments, resolved ticket logs, audit history, and unreferenced upload files by date."
      headerActions={
        <button
          type="button"
          onClick={() => {
            void loadOverview();
            void runPreview(buildInput());
          }}
          disabled={loadingOverview || previewing}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold disabled:opacity-50"
        >
          <RotateCw
            className={cn(
              'w-3.5 h-3.5 text-slate-500',
              (loadingOverview || previewing) && 'animate-spin'
            )}
          />
          <span>Refresh Storage</span>
        </button>
      }
    >
      <div className="space-y-6">
        {/* Completion Banner */}
        {lastResult && (
          <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold text-emerald-950">
                  Cleanup completed — {formatFileSize(lastResult.totalBytesFreed)} reclaimed
                </p>
                <p className="font-normal text-emerald-800">
                  Window: {lastResult.dateRangeLabel} · Removed {lastResult.attachmentsDeleted}{' '}
                  attachment(s), {lastResult.ticketsDeleted} ticket log(s),{' '}
                  {lastResult.activityLogsDeleted} audit log(s), {lastResult.notificationsDeleted}{' '}
                  notification(s), and {lastResult.orphanFilesDeleted} orphan file(s).
                </p>
              </div>
            </div>
            <Link
              href="/admin/audit"
              className="shrink-0 font-semibold text-emerald-800 hover:underline"
            >
              View Audit Entry →
            </Link>
          </div>
        )}

        {/* Storage & Database Footprint KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold uppercase tracking-wider">Attachment Storage</span>
              <Paperclip className="w-4 h-4 text-sky-600" />
            </div>
            <p className="text-2xl font-semibold text-slate-900 font-mono">
              {overview
                ? formatFileSize(
                    Math.max(overview.totalAttachmentBytes, overview.diskAttachmentBytes)
                  )
                : '—'}
            </p>
            <p className="text-xs font-normal text-slate-500">
              {overview
                ? `${overview.totalAttachments} linked file(s)${
                    overview.orphanDiskFiles > 0
                      ? ` · ${overview.orphanDiskFiles} orphan (${formatFileSize(
                          overview.orphanDiskBytes
                        )})`
                      : ''
                  }`
                : 'Calculating…'}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold uppercase tracking-wider">Ticket Logs</span>
              <FileText className="w-4 h-4 text-slate-600" />
            </div>
            <p className="text-2xl font-semibold text-slate-900 font-mono">
              {overview ? overview.totalTickets : '—'}
            </p>
            <p className="text-xs font-normal text-slate-500">
              {overview
                ? `${overview.resolvedOrClosedTickets} resolved/closed · ${overview.openTickets} active`
                : 'Calculating…'}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold uppercase tracking-wider">Audit &amp; Alerts</span>
              <Database className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-semibold text-slate-900 font-mono">
              {overview ? overview.totalActivityLogs + overview.totalNotifications : '—'}
            </p>
            <p className="text-xs font-normal text-slate-500">
              {overview
                ? `${overview.totalActivityLogs} audit · ${overview.totalNotifications} notifications`
                : 'Calculating…'}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold uppercase tracking-wider">Database Store</span>
              <HardDrive className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-semibold text-slate-900 font-mono">
              {overview ? formatFileSize(overview.localDbBytes) : '—'}
            </p>
            <p className="text-xs font-normal text-slate-500">
              {overview
                ? overview.supabaseConnected
                  ? 'Local store + Supabase synced'
                  : 'Local database store active'
                : 'Calculating…'}
            </p>
          </div>
        </div>

        {/* Main Cleanup Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Date Selection & Targets */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            {/* Step 1: Date Selection */}
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-sky-600" />
                  <h2 className="text-sm font-semibold text-slate-900">
                    1. Select Cleanup Dates
                  </h2>
                </div>
                <span className="text-xs font-mono text-slate-500">Africa/Lagos (WAT)</span>
              </div>

              {/* Date Mode Toggle */}
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setDateMode('before');
                    setLastResult(null);
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-md text-xs font-semibold transition-colors',
                    dateMode === 'before'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  Older Than Cut-off Date
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDateMode('range');
                    setActivePresetDays(null);
                    setLastResult(null);
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-md text-xs font-semibold transition-colors',
                    dateMode === 'range'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  )}
                >
                  Custom Date Range
                </button>
              </div>

              {dateMode === 'before' ? (
                <div className="space-y-3">
                  {/* Quick Retention Presets */}
                  <div className="flex flex-wrap gap-1.5">
                    {RETENTION_PRESETS.map((preset) => (
                      <button
                        key={preset.days}
                        type="button"
                        onClick={() => handleSelectPreset(preset.days)}
                        className={cn(
                          'px-2.5 py-1.5 rounded-md border text-xs transition-colors',
                          activePresetDays === preset.days
                            ? 'border-sky-600 bg-sky-50 text-sky-800 font-semibold'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-normal'
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="max-w-xs space-y-1">
                    <label
                      htmlFor="cleanup-cutoff-date"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Remove records created on or before
                    </label>
                    <input
                      id="cleanup-cutoff-date"
                      type="date"
                      value={cutoffDate}
                      disabled={!needsDateSelection}
                      onChange={(e) => {
                        setCutoffDate(e.target.value);
                        setActivePresetDays(null);
                        setLastResult(null);
                      }}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-mono text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-50"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="cleanup-start-date"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      From Date (Inclusive)
                    </label>
                    <input
                      id="cleanup-start-date"
                      type="date"
                      value={startDate}
                      disabled={!needsDateSelection}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        setLastResult(null);
                      }}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-mono text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-50"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="cleanup-end-date"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      To Date (Inclusive)
                    </label>
                    <input
                      id="cleanup-end-date"
                      type="date"
                      value={endDate}
                      disabled={!needsDateSelection}
                      onChange={(e) => {
                        setEndDate(e.target.value);
                        setLastResult(null);
                      }}
                      className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-mono text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-50"
                    />
                  </div>
                </div>
              )}

              {overview && (overview.oldestTicketDate || overview.oldestAttachmentDate) && (
                <p className="text-xs font-normal text-slate-500">
                  Earliest records on file:{' '}
                  {overview.oldestAttachmentDate
                    ? `Attachment ${formatLagosDateTime(overview.oldestAttachmentDate)}`
                    : 'No attachments'}
                  {' · '}
                  {overview.oldestTicketDate
                    ? `Log ${formatLagosDateTime(overview.oldestTicketDate)}`
                    : 'No logs'}
                </p>
              )}
            </div>

            {/* Step 2: What to Clean Up */}
            <div className="p-5 space-y-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                2. Choose What to Clean Up
              </h2>

              <div className="space-y-2.5">
                {/* Attachments — Primary highlighted target */}
                <label
                  className={cn(
                    'flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors',
                    includeAttachments
                      ? 'border-sky-300 bg-sky-50/60'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  )}
                >
                  <input
                    type="checkbox"
                    checked={includeAttachments}
                    onChange={(e) => {
                      setIncludeAttachments(e.target.checked);
                      setLastResult(null);
                    }}
                    className="mt-0.5 rounded border-slate-300 text-slate-900"
                  />
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        Ticket Attachments (Images, PDFs, Documents)
                      </span>
                      <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 text-xs font-semibold">
                        Saves Most Space
                      </span>
                    </div>
                    <p className="text-xs font-normal text-slate-600 leading-relaxed">
                      Removes uploaded files from local disk and cloud storage along with attachment
                      records, while preserving the ticket log text and resolution history.
                    </p>
                  </div>
                </label>

                {/* Ticket Logs */}
                <label
                  className={cn(
                    'flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors',
                    includeTickets
                      ? 'border-rose-300 bg-rose-50/50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  )}
                >
                  <input
                    type="checkbox"
                    checked={includeTickets}
                    onChange={(e) => {
                      setIncludeTickets(e.target.checked);
                      setLastResult(null);
                    }}
                    className="mt-0.5 rounded border-slate-300 text-slate-900"
                  />
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <span className="text-xs font-semibold text-slate-900">
                      Old Ticket Logs (Full Tickets + Comments + Assignments + Attached Files)
                    </span>
                    <p className="text-xs font-normal text-slate-600 leading-relaxed">
                      Permanently removes matching ticket logs and cascades deletion of their
                      comments, assignments, linked audit entries, and attachments.
                    </p>
                  </div>
                </label>

                {/* Activity & Audit Logs */}
                <label
                  className={cn(
                    'flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors',
                    includeActivityLogs
                      ? 'border-slate-400 bg-slate-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  )}
                >
                  <input
                    type="checkbox"
                    checked={includeActivityLogs}
                    onChange={(e) => {
                      setIncludeActivityLogs(e.target.checked);
                      setLastResult(null);
                    }}
                    className="mt-0.5 rounded border-slate-300 text-slate-900"
                  />
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <span className="text-xs font-semibold text-slate-900">
                      System Activity &amp; Security Audit Logs
                    </span>
                    <p className="text-xs font-normal text-slate-600 leading-relaxed">
                      Clears chronological activity and login/logout audit rows created within the
                      selected date window.
                    </p>
                  </div>
                </label>

                {/* Notifications */}
                <label
                  className={cn(
                    'flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors',
                    includeNotifications
                      ? 'border-slate-400 bg-slate-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  )}
                >
                  <input
                    type="checkbox"
                    checked={includeNotifications}
                    onChange={(e) => {
                      setIncludeNotifications(e.target.checked);
                      setLastResult(null);
                    }}
                    className="mt-0.5 rounded border-slate-300 text-slate-900"
                  />
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <span className="text-xs font-semibold text-slate-900">
                      Old Staff Notifications
                    </span>
                    <p className="text-xs font-normal text-slate-600 leading-relaxed">
                      Removes historical notification entries created within the selected date
                      window.
                    </p>
                  </div>
                </label>

                {/* Orphaned Upload Files on Disk */}
                <label
                  className={cn(
                    'flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors',
                    includeOrphanFiles
                      ? 'border-amber-300 bg-amber-50/60'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  )}
                >
                  <input
                    type="checkbox"
                    checked={includeOrphanFiles}
                    onChange={(e) => {
                      setIncludeOrphanFiles(e.target.checked);
                      setLastResult(null);
                    }}
                    className="mt-0.5 rounded border-slate-300 text-slate-900"
                  />
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        Unreferenced Orphan Upload Files on Disk
                      </span>
                      {overview && overview.orphanDiskFiles > 0 && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-semibold font-mono">
                          {overview.orphanDiskFiles} file(s) ·{' '}
                          {formatFileSize(overview.orphanDiskBytes)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-normal text-slate-600 leading-relaxed">
                      Deletes dead upload files sitting on disk that are no longer linked to any
                      ticket in the database (cleans all unreferenced files regardless of date).
                    </p>
                  </div>
                </label>
              </div>
            </div>

            {/* Step 3: Ticket Status Safeguard */}
            {showTicketStatusFilter && (
              <div className="p-5 space-y-3">
                <div className="space-y-1">
                  <span className="block text-sm font-semibold text-slate-900">
                    3. Ticket Status Safeguard
                  </span>
                  <p className="text-xs font-normal text-slate-500">
                    Controls which ticket statuses are eligible for attachment or ticket log
                    cleanup.
                  </p>
                </div>

                <div className="max-w-md">
                  <CustomSelect
                    value={ticketStatusScope}
                    onChange={(e) => {
                      setTicketStatusScope(e.target.value as TicketStatusScope);
                      setLastResult(null);
                    }}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs text-slate-900"
                  >
                    <option value="resolved_closed">
                      Resolved &amp; Closed logs only (Recommended)
                    </option>
                    <option value="closed_only">Closed logs only (Strictest)</option>
                    <option value="all">
                      All logs regardless of status (Includes Open / In Progress)
                    </option>
                  </CustomSelect>
                </div>

                {ticketStatusScope === 'all' && (
                  <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-xs font-normal text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Active open and in-progress logs within your selected dates are included.
                      Verify the preview list before confirming cleanup.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Panel: Dry-Run Preview & Action */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">Cleanup Impact Preview</h2>
                {previewing && (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Calculating…
                  </span>
                )}
              </div>

              <div className="p-5 space-y-4">
                {errorMessage && (
                  <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-xs font-normal text-rose-700">
                    {errorMessage}
                  </div>
                )}

                {/* Highlighted Space Reclaim Box */}
                <div className="p-4 rounded-lg bg-slate-900 text-white space-y-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Estimated Space to Free
                  </span>
                  <p className="text-2xl font-semibold font-mono text-emerald-400">
                    {preview ? formatFileSize(preview.estimatedBytesFreed) : '0 B'}
                  </p>
                  <p className="text-xs font-normal text-slate-300">
                    {preview ? preview.dateRangeLabel : 'Adjust filters to preview'}
                  </p>
                </div>

                {/* Breakdown Table */}
                {preview && (
                  <div className="divide-y divide-slate-100 text-xs border border-slate-200 rounded-lg overflow-hidden">
                    <div className="px-3.5 py-2.5 flex items-center justify-between bg-slate-50/70">
                      <span className="font-semibold text-slate-700">Ticket Attachments</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {preview.attachmentsCount} file(s) ·{' '}
                        {formatFileSize(preview.attachmentsBytes)}
                      </span>
                    </div>
                    <div className="px-3.5 py-2.5 flex items-center justify-between">
                      <span className="text-slate-600">Ticket Logs</span>
                      <span className="font-mono text-slate-900">
                        {preview.ticketsCount} ticket(s)
                        {preview.commentsCount > 0 ? ` · ${preview.commentsCount} comments` : ''}
                      </span>
                    </div>
                    <div className="px-3.5 py-2.5 flex items-center justify-between">
                      <span className="text-slate-600">Activity &amp; Audit Logs</span>
                      <span className="font-mono text-slate-900">
                        {preview.activityLogsCount} entry(s)
                      </span>
                    </div>
                    <div className="px-3.5 py-2.5 flex items-center justify-between">
                      <span className="text-slate-600">Notifications</span>
                      <span className="font-mono text-slate-900">
                        {preview.notificationsCount} item(s)
                      </span>
                    </div>
                    <div className="px-3.5 py-2.5 flex items-center justify-between">
                      <span className="text-slate-600">Orphan Disk Files</span>
                      <span className="font-mono text-slate-900">
                        {preview.orphanFilesCount} file(s) ·{' '}
                        {formatFileSize(preview.orphanFilesBytes)}
                      </span>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleOpenConfirm}
                  disabled={!preview || preview.totalRecordsToRemove === 0 || previewing}
                  className="w-full py-2.5 px-4 rounded-md bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {preview && preview.totalRecordsToRemove > 0
                      ? `Clean Up ${preview.totalRecordsToRemove} Matched Item(s)…`
                      : 'No Matching Records for Selected Dates'}
                  </span>
                </button>
              </div>
            </div>

            {/* Matched Sample Inspector */}
            {preview &&
              (preview.sampleAttachments.length > 0 ||
                preview.sampleTickets.length > 0 ||
                preview.sampleOrphans.length > 0) && (
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70">
                    <span className="text-xs font-semibold text-slate-800">
                      Matched Items Preview
                    </span>
                    <div className="flex items-center gap-1">
                      {preview.sampleAttachments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPreviewTab('attachments')}
                          className={cn(
                            'px-2 py-1 rounded text-xs font-semibold',
                            previewTab === 'attachments'
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:bg-slate-200/70'
                          )}
                        >
                          Attachments ({preview.attachmentsCount})
                        </button>
                      )}
                      {preview.sampleTickets.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPreviewTab('tickets')}
                          className={cn(
                            'px-2 py-1 rounded text-xs font-semibold',
                            previewTab === 'tickets'
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:bg-slate-200/70'
                          )}
                        >
                          Logs ({preview.ticketsCount})
                        </button>
                      )}
                      {preview.sampleOrphans.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPreviewTab('orphans')}
                          className={cn(
                            'px-2 py-1 rounded text-xs font-semibold',
                            previewTab === 'orphans'
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:bg-slate-200/70'
                          )}
                        >
                          Orphans ({preview.orphanFilesCount})
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {previewTab === 'attachments' &&
                      preview.sampleAttachments.map((att) => (
                        <div
                          key={att.id}
                          className="px-4 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">{att.fileName}</p>
                            <p className="text-xs font-normal text-slate-500 truncate">
                              {att.ticketReference} · {formatDateTime(att.createdAt)}
                              {att.cascadedFromTicket ? ' · via Ticket Log' : ''}
                            </p>
                          </div>
                          <span className="font-mono font-semibold text-slate-700 shrink-0">
                            {formatFileSize(att.fileSize)}
                          </span>
                        </div>
                      ))}

                    {previewTab === 'tickets' &&
                      preview.sampleTickets.map((tkt) => (
                        <div
                          key={tkt.id}
                          className="px-4 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <ReferenceBadge reference={tkt.reference} />
                              <StatusBadge status={tkt.status as TicketStatus} />
                            </div>
                            <p className="font-semibold text-slate-800 truncate">{tkt.title}</p>
                            <p className="text-xs font-normal text-slate-500">
                              {formatDateTime(tkt.createdAt)}
                              {tkt.attachmentCount > 0
                                ? ` · ${tkt.attachmentCount} file(s) (${formatFileSize(
                                    tkt.attachmentBytes
                                  )})`
                                : ''}
                            </p>
                          </div>
                        </div>
                      ))}

                    {previewTab === 'orphans' &&
                      preview.sampleOrphans.map((orphan) => (
                        <div
                          key={orphan.storageName}
                          className="px-4 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-mono font-semibold text-slate-800 truncate">
                              {orphan.storageName}
                            </p>
                            <p className="text-xs font-normal text-slate-500">
                              Modified {formatDateTime(orphan.modifiedAt)}
                            </p>
                          </div>
                          <span className="font-mono font-semibold text-slate-700 shrink-0">
                            {formatFileSize(orphan.size)}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
          </div>
        </div>
      </div>

      {confirmModal && typeof document !== 'undefined'
        ? createPortal(confirmModal, document.body)
        : null}
    </PortalShell>
  );
}
