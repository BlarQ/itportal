'use client';

import React from 'react';
import Link from 'next/link';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { PersonnelStatusBadge } from '@/components/shared/badges';
import { getInitials } from '@/lib/utils';

export default function TeamWorkloadOverviewPage() {
  const { itPersonnel, tickets } = useWorkspace();

  return (
    <PortalShell
      section="it"
      title="IT Team Workload & Performance Overview"
      subtitle="Live distribution of active, pending, and resolved tickets across all registered JoeHan IT specialists."
    >
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-5">IT Specialist</th>
                <th className="py-3.5 px-4">Unit & Specialisation</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-center">Active Assigned</th>
                <th className="py-3.5 px-4 text-center">Resolved / Closed</th>
                <th className="py-3.5 px-4 text-center">Complaints Logged</th>
                <th className="py-3.5 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {itPersonnel.map((person) => {
                const personTickets = tickets.filter(
                  (t) => t.assigned_personnel_id === person.id
                );
                const activeCount = personTickets.filter(
                  (t) => !['resolved', 'closed'].includes(t.status)
                ).length;
                const resolvedCount = personTickets.filter((t) =>
                  ['resolved', 'closed'].includes(t.status)
                ).length;
                const complaintsCount = tickets.filter(
                  (t) =>
                    t.target_personnel_id === person.id && t.is_personnel_complaint
                ).length;

                return (
                  <tr key={person.id} className="hover:bg-slate-50/70">
                    <td className="py-4 px-5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#0b1220] text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0">
                          {getInitials(person.full_name)}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">
                            {person.full_name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {person.staff_id} · {person.designation}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="font-medium text-slate-800">
                        {person.department_unit}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {person.specialisation}
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <PersonnelStatusBadge status={person.account_status} />
                    </td>

                    <td className="py-4 px-4 text-center font-mono font-semibold text-slate-900">
                      {activeCount}
                    </td>

                    <td className="py-4 px-4 text-center font-mono text-emerald-700 font-semibold">
                      {resolvedCount}
                    </td>

                    <td className="py-4 px-4 text-center font-mono">
                      {complaintsCount > 0 ? (
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                          {complaintsCount}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>

                    <td className="py-4 px-5 text-right">
                      <Link
                        href="/it/assigned"
                        className="px-3 py-1.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                      >
                        Inspect Queue
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </PortalShell>
  );
}

