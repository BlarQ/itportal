'use client';

import React, { useState } from 'react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { TicketTable } from '@/components/tickets/ticket-table';

export default function PersonnelReferencedTicketsPage() {
  const { tickets, categories } = useWorkspace();
  const [filterMode, setFilterMode] = useState<'complaints_only' | 'all_referenced'>(
    'all_referenced'
  );

  const referencedTickets = tickets.filter((t) => Boolean(t.target_personnel_id));
  const complaintsOnly = tickets.filter(
    (t) => Boolean(t.target_personnel_id) && Boolean(t.is_personnel_complaint)
  );

  const displayed =
    filterMode === 'complaints_only' ? complaintsOnly : referencedTickets;

  return (
    <PortalShell
      section="it"
      title="Tickets Referring to Registered IT Personnel"
      subtitle="Monitor requests directed to specific IT staff and formal service complaints logged against registered IT personnel."
      headerActions={
        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setFilterMode('all_referenced')}
            className={`px-3 py-1.5 rounded font-normal transition-colors ${
              filterMode === 'all_referenced'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Personnel-Referenced ({referencedTickets.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('complaints_only')}
            className={`px-3 py-1.5 rounded font-normal transition-colors ${
              filterMode === 'complaints_only'
                ? 'bg-amber-700 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Formal Complaints ({complaintsOnly.length})
          </button>
        </div>
      }
    >
      <TicketTable
        tickets={displayed}
        categories={categories}
        detailHrefPrefix="/it/tickets"
        emptyTitle="No personnel-referenced tickets or complaints found"
        emptyDescription="Tickets where an employee selects a specific IT specialist from the directory appear here."
      />
    </PortalShell>
  );
}

