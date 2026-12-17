import React, { Suspense } from 'react';
import { PortalShell } from '@/components/layout/portal-shell';
import { TicketDetailView } from '@/components/tickets/ticket-detail-view';

async function TicketPageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <TicketDetailView
      ticketId={id}
      backHref="/it/queue"
      backLabel="Back to IT Support Queue"
    />
  );
}

export default function ITTicketDetailWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center text-xs text-slate-500">
        <div className="w-5 h-5 border-2 border-slate-300 border-t-emerald-600 rounded-full animate-spin mr-2" />
        <span>Loading IT workspace…</span>
      </div>
    }>
      <PortalShell
        section="it"
        title="IT Ticket Investigation & Resolution"
        subtitle="Assign ownership, record troubleshooting steps, post internal IT notes, and transition ticket status."
      >
        <TicketPageContent params={params} />
      </PortalShell>
    </Suspense>
  );
}
