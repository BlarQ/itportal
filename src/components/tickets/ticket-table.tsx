'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpDown,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  Loader2,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import {
  ComplaintTag,
  PriorityBadge,
  ReferenceBadge,
  StatusBadge,
} from '@/components/shared/badges';
import { bulkCloseTicketsAction } from '@/actions/tickets';
import {
  formatMonthKeyLabel,
  getCloseEligibility,
  getTicketDateKey,
  getTicketMonthKey,
} from '@/lib/ticket-lifecycle';
import { cn, formatDateTime, formatRelativeTime, getInitials } from '@/lib/utils';
import type { Ticket, TicketCategory } from '@/types';
import { CustomSelect } from '@/components/shared/custom-select';

type SortMode =
  | 'date_desc'
  | 'date_asc'
  | 'month_desc'
  | 'month_asc'
  | 'ready_close';

type PeriodFilterMode = 'all' | 'date' | 'month';

export function TicketTable({
  tickets,
  categories,
  detailHrefPrefix,
  showRequester = true,
  showAssignee = true,
  emptyTitle = 'No tickets match your current view',
  emptyDescription = 'Adjust your search query or filters to see matching records.',
  onQuickAccept,
  enableBulkClose = false,
  onBulkClosed,
}: {
  tickets: Ticket[];
  categories?: TicketCategory[];
  detailHrefPrefix: '/portal/tickets' | '/it/tickets';
  showRequester?: boolean;
  showAssignee?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onQuickAccept?: (ticketId: string) => Promise<void>;
  enableBulkClose?: boolean;
  onBulkClosed?: () => Promise<unknown>;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [organizationFilter, setOrganizationFilter] = useState<string>('all');

  // Date / Month filtering and sorting
  const [periodMode, setPeriodMode] = useState<PeriodFilterMode>('all');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortMode>('date_desc');

  // Row quick actions & multi-select bulk close
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkNote, setBulkNote] = useState('');
  const [bulkClosing, setBulkClosing] = useState(false);
  const [bulkFeedback, setBulkFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Tick every 30s so 30-minute feedback countdown badges update live
  useEffect(() => {
    if (!enableBulkClose) return;
    const interval = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, [enableBulkClose]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const t of tickets) {
      const mk = getTicketMonthKey(t.created_at);
      if (mk !== 'unknown') set.add(mk);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [tickets]);

  const availableOrganizations = useMemo(() => {
    const set = new Set<string>();
    for (const t of tickets) {
      if (t.organization_name) set.add(t.organization_name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [tickets]);

  const eligibilityMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getCloseEligibility>>();
    for (const t of tickets) {
      map.set(t.id, getCloseEligibility(t, nowMs));
    }
    return map;
  }, [tickets, nowMs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (categoryFilter !== 'all' && t.category_id !== categoryFilter) return false;
      if (organizationFilter !== 'all' && (t.organization_name || '') !== organizationFilter) {
        return false;
      }

      if (periodMode === 'date' && selectedDate) {
        if (getTicketDateKey(t.created_at) !== selectedDate) return false;
      } else if (periodMode === 'month' && selectedMonth !== 'all') {
        if (getTicketMonthKey(t.created_at) !== selectedMonth) return false;
      }

      if (!q) return true;
      const haystack = `${t.reference} ${t.title} ${t.requester_name} ${t.requester_staff_id} ${t.organization_name || ''} ${t.department_name} ${t.category_name} ${t.assigned_personnel_name || ''} ${t.target_personnel_name || ''}`.toLowerCase();
      return haystack.includes(q);
    });

    const sorted = [...list].sort((a, b) => {
      const tsA = Date.parse(a.created_at) || 0;
      const tsB = Date.parse(b.created_at) || 0;

      if (sortBy === 'date_asc') return tsA - tsB;
      if (sortBy === 'date_desc') return tsB - tsA;

      if (sortBy === 'month_desc') {
        const mCmp = getTicketMonthKey(b.created_at).localeCompare(
          getTicketMonthKey(a.created_at)
        );
        return mCmp !== 0 ? mCmp : tsB - tsA;
      }

      if (sortBy === 'month_asc') {
        const mCmp = getTicketMonthKey(a.created_at).localeCompare(
          getTicketMonthKey(b.created_at)
        );
        return mCmp !== 0 ? mCmp : tsA - tsB;
      }

      // ready_close: close-eligible resolved logs first, then resolved waiting, then rest by newest
      const elA = eligibilityMap.get(a.id);
      const elB = eligibilityMap.get(b.id);
      const rank = (t: Ticket, el?: ReturnType<typeof getCloseEligibility>) => {
        if (el?.canClose) return 0;
        if (t.status === 'resolved') return 1;
        if (t.status === 'closed') return 3;
        return 2;
      };
      const rCmp = rank(a, elA) - rank(b, elB);
      return rCmp !== 0 ? rCmp : tsB - tsA;
    });

    return sorted;
  }, [
    tickets,
    search,
    statusFilter,
    priorityFilter,
    categoryFilter,
    organizationFilter,
    periodMode,
    selectedDate,
    selectedMonth,
    sortBy,
    eligibilityMap,
  ]);

  const isGroupedByMonth = sortBy === 'month_desc' || sortBy === 'month_asc';

  const groupedByMonth = useMemo(() => {
    if (!isGroupedByMonth) return null;
    const groups: { monthKey: string; label: string; items: Ticket[] }[] = [];
    const byKey = new Map<string, { monthKey: string; label: string; items: Ticket[] }>();

    for (const t of filtered) {
      const mk = getTicketMonthKey(t.created_at);
      let group = byKey.get(mk);
      if (!group) {
        group = { monthKey: mk, label: formatMonthKeyLabel(mk), items: [] };
        byKey.set(mk, group);
        groups.push(group);
      }
      group.items.push(t);
    }
    return groups;
  }, [filtered, isGroupedByMonth]);

  const eligibleInFiltered = useMemo(
    () => filtered.filter((t) => eligibilityMap.get(t.id)?.canClose),
    [filtered, eligibilityMap]
  );

  // Only count IDs that are still eligible in current dataset
  const validSelectedIds = useMemo(() => {
    const eligibleSet = new Set(
      tickets.filter((t) => eligibilityMap.get(t.id)?.canClose).map((t) => t.id)
    );
    return Array.from(selectedIds).filter((id) => eligibleSet.has(id));
  }, [selectedIds, tickets, eligibilityMap]);

  const selectedInFilteredCount = useMemo(() => {
    const sel = new Set(validSelectedIds);
    return eligibleInFiltered.filter((t) => sel.has(t.id)).length;
  }, [eligibleInFiltered, validSelectedIds]);

  const allEligibleInViewSelected =
    eligibleInFiltered.length > 0 &&
    selectedInFilteredCount === eligibleInFiltered.length;

  function toggleSelectOne(ticketId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(ticketId)) next.delete(ticketId);
      else next.add(ticketId);
      return next;
    });
  }

  function toggleSelectAllEligibleInView() {
    if (eligibleInFiltered.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allEligibleInViewSelected) {
        for (const t of eligibleInFiltered) next.delete(t.id);
      } else {
        for (const t of eligibleInFiltered) next.add(t.id);
      }
      return next;
    });
  }

  function toggleSelectMonthEligible(items: Ticket[]) {
    const monthEligible = items.filter((t) => eligibilityMap.get(t.id)?.canClose);
    if (monthEligible.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allSelected = monthEligible.every((t) => next.has(t.id));
      if (allSelected) {
        for (const t of monthEligible) next.delete(t.id);
      } else {
        for (const t of monthEligible) next.add(t.id);
      }
      return next;
    });
  }

  async function handleConfirmBulkClose() {
    if (validSelectedIds.length === 0) return;
    setBulkClosing(true);
    setBulkFeedback(null);
    try {
      const res = await bulkCloseTicketsAction({
        ticketIds: validSelectedIds,
        note: bulkNote,
      });
      if (!res.ok) {
        setBulkFeedback({
          type: 'error',
          message: res.error || 'Could not close the selected logs.',
        });
        setShowBulkModal(false);
        return;
      }

      setSelectedIds(new Set());
      setBulkNote('');
      setShowBulkModal(false);
      if (onBulkClosed) {
        await onBulkClosed();
      }
      setBulkFeedback({
        type: 'success',
        message:
          res.skipped.length > 0
            ? `Marked ${res.closedCount} log(s) as Closed (${res.skipped.length} skipped because they were not yet eligible).`
            : `Successfully marked ${res.closedCount} log(s) as Closed.`,
      });
    } catch {
      setBulkFeedback({
        type: 'error',
        message: 'An unexpected error occurred while closing the selected logs.',
      });
      setShowBulkModal(false);
    } finally {
      setBulkClosing(false);
    }
  }

  const hasActiveFilters =
    Boolean(search) ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    categoryFilter !== 'all' ||
    organizationFilter !== 'all' ||
    periodMode !== 'all';

  const totalColumns =
    6 + (showRequester ? 1 : 0) + (showAssignee ? 1 : 0) + (enableBulkClose ? 1 : 0);

  const selectedTicketsForModal = useMemo(() => {
    const sel = new Set(validSelectedIds);
    return tickets.filter((t) => sel.has(t.id));
  }, [tickets, validSelectedIds]);

  function renderTicketRow(t: Ticket) {
    const eligibility = eligibilityMap.get(t.id);
    const canClose = Boolean(eligibility?.canClose);
    const isSelected = validSelectedIds.includes(t.id);

    return (
      <tr
        key={t.id}
        className={cn(
          'hover:bg-slate-50/80 transition-colors group',
          isSelected && 'bg-sky-50/60 hover:bg-sky-50'
        )}
      >
        {enableBulkClose && (
          <td className="py-3.5 pl-4 pr-2 w-10 align-middle">
            <input
              type="checkbox"
              checked={isSelected}
              disabled={!canClose}
              onChange={() => toggleSelectOne(t.id)}
              title={
                canClose
                  ? `Select ${t.reference} to mark as Closed (${eligibility?.label})`
                  : eligibility?.label || 'Not eligible to close yet'
              }
              aria-label={`Select log ${t.reference}`}
              className="rounded border-slate-300 text-slate-900 focus:ring-slate-900 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            />
          </td>
        )}

        <td className="py-3.5 px-4 max-w-md">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <ReferenceBadge reference={t.reference} />
            {t.is_personnel_complaint && <ComplaintTag />}
          </div>
          <Link
            href={`${detailHrefPrefix}/${t.id}`}
            className="font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors line-clamp-1 block"
          >
            {t.title}
          </Link>
        </td>

        {showRequester && (
          <td className="py-3.5 px-4 whitespace-nowrap">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-xs flex items-center justify-center shrink-0">
                {getInitials(t.requester_name)}
              </div>
              <div>
                <div className="font-normal text-slate-900">{t.requester_name}</div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {t.organization_name && (
                    <span className="text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 px-1.5 py-0.2 rounded">
                      {t.organization_name}
                    </span>
                  )}
                  {t.requester_staff_id && (
                    <span className="text-xs text-slate-400 font-mono">
                      {t.requester_staff_id}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </td>
        )}

        <td className="py-3.5 px-4 whitespace-nowrap text-slate-700 font-normal">
          {t.category_name}
        </td>

        <td className="py-3.5 px-4 whitespace-nowrap">
          <PriorityBadge priority={t.priority} size="xs" />
        </td>

        <td className="py-3.5 px-4 whitespace-nowrap">
          <div className="flex flex-col items-start gap-1">
            <StatusBadge status={t.status} size="xs" />
            {t.status === 'resolved' && eligibility && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 text-xs font-normal whitespace-nowrap',
                  eligibility.reason === 'feedback_received'
                    ? 'text-emerald-700'
                    : eligibility.reason === 'window_elapsed'
                      ? 'text-sky-700'
                      : 'text-amber-700'
                )}
                title={eligibility.label}
              >
                {eligibility.canClose ? (
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                ) : (
                  <Clock className="w-3 h-3 shrink-0" />
                )}
                <span>
                  {eligibility.reason === 'feedback_received'
                    ? 'Feedback received'
                    : eligibility.reason === 'window_elapsed'
                      ? 'Ready to close'
                      : `${eligibility.remainingMinutes}m feedback wait`}
                </span>
              </span>
            )}
          </div>
        </td>

        {showAssignee && (
          <td className="py-3.5 px-4 whitespace-nowrap">
            {t.assigned_personnel_name ? (
              <div>
                <div className="font-normal text-slate-900">
                  {t.assigned_personnel_name}
                </div>
                <div className="text-xs text-slate-400 font-mono">
                  {t.assigned_personnel_staff_id}
                </div>
              </div>
            ) : t.target_personnel_name ? (
              <div>
                <div className="font-normal text-amber-800">
                  Referred: {t.target_personnel_name}
                </div>
                <div className="text-xs text-amber-600 font-mono">
                  Awaiting assignment
                </div>
              </div>
            ) : (
              <span className="text-slate-400">Unassigned</span>
            )}
          </td>
        )}

        <td className="py-3.5 px-4 whitespace-nowrap">
          <div className="text-slate-700 font-normal text-xs">
            {formatDateTime(t.created_at)}
          </div>
          <div className="text-slate-400 font-mono text-xs">
            Updated {formatRelativeTime(t.updated_at)}
          </div>
        </td>

        <td className="py-3.5 px-4 whitespace-nowrap text-right">
          <div className="inline-flex items-center gap-2">
            {onQuickAccept && !t.assigned_personnel_id && (
              <button
                type="button"
                disabled={acceptingId === t.id}
                onClick={async () => {
                  setAcceptingId(t.id);
                  await onQuickAccept(t.id);
                  setAcceptingId(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs transition-colors"
              >
                <UserCheck className="w-3 h-3" />
                <span>{acceptingId === t.id ? 'Taking…' : 'Take'}</span>
              </button>
            )}

            <Link
              href={`${detailHrefPrefix}/${t.id}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-normal text-xs"
            >
              <span>Open</span>
              <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>
        </td>
      </tr>
    );
  }

  const bulkCloseModal =
    showBulkModal && selectedTicketsForModal.length > 0 ? (
      <div
        className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Confirm closing selected logs"
        onClick={() => {
          if (!bulkClosing) setShowBulkModal(false);
        }}
      >
        <div
          className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900">
              Mark {selectedTicketsForModal.length} Log(s) as Closed?
            </h3>
            <p className="text-xs font-normal text-slate-600 leading-relaxed">
              Each selected log is already Resolved and has either received requester feedback or
              passed the 30-minute feedback window.
            </p>
          </div>

          <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 divide-y divide-slate-200/70 text-xs">
            {selectedTicketsForModal.map((t) => (
              <div
                key={t.id}
                className="px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="font-mono font-semibold text-slate-900 shrink-0">
                  {t.reference}
                </span>
                <span className="text-slate-600 truncate">{t.title}</span>
              </div>
            ))}
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Optional Closing Note
            </label>
            <input
              type="text"
              value={bulkNote}
              onChange={(e) => setBulkNote(e.target.value)}
              placeholder="e.g. Closed after 30-minute feedback window elapsed."
              className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-900 focus:border-slate-900 outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={bulkClosing}
              onClick={() => setShowBulkModal(false)}
              className="px-3.5 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={bulkClosing}
              onClick={() => void handleConfirmBulkClose()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
            >
              {bulkClosing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Closing…</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Confirm Mark Closed</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    ) : null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Feedback Banner */}
      {bulkFeedback && (
        <div
          className={cn(
            'px-4 py-2.5 border-b text-xs flex items-center justify-between gap-2',
            bulkFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          )}
        >
          <div className="flex items-center gap-2">
            {bulkFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span className="font-semibold">{bulkFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBulkFeedback(null)}
            className="text-xs underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="p-4 border-b border-slate-200 space-y-3 bg-slate-50/40">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Log ID (IT-2026...), title, staff, or department..."
              className="w-full h-9 pl-8 pr-8 rounded-md border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 mr-1">
              <Filter className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Filter:</span>
            </div>

            <CustomSelect
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-700"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="pending_requester">Pending Requester</option>
              <option value="pending_third_party">Pending Third Party</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </CustomSelect>

            <CustomSelect
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-700"
            >
              <option value="all">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </CustomSelect>

            {categories && categories.length > 0 && (
              <CustomSelect
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-700"
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </CustomSelect>
            )}

            {availableOrganizations.length > 0 && (
              <CustomSelect
                value={organizationFilter}
                onChange={(e) => setOrganizationFilter(e.target.value)}
                className="h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-700"
              >
                <option value="all">All Clients / Orgs</option>
                {availableOrganizations.map((orgName) => (
                  <option key={orgName} value={orgName}>
                    {orgName}
                  </option>
                ))}
              </CustomSelect>
            )}
          </div>
        </div>

        {/* Row 2: Date / Month Filter & Sort Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Calendar className="w-3.5 h-3.5" />
              <span>Period:</span>
            </div>

            <CustomSelect
              value={periodMode}
              onChange={(e) => {
                const next = e.target.value as PeriodFilterMode;
                setPeriodMode(next);
                if (next === 'month' && selectedMonth === 'all' && availableMonths.length > 0) {
                  setSelectedMonth(availableMonths[0]);
                }
              }}
              className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-700"
            >
              <option value="all">All Dates</option>
              <option value="date">Specific Date</option>
              <option value="month">Specific Month</option>
            </CustomSelect>

            {periodMode === 'date' && (
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-mono text-slate-800 focus:border-slate-900 outline-none"
              />
            )}

            {periodMode === 'month' && (
              <CustomSelect
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-800"
              >
                <option value="all">All Months</option>
                {availableMonths.map((mk) => (
                  <option key={mk} value={mk}>
                    {formatMonthKeyLabel(mk)}
                  </option>
                ))}
              </CustomSelect>
            )}

            <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 ml-1">
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>Sort:</span>
            </div>

            <CustomSelect
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-800"
            >
              <option value="date_desc">Date (Newest First)</option>
              <option value="date_asc">Date (Oldest First)</option>
              <option value="month_desc">Group by Month (Newest)</option>
              <option value="month_asc">Group by Month (Oldest)</option>
              {enableBulkClose && (
                <option value="ready_close">Ready to Close First</option>
              )}
            </CustomSelect>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                  setPriorityFilter('all');
                  setCategoryFilter('all');
                  setOrganizationFilter('all');
                  setPeriodMode('all');
                  setSelectedDate('');
                  setSelectedMonth('all');
                }}
                className="h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-normal text-slate-600"
              >
                Reset
              </button>
            )}
          </div>

          {/* Bulk Close Controls */}
          {enableBulkClose && (
            <div className="flex flex-wrap items-center gap-2">
              {eligibleInFiltered.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAllEligibleInView}
                  className="h-8 px-2.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                >
                  {allEligibleInViewSelected
                    ? `Deselect Eligible (${eligibleInFiltered.length})`
                    : `Select All Eligible (${eligibleInFiltered.length})`}
                </button>
              )}

              {validSelectedIds.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-normal text-slate-600 cursor-pointer"
                  >
                    Clear ({validSelectedIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBulkModal(true)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Mark Selected as Closed ({validSelectedIds.length})</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
              {enableBulkClose && (
                <th className="py-3 pl-4 pr-2 w-10">
                  <input
                    type="checkbox"
                    checked={allEligibleInViewSelected}
                    disabled={eligibleInFiltered.length === 0}
                    onChange={toggleSelectAllEligibleInView}
                    title={
                      eligibleInFiltered.length > 0
                        ? `Select all ${eligibleInFiltered.length} close-eligible resolved log(s)`
                        : 'No resolved logs eligible to close in current view'
                    }
                    aria-label="Select all close-eligible logs"
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900 disabled:opacity-35 cursor-pointer"
                  />
                </th>
              )}
              <th className="py-3 px-4">Reference &amp; Issue</th>
              {showRequester && <th className="py-3 px-4">Requester</th>}
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Priority</th>
              <th className="py-3 px-4">Status</th>
              {showAssignee && <th className="py-3 px-4">Assigned / Referred IT</th>}
              <th className="py-3 px-4">Date Logged</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {groupedByMonth
              ? groupedByMonth.map((group) => {
                  const monthEligible = group.items.filter(
                    (t) => eligibilityMap.get(t.id)?.canClose
                  );
                  const allMonthSelected =
                    monthEligible.length > 0 &&
                    monthEligible.every((t) => validSelectedIds.includes(t.id));

                  return (
                    <React.Fragment key={group.monthKey}>
                      <tr className="bg-slate-100/80 border-y border-slate-200">
                        <td colSpan={totalColumns} className="py-2 px-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-3.5 h-3.5 text-slate-500" />
                              <span className="text-xs font-semibold text-slate-900">
                                {group.label}
                              </span>
                              <span className="text-xs font-mono text-slate-500">
                                ({group.items.length} log{group.items.length === 1 ? '' : 's'})
                              </span>
                            </div>
                            {enableBulkClose && monthEligible.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleSelectMonthEligible(group.items)}
                                className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                              >
                                {allMonthSelected
                                  ? `Deselect ${group.label} (${monthEligible.length})`
                                  : `Select ${group.label} Eligible (${monthEligible.length})`}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {group.items.map((t) => renderTicketRow(t))}
                    </React.Fragment>
                  );
                })
              : filtered.map((t) => renderTicketRow(t))}
          </tbody>
        </table>

        {filtered.length === 0 && (
          <div className="py-12 px-4 text-center">
            <p className="text-sm font-semibold text-slate-800">{emptyTitle}</p>
            <p className="text-xs text-slate-500 mt-1">{emptyDescription}</p>
          </div>
        )}
      </div>

      {/* Table Footer */}
      <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/40 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          Showing <strong className="text-slate-800">{filtered.length}</strong> of{' '}
          <strong className="text-slate-800">{tickets.length}</strong> ticket records
          {enableBulkClose && eligibleInFiltered.length > 0 && (
            <>
              {' '}
              ·{' '}
              <strong className="text-emerald-700">{eligibleInFiltered.length}</strong> ready to
              close
            </>
          )}
        </span>
        <span className="font-mono">Timezone: Africa/Lagos (WAT)</span>
      </div>

      {bulkCloseModal && typeof document !== 'undefined'
        ? createPortal(bulkCloseModal, document.body)
        : null}
    </div>
  );
}
