'use client';

import { useState } from 'react';
import { Check, Copy, ShieldAlert } from 'lucide-react';
import {
  ROLE_CONFIG,
  TICKET_PRIORITY_CONFIG,
  TICKET_STATUS_CONFIG,
} from '@/lib/constants';
import { cn } from '@/lib/utils';
import type {
  PersonnelAccountStatus,
  TicketPriority,
  TicketStatus,
  UserRole,
} from '@/types';

export function StatusBadge({
  status,
  size = 'sm',
}: {
  status: TicketStatus;
  size?: 'xs' | 'sm';
}) {
  const cfg = TICKET_STATUS_CONFIG[status] || TICKET_STATUS_CONFIG.open;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-normal border rounded-md whitespace-nowrap',
        size === 'xs' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-0.5 text-xs',
        cfg.badgeClass
      )}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: cfg.dotColor }}
      />
      {cfg.label}
    </span>
  );
}

export function PriorityBadge({
  priority,
  size = 'sm',
}: {
  priority: TicketPriority;
  size?: 'xs' | 'sm';
}) {
  const cfg = TICKET_PRIORITY_CONFIG[priority] || TICKET_PRIORITY_CONFIG.medium;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-normal border rounded-md whitespace-nowrap',
        size === 'xs' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-0.5 text-xs',
        cfg.badgeClass
      )}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: cfg.dotColor }}
      />
      {cfg.label}
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const cfg = ROLE_CONFIG[role] || ROLE_CONFIG.employee;
  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 text-xs font-normal border rounded-md whitespace-nowrap',
        cfg.badgeClass
      )}
    >
      {cfg.label}
    </span>
  );
}

export function PersonnelStatusBadge({ status }: { status: PersonnelAccountStatus }) {
  const isActive = status === 'active';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-normal border rounded-md whitespace-nowrap',
        isActive
          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
          : 'bg-slate-100 text-slate-600 border-slate-200'
      )}
    >
      <span
        className={cn(
          'w-1.5 h-1.5 rounded-full',
          isActive ? 'bg-emerald-600' : 'bg-slate-400'
        )}
      />
      {isActive ? 'Active' : 'Inactive'}
    </span>
  );
}

export function ReferenceBadge({
  reference,
  copyable = true,
  className,
}: {
  reference: string;
  copyable?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  function handleCopy(e: React.MouseEvent) {
    e.stopPropagation();
    e.preventDefault();
    void navigator.clipboard.writeText(reference);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-mono text-xs font-semibold tracking-tight text-slate-800 bg-slate-100/90 border border-slate-200/90 px-2 py-0.5 rounded whitespace-nowrap',
        className
      )}
    >
      <span>{reference}</span>
      {copyable && (
        <button
          type="button"
          onClick={handleCopy}
          title={`Copy reference ${reference}`}
          className="text-slate-400 hover:text-slate-700 transition-colors p-0.5 rounded"
        >
          {copied ? (
            <Check className="w-3 h-3 text-emerald-600" />
          ) : (
            <Copy className="w-3 h-3" />
          )}
        </button>
      )}
    </span>
  );
}

export function ComplaintTag() {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-normal rounded border bg-amber-50 text-amber-900 border-amber-200 whitespace-nowrap">
      <ShieldAlert className="w-3 h-3 text-amber-700" />
      Personnel Complaint
    </span>
  );
}

