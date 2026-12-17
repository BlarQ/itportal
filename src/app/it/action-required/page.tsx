'use client';

import React from 'react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { TicketTable } from '@/components/tickets/ticket-table';
import { assignTicketAction } from '@/actions/tickets';

export default function ActionRequiredTicketsPage() {
  const {
    currentUser,
    currentPersonnel,
    tickets,
    categories,
    itPersonnel,
    refreshWorkspace,
  } = useWorkspace();

  const activePersonnel = itPersonnel.filter((p) => p.account_status === 'active');

  const awaitingActionTickets = tickets.filter(
    (t) =>
      !['resolved', 'closed'].includes(t.status) &&
      (t.status === 'open' ||
        t.priority === 'critical' ||
        t.priority === 'high' ||
        !t.assigned_personnel_id)
  );

  async function handleQuickTake(ticketId: string) {
    const targetItId =
      currentPersonnel?.id ||
      activePersonnel.find((p) => p.email === currentUser?.email)?.id ||
      activePersonnel[0]?.id;
    if (!targetItId) return;

    await assignTicketAction({
      ticketId,
      personnelId: targetItId,
      notes: 'Accepted from Awaiting Action & Critical queue.',
      acceptAndStart: true,
    });
    await refreshWorkspace();
  }

  return (
    <PortalShell
      section="it"
      title="Tickets Awaiting Action & High/Critical SLA"
      subtitle="Priority queue of unassigned requests, newly opened tickets, and high/critical incidents requiring prompt intervention."
    >
      <TicketTable
        tickets={awaitingActionTickets}
        categories={categories}
        detailHrefPrefix="/it/tickets"
        onQuickAccept={handleQuickTake}
        emptyTitle="All high-priority and open tickets are currently under active handling"
        emptyDescription="Great job — no urgent or unassigned tickets are waiting for initial action."
      />
    </PortalShell>
  );
}

