'use client';

import React, { useState } from 'react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { TicketTable } from '@/components/tickets/ticket-table';
import { CustomSelect } from '@/components/shared/custom-select';

export default function AssignedTicketsPage() {
  const { currentUser, currentPersonnel, tickets, categories, itPersonnel, refreshWorkspace } =
    useWorkspace();

  const [selectedPersonnelId, setSelectedPersonnelId] = useState<string>('mine');

  const myPersonnelRecord =
    currentPersonnel ||
    itPersonnel.find((p) => p.email === currentUser?.email) ||
    itPersonnel[0];

  const filteredTickets =
    selectedPersonnelId === 'all_assigned'
      ? tickets.filter((t) => Boolean(t.assigned_personnel_id))
      : selectedPersonnelId === 'mine'
      ? tickets.filter(
          (t) =>
            myPersonnelRecord &&
            (t.assigned_personnel_id === myPersonnelRecord.id ||
              t.target_personnel_id === myPersonnelRecord.id)
        )
      : tickets.filter((t) => t.assigned_personnel_id === selectedPersonnelId);

  return (
    <PortalShell
      section="it"
      title={
        selectedPersonnelId === 'mine' && myPersonnelRecord
          ? `Assigned Queue — ${myPersonnelRecord.full_name} (${myPersonnelRecord.staff_id})`
          : 'Assigned IT Tickets'
      }
      subtitle="Manage tickets assigned to you or referring to your technical area of responsibility."
      headerActions={
        <CustomSelect
          value={selectedPersonnelId}
          onChange={(e) => setSelectedPersonnelId(e.target.value)}
          className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-normal text-slate-800"
        >
          <option value="mine">
            My Queue ({myPersonnelRecord?.full_name || 'Current Specialist'})
          </option>
          <option value="all_assigned">All Assigned Tickets</option>
          {itPersonnel.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name} ({p.staff_id})
            </option>
          ))}
        </CustomSelect>
      }
    >
      <TicketTable
        tickets={filteredTickets}
        categories={categories}
        detailHrefPrefix="/it/tickets"
        emptyTitle="No assigned tickets in this view"
        emptyDescription="Accept unassigned tickets from the General Queue or switch the specialist filter above."
        enableBulkClose
        onBulkClosed={refreshWorkspace}
      />
    </PortalShell>
  );
}

