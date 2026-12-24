/*!
 * @license Proprietary — Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.
 * Built to support the IT team at JoeHan Network Marketing LTD. Not transferable to JoeHan; permitted for internal use by JoeHan only.
 */

import type { TicketPriority, TicketStatus, UserRole } from '@/types';

export const ORGANIZATION_NAME = 'JoeHan Network Marketing LTD';
export const PORTAL_TITLE = 'JoeHan IT Service Desk';
export const REFERENCE_TIMEZONE = 'Africa/Lagos';

export const TICKET_STATUS_CONFIG: Record<
  TicketStatus,
  {
    label: string;
    shortLabel: string;
    description: string;
    dotColor: string;
    badgeClass: string;
    allowedNext: TicketStatus[];
  }
> = {
  open: {
    label: 'Open',
    shortLabel: 'Open',
    description: 'Ticket successfully submitted and awaiting assignment or review.',
    dotColor: '#16a34a',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    allowedNext: ['assigned', 'in_progress', 'pending_requester', 'resolved', 'closed'],
  },
  assigned: {
    label: 'Assigned',
    shortLabel: 'Assigned',
    description: 'Assigned to a registered IT personnel member for investigation.',
    dotColor: '#2563eb',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    allowedNext: ['in_progress', 'pending_requester', 'pending_third_party', 'resolved', 'closed'],
  },
  in_progress: {
    label: 'In Progress',
    shortLabel: 'In Progress',
    description: 'IT personnel is actively investigating and working on this issue.',
    dotColor: '#0284c7',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    allowedNext: ['pending_requester', 'pending_third_party', 'resolved', 'closed'],
  },
  pending_requester: {
    label: 'Pending Requester',
    shortLabel: 'Pending Requester',
    description: 'Waiting for additional information or confirmation from the employee.',
    dotColor: '#d97706',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    allowedNext: ['in_progress', 'resolved', 'closed'],
  },
  pending_third_party: {
    label: 'Pending Third Party',
    shortLabel: 'Pending Vendor',
    description: 'Waiting on an external ISP, hardware OEM, or software vendor.',
    dotColor: '#7c3aed',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
    allowedNext: ['in_progress', 'pending_requester', 'resolved', 'closed'],
  },
  resolved: {
    label: 'Resolved',
    shortLabel: 'Resolved',
    description:
      'IT personnel has provided a resolution. Requester can submit feedback; IT may mark Closed once feedback is received or after 30 minutes.',
    dotColor: '#15803d',
    badgeClass: 'bg-green-50 text-green-800 border-green-200',
    allowedNext: ['closed', 'in_progress', 'open'],
  },
  closed: {
    label: 'Closed',
    shortLabel: 'Closed',
    description: 'Ticket formally completed and archived.',
    dotColor: '#64748b',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    allowedNext: ['open', 'in_progress'],
  },
};

export const TICKET_PRIORITY_CONFIG: Record<
  TicketPriority,
  {
    label: string;
    description: string;
    slaHours: number;
    dotColor: string;
    badgeClass: string;
  }
> = {
  low: {
    label: 'Low',
    description: 'Minor inconvenience or general inquiry with a workaround available.',
    slaHours: 24,
    dotColor: '#64748b',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  medium: {
    label: 'Medium',
    description: 'Standard issue affecting individual productivity without halting operations.',
    slaHours: 16,
    dotColor: '#d97706',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  high: {
    label: 'High',
    description: 'Time-sensitive issue blocking key departmental tasks or multiple staff.',
    slaHours: 8,
    dotColor: '#ea580c',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  critical: {
    label: 'Critical',
    description: 'Complete system outage, security incident, or core business disruption.',
    slaHours: 4,
    dotColor: '#dc2626',
    badgeClass: 'bg-red-50 text-red-800 border-red-200',
  },
};

export const ROLE_CONFIG: Record<
  UserRole,
  {
    label: string;
    badgeClass: string;
    defaultHome: string;
  }
> = {
  employee: {
    label: 'Employee / Requester',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    defaultHome: '/portal',
  },
  it_support: {
    label: 'IT Support Specialist',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    defaultHome: '/it',
  },
  it_lead: {
    label: 'IT Team Lead',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    defaultHome: '/it',
  },
  admin: {
    label: 'System Administrator',
    badgeClass: 'bg-slate-900 text-white border-slate-800',
    defaultHome: '/admin',
  },
};

export const DEFAULT_TICKET_CATEGORIES = [
  'Hardware',
  'Software / Application',
  'Network / Internet',
  'Email Issues',
  'User Access / Account',
  'Printer / Peripheral',
  'System Downtime',
  'Security Incident',
  'General IT Support',
  'Other',
] as const;

