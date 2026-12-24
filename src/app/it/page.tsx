'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  FolderOpen,
  Hourglass,
  RefreshCw,
  CheckCircle2,
  Clock,
  Plus,
  Search,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  X,
  AlertCircle,
  UserCheck,
  Users,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import {
  assignTicketAction,
  bulkCloseTicketsAction,
  manualCreateTicketAction,
  updateTicketStatusAction,
} from '@/actions/tickets';
import {
  formatMonthKeyLabel,
  getCloseEligibility,
  getTicketDateKey,
  getTicketMonthKey,
} from '@/lib/ticket-lifecycle';
import { formatRelativeTime } from '@/lib/utils';
import type { TicketPriority } from '@/types';
import { CustomSelect } from '@/components/shared/custom-select';

export default function OperationalITDashboardPage() {
  const {
    currentUser,
    currentPersonnel,
    itPersonnel,
    tickets,
    categories,
    organizations,
    departments,
    activityLogs,
    refreshWorkspace,
  } = useWorkspace();

  const isAuthorised =
    currentUser && ['it_support', 'it_lead', 'admin'].includes(currentUser.role);

  // Filter & Search States
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [periodMode, setPeriodMode] = useState<'all' | 'date' | 'month'>('all');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [sortBy, setSortBy] = useState<
    'date_desc' | 'date_asc' | 'month_desc' | 'month_asc' | 'ready_close'
  >('date_desc');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 5;

  // Multi-select bulk close & live 30-min feedback countdown
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkClosing, setBulkClosing] = useState(false);
  const [tableNotice, setTableNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  // Action Menu State
  const [openActionId, setOpenActionId] = useState<string | null>(null);

  // Manual Log Modal State
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [modalFullName, setModalFullName] = useState('');
  const [modalEmail, setModalEmail] = useState('');
  const [modalStaffId, setModalStaffId] = useState('');
  const [modalOrgId, setModalOrgId] = useState('');
  const [modalDeptId, setModalDeptId] = useState('');
  const [modalCatId, setModalCatId] = useState('');
  const [modalTitle, setModalTitle] = useState('');
  const [modalDesc, setModalDesc] = useState('');
  const [modalPriority, setModalPriority] = useState<TicketPriority>('medium');
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalSuccessRef, setModalSuccessRef] = useState<string | null>(null);

  // Operational Counts
  const totalLogs = tickets.length;
  const openLogs = tickets.filter((t) => t.status === 'open').length;
  const inProgressLogs = tickets.filter(
    (t) => t.status === 'in_progress' || t.status === 'assigned'
  ).length;
  const resolvedLogs = tickets.filter(
    (t) => t.status === 'resolved' || t.status === 'closed'
  ).length;

  const myPersonnelRecord = useMemo(() => {
    return (
      currentPersonnel ||
      itPersonnel.find((p) => p.email === currentUser?.email) ||
      itPersonnel[0]
    );
  }, [currentPersonnel, itPersonnel, currentUser]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const t of tickets) {
      const mk = getTicketMonthKey(t.created_at);
      if (mk !== 'unknown') set.add(mk);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [tickets]);

  const eligibilityMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getCloseEligibility>>();
    for (const t of tickets) {
      map.set(t.id, getCloseEligibility(t, nowMs));
    }
    return map;
  }, [tickets, nowMs]);

  // Filtered & Sorted Tickets
  const filteredTickets = useMemo(() => {
    const list = tickets.filter((t) => {
      if (statusFilter !== 'all') {
        if (statusFilter === 'in_progress') {
          if (t.status !== 'in_progress' && t.status !== 'assigned') return false;
        } else if (t.status !== statusFilter) {
          return false;
        }
      }
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) {
        return false;
      }
      if (assigneeFilter !== 'all') {
        if (assigneeFilter === 'mine') {
          if (
            !myPersonnelRecord ||
            (t.assigned_personnel_id !== myPersonnelRecord.id &&
              t.target_personnel_id !== myPersonnelRecord.id)
          ) {
            return false;
          }
        } else if (assigneeFilter === 'unassigned') {
          if (t.assigned_personnel_id) return false;
        } else if (t.assigned_personnel_id !== assigneeFilter) {
          return false;
        }
      }
      if (periodMode === 'date' && selectedDate) {
        if (getTicketDateKey(t.created_at) !== selectedDate) return false;
      } else if (periodMode === 'month' && selectedMonth !== 'all') {
        if (getTicketMonthKey(t.created_at) !== selectedMonth) return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const haystack = `${t.reference} ${t.title} ${t.requester_name} ${t.requester_staff_id} ${t.organization_name || ''} ${t.category_name} ${t.department_name} ${t.assigned_personnel_name || ''}`.toLowerCase();
      return haystack.includes(q);
    });

    return [...list].sort((a, b) => {
      const tsA = Date.parse(a.created_at) || 0;
      const tsB = Date.parse(b.created_at) || 0;
      if (sortBy === 'date_asc') return tsA - tsB;
      if (sortBy === 'date_desc') return tsB - tsA;
      if (sortBy === 'month_desc') {
        const mCmp = getTicketMonthKey(b.created_at).localeCompare(getTicketMonthKey(a.created_at));
        return mCmp !== 0 ? mCmp : tsB - tsA;
      }
      if (sortBy === 'month_asc') {
        const mCmp = getTicketMonthKey(a.created_at).localeCompare(getTicketMonthKey(b.created_at));
        return mCmp !== 0 ? mCmp : tsA - tsB;
      }
      const rank = (t: (typeof tickets)[number]) => {
        if (eligibilityMap.get(t.id)?.canClose) return 0;
        if (t.status === 'resolved') return 1;
        if (t.status === 'closed') return 3;
        return 2;
      };
      const rCmp = rank(a) - rank(b);
      return rCmp !== 0 ? rCmp : tsB - tsA;
    });
  }, [
    tickets,
    searchQuery,
    statusFilter,
    priorityFilter,
    assigneeFilter,
    periodMode,
    selectedDate,
    selectedMonth,
    sortBy,
    myPersonnelRecord,
    eligibilityMap,
  ]);

  const eligibleInFiltered = useMemo(
    () => filteredTickets.filter((t) => eligibilityMap.get(t.id)?.canClose),
    [filteredTickets, eligibilityMap]
  );

  const validSelectedIds = useMemo(() => {
    const eligibleSet = new Set(
      tickets.filter((t) => eligibilityMap.get(t.id)?.canClose).map((t) => t.id)
    );
    return Array.from(selectedIds).filter((id) => eligibleSet.has(id));
  }, [selectedIds, tickets, eligibilityMap]);

  const allEligibleSelected =
    eligibleInFiltered.length > 0 &&
    eligibleInFiltered.every((t) => validSelectedIds.includes(t.id));

  function toggleSelectRow(ticketId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(ticketId)) next.delete(ticketId);
      else next.add(ticketId);
      return next;
    });
  }

  function toggleSelectAllEligible() {
    if (eligibleInFiltered.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allEligibleSelected) {
        for (const t of eligibleInFiltered) next.delete(t.id);
      } else {
        for (const t of eligibleInFiltered) next.add(t.id);
      }
      return next;
    });
  }

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredTickets.length / pageSize));
  const paginatedTickets = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTickets.slice(start, start + pageSize);
  }, [filteredTickets, currentPage, pageSize]);

  // Time of Day Greeting
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  }, []);

  const firstName = currentUser?.full_name?.split(' ')[0] || 'IT Personnel';

  // Quick Self-Assign
  async function handleTakeTicket(ticketId: string) {
    if (!currentPersonnel) return;
    setOpenActionId(null);
    await assignTicketAction({
      ticketId,
      personnelId: currentPersonnel.id,
      notes: 'Self-assigned from Recent Logs table.',
      acceptAndStart: true,
    });
    await refreshWorkspace();
  }

  // Quick Mark as Resolved
  async function handleResolveTicket(ticketId: string) {
    setOpenActionId(null);
    setTableNotice(null);
    const res = await updateTicketStatusAction({
      ticketId,
      status: 'resolved',
      note: 'Marked as resolved. Requester can now confirm or submit feedback.',
    });
    if (!res.ok) {
      setTableNotice({ type: 'error', message: res.error || 'Could not resolve log.' });
      return;
    }
    await refreshWorkspace();
    setTableNotice({
      type: 'success',
      message: 'Log marked as Resolved. Requester has 30 minutes to share feedback before closing.',
    });
  }

  // Quick Mark as Closed (enforces 30-minute feedback window)
  async function handleCloseTicket(ticketId: string) {
    setOpenActionId(null);
    setTableNotice(null);
    const res = await updateTicketStatusAction({
      ticketId,
      status: 'closed',
      note: 'Marked as closed from Recent Logs table.',
    });
    if (!res.ok) {
      setTableNotice({ type: 'error', message: res.error || 'Could not mark log as closed.' });
      return;
    }
    await refreshWorkspace();
    setTableNotice({ type: 'success', message: 'Log marked as Closed.' });
  }

  // Bulk Mark Selected Resolved Logs as Closed
  async function handleBulkCloseSelected() {
    if (validSelectedIds.length === 0) return;
    setBulkClosing(true);
    setTableNotice(null);
    try {
      const res = await bulkCloseTicketsAction({
        ticketIds: validSelectedIds,
      });
      if (!res.ok) {
        setTableNotice({
          type: 'error',
          message: res.error || 'Could not close selected logs.',
        });
        return;
      }
      setSelectedIds(new Set());
      await refreshWorkspace();
      setTableNotice({
        type: 'success',
        message: `Marked ${res.closedCount} log(s) as Closed.`,
      });
    } finally {
      setBulkClosing(false);
    }
  }

  // Handle Manual Log Submission
  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);
    setModalSubmitting(true);

    try {
      const res = await manualCreateTicketAction({
        fullName: modalFullName,
        email: modalEmail,
        staffId: modalStaffId,
        organizationId: modalOrgId || organizations.find((o) => o.is_active)?.id,
        departmentId: modalDeptId || departments[0]?.id,
        categoryId: modalCatId || categories[0]?.id || 'cat-gen',
        title: modalTitle,
        description: modalDesc,
        priority: modalPriority,
      });

      if (!res.ok) {
        setModalError(res.error || 'Failed to register log.');
        setModalSubmitting(false);
        return;
      }

      setModalSuccessRef(res.reference || null);
      await refreshWorkspace();
      setModalSubmitting(false);

      // Reset form
      setModalFullName('');
      setModalEmail('');
      setModalStaffId('');
      setModalTitle('');
      setModalDesc('');
    } catch {
      setModalError('An unexpected error occurred.');
      setModalSubmitting(false);
    }
  }

  // Donut Chart Math (r=36 -> circ = 2 * PI * 36 ≈ 226.19)
  const donutOpenPct = totalLogs > 0 ? (openLogs / totalLogs) * 100 : 0;
  const donutProgPct = totalLogs > 0 ? (inProgressLogs / totalLogs) * 100 : 0;
  const donutResPct = totalLogs > 0 ? (resolvedLogs / totalLogs) * 100 : 0;

  const circ = 226.19;
  const strokeOpen = (donutOpenPct / 100) * circ;
  const strokeProg = (donutProgPct / 100) * circ;
  const strokeRes = (donutResPct / 100) * circ;

  const offsetOpen = 0;
  const offsetProg = -strokeOpen;
  const offsetRes = -(strokeOpen + strokeProg);

  // Recent Activity Feed
  const recentActivities = useMemo(() => {
    if (activityLogs.length > 0) {
      return activityLogs.slice(0, 3);
    }
    return tickets.slice(0, 3).map((t) => ({
      id: t.id,
      description:
        t.status === 'resolved'
          ? `Log ${t.reference} marked as Resolved`
          : t.status === 'in_progress'
            ? `Log ${t.reference} moved to In Progress`
            : `New log submitted ${t.reference}`,
      created_at: t.updated_at || t.created_at,
      type: t.status,
    }));
  }, [activityLogs, tickets]);

  if (!isAuthorised) {
    return (
      <PortalShell
        section="it"
        title="IT Workspace Restricted"
        subtitle="Authorised personnel only."
        fitScreen
      >
        <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
          <h2 className="text-sm font-semibold text-slate-900">Permission Required</h2>
          <p className="text-xs text-slate-500">
            Sign in as registered IT Personnel to access this workstation.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <Link
              href="/login"
              className="px-5 py-2.5 rounded-xl bg-[#0f2d59] hover:bg-[#163e77] text-white text-xs font-semibold transition-colors"
            >
              Sign In to IT Portal
            </Link>
          </div>
        </div>
      </PortalShell>
    );
  }

  return (
    <PortalShell
      section="it"
      title={`${greeting}, ${firstName}`}
      subtitle="Manage and resolve IT logs from across the company."
      fitScreen
    >
      <div className="min-h-full flex flex-col justify-between gap-3">
        {/* Top 4 Stat Cards Row matching mockup */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0 stagger-children">
          {/* Card 1: Total Logs with light-tinted background */}
          <div className="bg-[#eef8f2] border border-[#d2edd9] rounded-xl p-3 sm:p-3.5 flex items-center gap-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#d8f2df] flex items-center justify-center text-[#15803d] shrink-0">
              <FolderOpen className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-semibold text-slate-600 truncate">
                Total Logs
              </span>
              <span className="block text-2xl font-semibold text-[#0a192f] tracking-tight leading-tight">
                {totalLogs}
              </span>
            </div>
          </div>

          {/* Card 2: Open Logs */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-3 sm:p-3.5 flex items-center gap-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
              <Hourglass className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-semibold text-slate-600 truncate">
                Open Logs
              </span>
              <span className="block text-2xl font-semibold text-[#0a192f] tracking-tight leading-tight">
                {openLogs}
              </span>
            </div>
          </div>

          {/* Card 3: In Progress */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-3 sm:p-3.5 flex items-center gap-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-sky-50 flex items-center justify-center text-[#0284c7] shrink-0">
              <RefreshCw className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-semibold text-slate-600 truncate">
                In Progress
              </span>
              <span className="block text-2xl font-semibold text-[#0a192f] tracking-tight leading-tight">
                {inProgressLogs}
              </span>
            </div>
          </div>

          {/* Card 4: Resolved */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-3 sm:p-3.5 flex items-center gap-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0">
              <CheckCircle2 className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <span className="block text-xs font-semibold text-slate-600 truncate">
                Resolved
              </span>
              <span className="block text-2xl font-semibold text-[#0a192f] tracking-tight leading-tight">
                {resolvedLogs}
              </span>
            </div>
          </div>
        </div>

        {/* Main Content Split: 9 cols Left, 3 cols Right (More room for Recent Logs) */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0 stagger-children">
          {/* Left Side: Recent Logs Card (9 Cols) - Generous table room */}
          <div className="lg:col-span-9 bg-white border border-slate-200/80 rounded-xl shadow-sm p-4 flex flex-col justify-between">
            {/* Header: Title + Bulk Close & New Log (Manual) Button */}
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0 mb-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[#0a192f] tracking-tight">
                  Recent Logs
                </h2>
                {eligibleInFiltered.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleSelectAllEligible}
                    className="px-2 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {allEligibleSelected
                      ? `Deselect Ready (${eligibleInFiltered.length})`
                      : `Select Ready to Close (${eligibleInFiltered.length})`}
                  </button>
                )}
                {validSelectedIds.length > 0 && (
                  <button
                    type="button"
                    disabled={bulkClosing}
                    onClick={() => void handleBulkCloseSelected()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {bulkClosing
                        ? 'Closing…'
                        : `Mark Selected Closed (${validSelectedIds.length})`}
                    </span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalSuccessRef(null);
                  setModalError(null);
                  setManualModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f2d59] hover:bg-[#163e77] active:bg-[#0a1f3d] text-white text-xs font-semibold shadow-sm transition-all cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Log (Manual)</span>
              </button>
            </div>

            {tableNotice && (
              <div
                className={`mb-2 px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 shrink-0 ${tableNotice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-800'
                  }`}
              >
                <span className="font-semibold">{tableNotice.message}</span>
                <button
                  type="button"
                  onClick={() => setTableNotice(null)}
                  className="underline text-xs shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Filters Row: Search, Status, Priority, Assignee, Date/Month & Sort */}
            <div className="flex flex-wrap items-center gap-1.5 shrink-0 mb-2">
              {/* Search Bar */}
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search Log ID, title or name..."
                  className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0284c7] outline-none transition-all"
                />
              </div>

              {/* Status Dropdown */}
              <CustomSelect
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-normal focus:border-[#0284c7] outline-none cursor-pointer"
              >
                <option value="all">All Status</option>
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </CustomSelect>

              {/* Priority Dropdown */}
              <CustomSelect
                value={priorityFilter}
                onChange={(e) => {
                  setPriorityFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-normal focus:border-[#0284c7] outline-none cursor-pointer"
              >
                <option value="all">All Priority</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </CustomSelect>

              {/* Assignee Filter Dropdown */}
              <CustomSelect
                value={assigneeFilter}
                onChange={(e) => {
                  setAssigneeFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-normal focus:border-[#0284c7] outline-none cursor-pointer max-w-[140px] truncate"
                title="Filter by assigned IT personnel"
              >
                <option value="all">All Reps</option>
                <option value="mine">Assigned to Me</option>
                <option value="unassigned">Unassigned</option>
                {itPersonnel.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </CustomSelect>

              {/* Period (Date / Month) Filter */}
              < CustomSelect
                value={periodMode}
                onChange={(e) => {
                  const next = e.target.value as 'all' | 'date' | 'month';
                  setPeriodMode(next);
                  if (next === 'month' && selectedMonth === 'all' && availableMonths.length > 0) {
                    setSelectedMonth(availableMonths[0]);
                  }
                  setCurrentPage(1);
                }}
                className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-normal focus:border-[#0284c7] outline-none cursor-pointer"
                title="Filter logs by date or month"
              >
                <option value="all">All Dates</option>
                <option value="date">By Date</option>
                <option value="month">By Month</option>
              </CustomSelect>

              {periodMode === 'date' && (
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-800 focus:border-[#0284c7] outline-none"
                />
              )}

              {periodMode === 'month' && (
                <CustomSelect
                  value={selectedMonth}
                  onChange={(e) => {
                    setSelectedMonth(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-normal focus:border-[#0284c7] outline-none cursor-pointer"
                >
                  <option value="all">All Months</option>
                  {availableMonths.map((mk) => (
                    <option key={mk} value={mk}>
                      {formatMonthKeyLabel(mk)}
                    </option>
                  ))}
                </CustomSelect>
              )}

              {/* Sort by Date or Month */}
              <CustomSelect
                value={sortBy}
                onChange={(e) => {
                  setSortBy(
                    e.target.value as
                    | 'date_desc'
                    | 'date_asc'
                    | 'month_desc'
                    | 'month_asc'
                    | 'ready_close'
                  );
                  setCurrentPage(1);
                }}
                className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-normal focus:border-[#0284c7] outline-none cursor-pointer"
                title="Sort logs by date or month"
              >
                <option value="date_desc">Sort: Date (Newest)</option>
                <option value="date_asc">Sort: Date (Oldest)</option>
                <option value="month_desc">Sort: Month (Newest)</option>
                <option value="month_asc">Sort: Month (Oldest)</option>
                <option value="ready_close">Sort: Ready to Close</option>
              </CustomSelect>

              {/* Reset Filters */}
              {(searchQuery ||
                statusFilter !== 'all' ||
                priorityFilter !== 'all' ||
                assigneeFilter !== 'all' ||
                periodMode !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                      setPriorityFilter('all');
                      setAssigneeFilter('all');
                      setPeriodMode('all');
                      setSelectedDate('');
                      setSelectedMonth('all');
                      setCurrentPage(1);
                    }}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold transition-colors cursor-pointer"
                    title="Reset filters"
                  >
                    Reset
                  </button>
                )}
            </div>

            {/* Table — Fixed layout with spacious columns: NO OVERFLOW, NO ELLIPSIS ON LOG ID */}
            <div className="w-full overflow-hidden flex-1 flex flex-col justify-start">
              <table className="w-full table-fixed text-left text-xs">
                <thead>
                  <tr className="border-y border-slate-100 text-xs font-semibold text-slate-400 uppercase tracking-wider bg-slate-50/60">
                    <th className="w-[4%] py-2 pl-2 pr-1 text-center">
                      <input
                        type="checkbox"
                        checked={allEligibleSelected}
                        disabled={eligibleInFiltered.length === 0}
                        onChange={toggleSelectAllEligible}
                        title={
                          eligibleInFiltered.length > 0
                            ? `Select all ${eligibleInFiltered.length} close-eligible log(s)`
                            : 'No logs ready to close in current filter'
                        }
                        aria-label="Select all close-eligible logs"
                        className="rounded border-slate-300 text-slate-900 disabled:opacity-35 cursor-pointer"
                      />
                    </th>
                    <th className="w-[14%] py-2 px-2">Log ID</th>
                    <th className="w-[17%] py-2 px-2">Title</th>
                    <th className="w-[13%] py-2 px-2">Submitted By</th>
                    <th className="w-[14%] py-2 px-2">Assigned To</th>
                    <th className="w-[12%] py-2 px-2">Date</th>
                    <th className="w-[8%] py-2 px-1 text-center">Priority</th>
                    <th className="w-[12%] py-2 px-1 text-center">Status</th>
                    <th className="w-[6%] py-2 px-1 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedTickets.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-slate-400 text-xs">
                        No logs match your current search and filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedTickets.map((ticket) => {
                      const createdDate = new Date(ticket.created_at);
                      const formattedDate = createdDate.toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      });
                      const formattedTime = createdDate.toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                      });

                      // Priority styling
                      const priorityColor =
                        ticket.priority === 'critical' || ticket.priority === 'high'
                          ? 'bg-red-50 text-red-700 border-red-200/60'
                          : ticket.priority === 'medium'
                            ? 'bg-amber-50 text-amber-700 border-amber-200/60'
                            : 'bg-slate-100 text-slate-600 border-slate-200/60';

                      // Status styling
                      const statusColor =
                        ticket.status === 'open'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200/60'
                          : ticket.status === 'in_progress' || ticket.status === 'assigned'
                            ? 'bg-sky-50 text-sky-700 border-sky-200/60'
                            : ticket.status === 'resolved'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/60'
                              : 'bg-slate-100 text-slate-600 border-slate-200/60';

                      const statusLabel =
                        ticket.status === 'open'
                          ? 'Open'
                          : ticket.status === 'in_progress' || ticket.status === 'assigned'
                            ? 'In Progress'
                            : ticket.status === 'resolved'
                              ? 'Resolved'
                              : 'Closed';

                      const isAssignedToMe =
                        Boolean(myPersonnelRecord?.id) &&
                        ticket.assigned_personnel_id === myPersonnelRecord?.id;

                      const eligibility = eligibilityMap.get(ticket.id);
                      const canClose = Boolean(eligibility?.canClose);
                      const isRowSelected = validSelectedIds.includes(ticket.id);

                      return (
                        <tr
                          key={ticket.id}
                          className={`hover:bg-slate-50/80 transition-colors ${isRowSelected ? 'bg-sky-50/60' : ''
                            }`}
                        >
                          <td className="py-2.5 pl-2 pr-1 text-center">
                            <input
                              type="checkbox"
                              checked={isRowSelected}
                              disabled={!canClose}
                              onChange={() => toggleSelectRow(ticket.id)}
                              title={
                                canClose
                                  ? `Select ${ticket.reference} to mark Closed`
                                  : eligibility?.label || 'Not eligible to close yet'
                              }
                              aria-label={`Select log ${ticket.reference}`}
                              className="rounded border-slate-300 text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                            />
                          </td>
                          <td className="py-2.5 px-2 font-mono font-semibold text-slate-900 whitespace-nowrap text-xs">
                            <Link
                              href={`/it/tickets/${ticket.id}`}
                              className="hover:text-[#0284c7] transition-colors whitespace-nowrap block"
                              title={ticket.reference}
                            >
                              {ticket.reference}
                            </Link>
                          </td>
                          <td className="py-2.5 px-2 font-normal text-slate-800 truncate">
                            <Link
                              href={`/it/tickets/${ticket.id}`}
                              className="hover:text-[#0284c7] transition-colors truncate block"
                              title={ticket.title}
                            >
                              {ticket.title}
                            </Link>
                          </td>
                            <td
                              className="py-2.5 px-2 text-slate-600 truncate"
                              title={
                                ticket.organization_name
                                  ? `${ticket.requester_name} (${ticket.organization_name})`
                                  : ticket.requester_name
                              }
                            >
                              <span className="block truncate text-slate-700 leading-tight">
                                {ticket.requester_name}
                              </span>
                              {ticket.organization_name && (
                                <span className="block truncate text-xs text-sky-700 font-semibold leading-tight">
                                  {ticket.organization_name}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 truncate">
                              {isAssignedToMe ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                                  You
                                </span>
                              ) : ticket.assigned_personnel_name ? (
                                <span className="text-slate-800 font-normal text-xs truncate block" title={ticket.assigned_personnel_name}>
                                  {ticket.assigned_personnel_name}
                                </span>
                              ) : ticket.target_personnel_name ? (
                                <span className="text-sky-700 text-xs truncate block" title={`Referenced to ${ticket.target_personnel_name}`}>
                                  Ref: {ticket.target_personnel_name}
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs">
                                  Unassigned
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 truncate">
                              <span className="block text-slate-800 font-normal text-xs leading-tight">
                                {formattedDate}
                              </span>
                              <span className="block text-xs text-slate-400 leading-tight">
                                {formattedTime}
                              </span>
                            </td>
                            <td className="py-2.5 px-1 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-semibold border capitalize whitespace-nowrap ${priorityColor}`}
                              >
                                {ticket.priority}
                              </span>
                            </td>
                            <td className="py-2.5 px-1 text-center whitespace-nowrap">
                              <div className="inline-flex flex-col items-center gap-0.5">
                                <span
                                  className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${statusColor}`}
                                >
                                  {statusLabel}
                                </span>
                                {ticket.status === 'resolved' && eligibility && (
                                  <span
                                    className={`text-xs font-normal whitespace-nowrap ${eligibility.canClose ? 'text-sky-700' : 'text-amber-700'
                                      }`}
                                    title={eligibility.label}
                                  >
                                    {eligibility.reason === 'feedback_received'
                                      ? 'Feedback in'
                                      : eligibility.canClose
                                        ? 'Ready to close'
                                        : `${eligibility.remainingMinutes}m wait`}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-1 text-center relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenActionId(
                                    openActionId === ticket.id ? null : ticket.id
                                  )
                                }
                                className="w-7 h-7 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors mx-auto cursor-pointer"
                                title="Actions"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>

                              {openActionId === ticket.id && (
                                <>
                                  <div
                                    className="fixed inset-0 z-30"
                                    onClick={() => setOpenActionId(null)}
                                  />
                                  <div className="absolute right-0 mt-1 w-48 bg-white rounded-xl border border-slate-200 shadow-xl z-40 py-1 text-left origin-top-right animate-pop">
                                    <Link
                                      href={`/it/tickets/${ticket.id}`}
                                      className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                                      <span>View Details</span>
                                    </Link>
                                    <Link
                                      href={`/it/tickets/${ticket.id}`}
                                      className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-50 transition-colors"
                                    >
                                      <Users className="w-3.5 h-3.5" />
                                      <span>Reassign Log</span>
                                    </Link>
                                    {!ticket.assigned_personnel_id && (
                                      <button
                                        type="button"
                                        onClick={() => void handleTakeTicket(ticket.id)}
                                        className="flex items-center gap-2 w-full px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                                      >
                                        <UserCheck className="w-3.5 h-3.5" />
                                        <span>Take This Ticket</span>
                                      </button>
                                    )}
                                    {
                                      ticket.status !== 'resolved' && ticket.status !== 'closed' && (
                                        <button
                                          type="button"
                                          onClick={() => void handleResolveTicket(ticket.id)}
                                          className="flex items-center gap-2 w-full px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                          <span>Mark as Resolved</span>
                                        </button>
                                      )
                                    }
                                    {ticket.status === 'resolved' && (
                                      <button
                                        type="button"
                                        disabled={!canClose}
                                        onClick={() => void handleCloseTicket(ticket.id)}
                                        title={eligibility?.label}
                                        className="flex items-center gap-2 w-full px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:text-amber-700 disabled:bg-amber-50/50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                      >
                                        {canClose ? (
                                          <>
                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                            <span>Mark as Closed</span>
                                          </>
                                        ) : (
                                          <>
                                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                                            <span>
                                              Close in {eligibility?.remainingMinutes}m
                                            </span>
                                          </>
                                        )}
                                      </button>
                                    )}
                                  </div>
                                </>
                              )}
                            </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer matching mockup */}
            <div className="pt-2 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 shrink-0 mt-1">
              <div className="text-xs">
                Showing{' '}
                <span className="font-semibold text-slate-800">
                  {filteredTickets.length === 0
                    ? 0
                    : (currentPage - 1) * pageSize + 1}
                </span>{' '}
                -{' '}
                <span className="font-semibold text-slate-800">
                  {Math.min(currentPage * pageSize, filteredTickets.length)}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-slate-800">
                  {filteredTickets.length}
                </span>{' '}
                logs
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>

                {Array.from({ length: Math.min(5, totalPages) }).map((_, idx) => {
                  const pNum = idx + 1;
                  const isActive = currentPage === pNum;
                  return (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => setCurrentPage(pNum)}
                      className={`w-7 h-7 rounded-lg text-xs font-semibold transition-all cursor-pointer ${isActive
                        ? 'bg-[#0f2d59] text-white shadow-sm'
                        : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      {pNum}
                    </button>
                  );
                })}

                {totalPages > 5 && (
                  <>
                    <span className="px-0.5 text-slate-400">…</span>
                    <button
                      type="button"
                      onClick={() => setCurrentPage(totalPages)}
                      className={`w-7 h-7 rounded-lg text-xs font-semibold transition-all cursor-pointer ${currentPage === totalPages
                        ? 'bg-[#0f2d59] text-white shadow-sm'
                        : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      {totalPages}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Side: Log Summary & Recent Activity Widgets (3 Cols) */}
          <div className="lg:col-span-3 flex flex-col justify-between gap-3 stagger-children">
            {/* Widget 1: Log Summary Donut Chart */}
            <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-3.5 shrink-0">
              <h3 className="text-xs font-semibold text-[#0a192f] tracking-tight mb-2">
                Log Summary
              </h3>

              <div className="flex items-center justify-between gap-2.5">
                {/* SVG Donut Chart */}
                <div className="relative w-20 h-20 shrink-0">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle
                      cx="50"
                      cy="50"
                      r="36"
                      stroke="#f1f5f9"
                      strokeWidth="11"
                      fill="transparent"
                    />

                    {strokeOpen > 0 && (
                      <circle
                        cx="50"
                        cy="50"
                        r="36"
                        stroke="#15803d"
                        strokeWidth="11"
                        fill="transparent"
                        strokeDasharray={`${strokeOpen} ${circ - strokeOpen}`}
                        strokeDashoffset={offsetOpen}
                        strokeLinecap="round"
                        className="transition-all duration-500"
                      />
                    )}

                    {strokeProg > 0 && (
                      <circle
                        cx="50"
                        cy="50"
                        r="36"
                        stroke="#0284c7"
                        strokeWidth="11"
                        fill="transparent"
                        strokeDasharray={`${strokeProg} ${circ - strokeProg}`}
                        strokeDashoffset={offsetProg}
                        strokeLinecap="round"
                        className="transition-all duration-500"
                      />
                    )}

                    {strokeRes > 0 && (
                      <circle
                        cx="50"
                        cy="50"
                        r="36"
                        stroke="#10b981"
                        strokeWidth="11"
                        fill="transparent"
                        strokeDasharray={`${strokeRes} ${circ - strokeRes}`}
                        strokeDashoffset={offsetRes}
                        strokeLinecap="round"
                        className="transition-all duration-500"
                      />
                    )}
                  </svg>

                  {/* Center Text */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-sm font-semibold text-[#0a192f] leading-none">
                      {totalLogs}
                    </span>
                    <span className="text-xs text-slate-500 font-normal mt-0.5">
                      Logs
                    </span>
                  </div>
                </div>

                {/* Legend matching mockup */}
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-[#15803d] shrink-0" />
                      <span className="text-slate-600 font-normal text-xs truncate">Open</span>
                    </div>
                    <span className="font-semibold text-slate-900 text-xs ml-1">{openLogs}</span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-[#0284c7] shrink-0" />
                      <span className="text-slate-600 font-normal text-xs truncate">In Progress</span>
                    </div>
                    <span className="font-semibold text-slate-900 text-xs ml-1">{inProgressLogs}</span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-[#10b981] shrink-0" />
                      <span className="text-slate-600 font-normal text-xs truncate">Resolved</span>
                    </div>
                    <span className="font-semibold text-slate-900 text-xs ml-1">{resolvedLogs}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Widget 2: Recent Activity Timeline */}
            <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm p-3.5 flex-1 flex flex-col justify-between">
              <div>
                <h3 className="text-xs font-semibold text-[#0a192f] tracking-tight mb-2">
                  Recent Activity
                </h3>

                <div className="space-y-2">
                  {recentActivities.map((act, idx) => (
                    <div key={act.id || idx} className="flex items-start gap-2 text-xs">
                      <div className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center shrink-0 mt-0.5">
                        {act.description.includes('Resolved') ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        ) : act.description.includes('Progress') ? (
                          <RefreshCw className="w-2.5 h-2.5 text-sky-600" />
                        ) : (
                          <Plus className="w-2.5 h-2.5 text-slate-600" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-normal text-slate-800 text-xs leading-snug line-clamp-2">
                          {act.description}
                        </p>
                        <span className="text-xs text-slate-400 mt-0.5 block">
                          {formatRelativeTime(act.created_at)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-1.5 text-right border-t border-slate-100 mt-1">
                <Link
                  href="/admin/audit"
                  className="text-xs font-semibold text-[#0284c7] hover:text-[#0f2d59] inline-flex items-center gap-1 transition-colors"
                >
                  <span>View All Activity</span>
                  <span>→</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Manual Ticket Creation Modal */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#0a192f]">
                  + New Log (Manual Entry)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Record an issue reported directly by staff via phone or desk walk-in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalSuccessRef ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-2.5">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
                <h4 className="font-semibold text-emerald-900 text-sm">
                  Log Registered Successfully!
                </h4>
                <p className="font-mono text-sm font-semibold text-emerald-800">
                  {modalSuccessRef}
                </p>
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="mt-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Close & View in List
                </button>
              </div>
            ) : (
              <form onSubmit={handleManualSubmit} className="space-y-3">
                {modalError && (
                  <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Staff Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={modalFullName}
                      onChange={(e) => setModalFullName(e.target.value)}
                      placeholder="e.g. Oluwaseun Adeyemi"
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:border-[#0284c7] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Official Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={modalEmail}
                      onChange={(e) => setModalEmail(e.target.value)}
                      placeholder="e.g. o.adeyemi@joehan.com"
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:border-[#0284c7] outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Organization / Client *
                    </label>
                    <CustomSelect
                      value={modalOrgId || organizations.find((o) => o.is_active)?.id || ''}
                      onChange={(e) => setModalOrgId(e.target.value)}
                      className="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs text-slate-800 bg-white focus:border-[#0284c7] outline-none"
                    >
                      {organizations
                        .filter((o) => o.is_active)
                        .map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                    </CustomSelect>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Department
                    </label>
                    <CustomSelect
                      value={modalDeptId}
                      onChange={(e) => setModalDeptId(e.target.value)}
                      className="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs text-slate-800 bg-white focus:border-[#0284c7] outline-none"
                    >
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </CustomSelect>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Staff / Client ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={modalStaffId}
                    onChange={(e) => setModalStaffId(e.target.value)}
                    placeholder="e.g. JH-EMP-104 or UBA-012"
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:border-[#0284c7] outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Category *
                    </label>
                    <CustomSelect
                      value={modalCatId}
                      onChange={(e) => setModalCatId(e.target.value)}
                      className="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs text-slate-800 bg-white focus:border-[#0284c7] outline-none"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </CustomSelect>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Priority
                    </label>
                    <CustomSelect
                      value={modalPriority}
                      onChange={(e) => setModalPriority(e.target.value as TicketPriority)}
                      className="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs text-slate-800 bg-white focus:border-[#0284c7] outline-none"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </CustomSelect>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Log Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={modalTitle}
                    onChange={(e) => setModalTitle(e.target.value)}
                    placeholder="e.g. Laptop not powering on"
                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:border-[#0284c7] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Description *
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={modalDesc}
                    onChange={(e) => setModalDesc(e.target.value)}
                    placeholder="Describe what occurred, any error messages..."
                    className="w-full p-2 rounded-lg border border-slate-200 text-xs text-slate-800 focus:border-[#0284c7] outline-none resize-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setManualModalOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={modalSubmitting}
                    className="px-4 py-1.5 rounded-lg bg-[#0f2d59] hover:bg-[#163e77] text-white text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                  >
                    {modalSubmitting ? 'Registering…' : 'Register Log'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </PortalShell>
  );
}
