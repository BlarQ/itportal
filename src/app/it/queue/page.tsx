'use client';

import React, { useState } from 'react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { TicketTable } from '@/components/tickets/ticket-table';
import { assignTicketAction } from '@/actions/tickets';

export default function GeneralTicketQueuePage() {
  const {
    currentUser,
    currentPersonnel,
    tickets,
    categories,
    itPersonnel,
    refreshWorkspace,
  } = useWorkspace();

  const [mode, setMode] = useState<'unassigned' | 'all'>('all');

  const activePersonnel = itPersonnel.filter((p) => p.account_status === 'active');
  const unassignedList = tickets.filter(
    (t) => !t.assigned_personnel_id && !['resolved', 'closed'].includes(t.status)
  );

  const displayedTickets = mode === 'unassigned' ? unassignedList : tickets;

  async function handleQuickTake(ticketId: string) {
    const targetItId =
      currentPersonnel?.id ||
      activePersonnel.find((p) => p.email === currentUser?.email)?.id ||
      activePersonnel[0]?.id;
    if (!targetItId) return;

    await assignTicketAction({
      ticketId,
      personnelId: targetItId,
      notes: 'Taken from General Ticket Queue.',
      acceptAndStart: true,
    });
    await refreshWorkspace();
  }

  return (
    <PortalShell
      section="it"
      title="General Ticket Queue"
      subtitle="Central queue of incoming employee IT support requests and unassigned tickets."
      headerActions={
        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode('all')}
            className={`px-3 py-1.5 rounded font-normal transition-colors ${
              mode === 'all'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Tickets ({tickets.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('unassigned')}
            className={`px-3 py-1.5 rounded font-normal transition-colors ${
              mode === 'unassigned'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Unassigned Only ({unassignedList.length})
          </button>
        </div>
      }
    >
      <TicketTable
        tickets={displayedTickets}
        categories={categories}
        detailHrefPrefix="/it/tickets"
        onQuickAccept={handleQuickTake}
        enableBulkClose
        onBulkClosed={refreshWorkspace}
      />
    </PortalShell>
  );
}

