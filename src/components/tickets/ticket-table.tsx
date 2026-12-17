'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Filter,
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
import { formatRelativeTime, getInitials } from '@/lib/utils';
import type { Ticket, TicketCategory } from '@/types';
import { CustomSelect } from '@/components/shared/custom-select';

export function TicketTable({
  tickets,
  categories,
  detailHrefPrefix,
  showRequester = true,
  showAssignee = true,
  emptyTitle = 'No tickets match your current view',
  emptyDescription = 'Adjust your search query or filters to see matching records.',
  onQuickAccept,
}: {
  tickets: Ticket[];
  categories?: TicketCategory[];
  detailHrefPrefix: '/portal/tickets' | '/it/tickets';
  showRequester?: boolean;
  showAssignee?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onQuickAccept?: (ticketId: string) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (categoryFilter !== 'all' && t.category_id !== categoryFilter) return false;
      if (!q) return true;
      const haystack = `${t.reference} ${t.title} ${t.requester_name} ${t.requester_staff_id} ${t.department_name} ${t.category_name} ${t.assigned_personnel_name || ''} ${t.target_personnel_name || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [tickets, search, statusFilter, priorityFilter, categoryFilter]);

  const hasActiveFilters =
    Boolean(search) ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    categoryFilter !== 'all';

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-slate-50/40">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Ticket Reference (ITYYYY...), title, staff, or department..."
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

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setPriorityFilter('all');
                setCategoryFilter('all');
              }}
              className="h-9 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-600"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-3 px-4">Reference & Issue</th>
              {showRequester && <th className="py-3 px-4">Requester</th>}
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Priority</th>
              <th className="py-3 px-4">Status</th>
              {showAssignee && <th className="py-3 px-4">Assigned / Referred IT</th>}
              <th className="py-3 px-4">Updated</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {filtered.map((t) => (
              <tr
                key={t.id}
                className="hover:bg-slate-50/80 transition-colors group"
              >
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
                      <div className="w-6 h-6 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                        {getInitials(t.requester_name)}
                      </div>
                      <div>
                        <div className="font-medium text-slate-900">
                          {t.requester_name}
                        </div>
                        {t.requester_staff_id && (
                          <div className="text-[11px] text-slate-400 font-mono">
                            {t.requester_staff_id}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                )}

                <td className="py-3.5 px-4 whitespace-nowrap text-slate-700 font-medium">
                  {t.category_name}
                </td>

                <td className="py-3.5 px-4 whitespace-nowrap">
                  <PriorityBadge priority={t.priority} size="xs" />
                </td>

                <td className="py-3.5 px-4 whitespace-nowrap">
                  <StatusBadge status={t.status} size="xs" />
                </td>

                {showAssignee && (
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    {t.assigned_personnel_name ? (
                      <div>
                        <div className="font-medium text-slate-900">
                          {t.assigned_personnel_name}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {t.assigned_personnel_staff_id}
                        </div>
                      </div>
                    ) : t.target_personnel_name ? (
                      <div>
                        <div className="font-medium text-amber-800">
                          Referred: {t.target_personnel_name}
                        </div>
                        <div className="text-[11px] text-amber-600 font-mono">
                          Awaiting assignment
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Unassigned</span>
                    )}
                  </td>
                )}

                <td className="py-3.5 px-4 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                  {formatRelativeTime(t.updated_at)}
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
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-[11px] transition-colors"
                      >
                        <UserCheck className="w-3 h-3" />
                        <span>{acceptingId === t.id ? 'Taking…' : 'Take'}</span>
                      </button>
                    )}

                    <Link
                      href={`${detailHrefPrefix}/${t.id}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium text-[11px]"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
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
      <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/40 flex items-center justify-between text-[11px] text-slate-500">
        <span>
          Showing <strong className="text-slate-800">{filtered.length}</strong> of{' '}
          <strong className="text-slate-800">{tickets.length}</strong> ticket records
        </span>
        <span className="font-mono">Timezone: Africa/Lagos (WAT)</span>
      </div>
    </div>
  );
}

