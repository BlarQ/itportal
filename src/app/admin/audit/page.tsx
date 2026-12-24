'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Trash2, RotateCw, ShieldAlert, CheckCircle2, AlertTriangle, HardDrive } from 'lucide-react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { ReferenceBadge } from '@/components/shared/badges';
import { formatLagosDateTime } from '@/lib/utils';
import { clearAllAuditLogsAction } from '@/actions/admin';

export default function AdminAuditLogsPage() {
  const { currentUser, activityLogs, refreshWorkspace } = useWorkspace();
  const [search, setSearch] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [clearStatusMessage, setClearStatusMessage] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activityLogs;
    return activityLogs.filter((log) =>
      `${log.actor_name} ${log.action} ${log.description} ${log.ticket_reference || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [activityLogs, search]);

  const isAuthorized = currentUser && ['admin', 'it_lead'].includes(currentUser.role);
  const canClearLogs = currentUser && currentUser.role === 'admin';

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshWorkspace();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleClearLogs = async () => {
    setIsClearing(true);
    setClearStatusMessage(null);
    try {
      const res = await clearAllAuditLogsAction();
      if (res.ok) {
        await refreshWorkspace();
        setShowClearConfirm(false);
        setClearStatusMessage('All audit and activity logs have been successfully cleared.');
        setTimeout(() => setClearStatusMessage(null), 5000);
      } else {
        alert(res.error || 'Failed to clear audit logs.');
      }
    } catch (err) {
      console.error('Error clearing logs:', err);
      alert('An unexpected error occurred while clearing logs.');
    } finally {
      setIsClearing(false);
    }
  };

  if (!isAuthorized) {
    return (
      <PortalShell section="admin" title="Activity & Audit Logs — Restricted">
        <div className="max-w-xl bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <p className="text-xs text-slate-600">
            You do not have permission to view activity & audit logs.
          </p>
          <Link
            href="/it"
            className="inline-flex items-center px-4 py-2 rounded-md bg-slate-900 text-white text-xs font-semibold"
          >
            Return to IT Queue
          </Link>
        </div>
      </PortalShell>
    );
  }

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'user_login':
        return (
          <span className="inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded font-semibold bg-emerald-50 border border-emerald-200 text-emerald-700">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            User Login
          </span>
        );
      case 'user_logout':
        return (
          <span className="inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded font-semibold bg-slate-100 border border-slate-200 text-slate-600">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
            User Logout
          </span>
        );
      case 'ticket_created':
        return (
          <span className="inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded font-semibold bg-blue-50 border border-blue-200 text-blue-700">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
            Ticket Created
          </span>
        );
      case 'ticket_assigned':
        return (
          <span className="inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded font-semibold bg-purple-50 border border-purple-200 text-purple-700">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
            Assigned
          </span>
        );
      case 'status_changed':
        return (
          <span className="inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded font-semibold bg-amber-50 border border-amber-200 text-amber-700">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            Status Changed
          </span>
        );
      case 'comment_added':
      case 'internal_note_added':
        return (
          <span className="inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded font-semibold bg-teal-50 border border-teal-200 text-teal-700">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
            Note Added
          </span>
        );
      case 'storage_cleanup':
        return (
          <span className="inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded font-semibold bg-rose-50 border border-rose-200 text-rose-700">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
            Storage Cleanup
          </span>
        );
      case 'requester_feedback':
        return (
          <span className="inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded font-semibold bg-emerald-50 border border-emerald-200 text-emerald-700">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            Requester Feedback
          </span>
        );
      case 'ticket_reopened':
        return (
          <span className="inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded font-semibold bg-amber-50 border border-amber-200 text-amber-700">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            Log Reopened
          </span>
        );
      default:
        return (
          <code className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
            {action}
          </code>
        );
    }
  };

  return (
    <PortalShell
      section="admin"
      title="System Activity & Security Audit Logs"
      subtitle="Chronological audit trail of ticket submissions, user logins/logouts, assignments, and administrative modifications."
    >
      {clearStatusMessage && (
        <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{clearStatusMessage}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-4">
          <div className="relative flex-1 min-w-[260px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter audit events by actor, ticket reference, or action..."
              className="w-full h-9 pl-8 pr-3 rounded-md border border-slate-300 bg-white text-xs focus:ring-1 focus:ring-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-mono px-2 py-1 bg-slate-100 rounded border border-slate-200">
              {filtered.length} event(s)
            </span>

            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs disabled:opacity-50 cursor-pointer"
              title="Refresh logs from database"
            >
              <RotateCw className={`w-3.5 h-3.5 text-slate-500 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            {canClearLogs && (
              <>
                <Link
                  href="/admin/cleanup"
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition-colors"
                  title="Clean up old logs and attachments by date"
                >
                  <HardDrive className="w-3.5 h-3.5 text-slate-500" />
                  Date Cleanup
                </Link>
                <button
                  onClick={() => setShowClearConfirm(true)}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  title="Wipe and clear all audit logs"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                  Clear Logs
                </button>
              </>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <ShieldAlert className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-700">No Activity Logs Found</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
              {search
                ? 'No activity events match your current search query.'
                : 'All logs are currently cleared. User logins, logouts, ticket creations, and administrative updates will record here automatically.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5">Timestamp (WAT)</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Event Type</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-5">Audit Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {formatLagosDateTime(log.created_at)}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span>{log.actor_name}</span>
                        {log.actor_role && (
                          <span className="text-xs font-mono font-normal px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                            {log.actor_role}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {getActionBadge(log.action)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {log.ticket_reference ? (
                        <ReferenceBadge reference={log.ticket_reference} />
                      ) : (
                        <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200">
                          SYSTEM
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-slate-700 leading-relaxed">
                      {log.description}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirmation Dialog for Clearing Logs */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-100 flex items-center justify-center text-rose-600 mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-sm font-semibold text-slate-900">Clear All Audit Logs?</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                This will permanently remove all chronological security and audit activity logs from both the live database and local storage.
              </p>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-xs leading-tight">
              <strong>Notice:</strong> Future user logins, logouts, ticket submissions, and administrative changes will continue to log automatically as new entries.
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                disabled={isClearing}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearLogs}
                disabled={isClearing}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {isClearing && <RotateCw className="w-3.5 h-3.5 animate-spin" />}
                {isClearing ? 'Clearing...' : 'Yes, Clear All Logs'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
