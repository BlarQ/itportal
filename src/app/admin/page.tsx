'use client';

import React from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  Briefcase,
  Building2,
  FolderKanban,
  HardDrive,
  ShieldAlert,
  Sliders,
  UserCheck,
  UserCog,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { formatFileSize, formatLagosDateTime } from '@/lib/utils';

export default function AdminOverviewPage() {
  const {
    currentUser,
    allProfiles,
    itPersonnel,
    organizations,
    departments,
    categories,
    tickets,
    attachments,
    activityLogs,
  } = useWorkspace();

  const isAuthorized = currentUser && ['admin', 'it_lead'].includes(currentUser.role);
  if (!isAuthorized) {
    return (
      <PortalShell
        section="admin"
        title="System Administration — Restricted"
        subtitle="Only authorised System Administrators may access global configuration and directory management."
      >
        <div className="max-w-xl bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-amber-800 font-semibold text-sm">
            <ShieldAlert className="w-5 h-5 text-amber-600" />
            <span>Administrator Privileges Required</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            You are currently signed in as <strong>{currentUser?.full_name}</strong> (
            <code className="font-mono">{currentUser?.role}</code>). You do not have permissions to access the System Administration console. Contact your system administrator if you require elevated access.
          </p>
          <Link
            href="/it"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            Return to IT Queue
          </Link>
        </div>
      </PortalShell>
    );
  }

  const activeItCount = itPersonnel.filter(
    (p) => p.account_status === 'active'
  ).length;
  const activeDeptCount = departments.filter((d) => d.is_active).length;
  const activeOrgCount = organizations.filter((o) => o.is_active).length;
  const totalAttachmentBytes = attachments.reduce((sum, a) => sum + (a.file_size || 0), 0);

  const adminModules = [
    {
      href: '/admin/personnel',
      title: 'IT Personnel Registration & Directory',
      description:
        'Register new IT specialists, edit designations & specialisations, or activate/deactivate personnel accounts.',
      stat: `${activeItCount} Active / ${itPersonnel.length} Total`,
      icon: UserCheck,
    },
    {
      href: '/admin/users',
      title: 'User, Role & Permission Management',
      description:
        'Manage employee accounts, assign roles (Employee, IT Support, IT Lead, Admin), and review RBAC permissions.',
      stat: `${allProfiles.length} Registered Accounts`,
      icon: UserCog,
    },
    ...(currentUser.role === 'admin'
      ? [
          {
            href: '/admin/organizations',
            title: 'Clients & Organizations',
            description:
              'Add, edit, or remove client and staff affiliation options (e.g., JoeHan Staff, UBA, Our FEPs, Fidelity) shown on the log form.',
            stat: `${activeOrgCount} Active Options`,
            icon: Briefcase,
          },
        ]
      : []),
    {
      href: '/admin/departments',
      title: 'Department Management',
      description:
        'Create and manage JoeHan corporate departments and organizational units.',
      stat: `${activeDeptCount} Active Departments`,
      icon: Building2,
    },
    {
      href: '/admin/categories',
      title: 'Ticket Categories & SLA Priorities',
      description:
        'Configure issue categories, default urgency levels, and target SLA hours.',
      stat: `${categories.length} Categories Configured`,
      icon: FolderKanban,
    },
    {
      href: '/admin/reports',
      title: 'Executive Reports & Analytics',
      description:
        'Analyze ticket volume by department, resolution rate, category trends, and IT personnel performance.',
      stat: `${tickets.length} Total Tickets Logged`,
      icon: BarChart3,
    },
    {
      href: '/admin/audit',
      title: 'Activity & Security Audit Logs',
      description:
        'Inspect the complete, chronological audit trail across tickets and administrative operations.',
      stat: `${activityLogs.length} Recorded Events`,
      icon: Activity,
    },
    ...(currentUser.role === 'admin'
      ? [
          {
            href: '/admin/cleanup',
            title: 'Storage & Old Log Cleanup',
            description:
              'Purge old attachments, resolved ticket logs, audit history, and orphaned upload files by date to reclaim space.',
            stat: `${attachments.length} Files · ${formatFileSize(totalAttachmentBytes)}`,
            icon: HardDrive,
          },
        ]
      : []),
    {
      href: '/admin/settings',
      title: 'System Settings & Help Desk Info',
      description:
        'Edit public IT Support Help Desk contact cards, global service desk policies, and attachment limits.',
      stat: 'Africa/Lagos (WAT)',
      icon: Sliders,
    },
  ];

  return (
    <PortalShell
      section="admin"
      title="System Administration & Governance"
      subtitle="Central administrative control over JoeHan IT personnel, employee roles, departments, categories, and audit logs."
    >
      <div className="space-y-8">
        {/* Modules Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 stagger-children">
          {adminModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.href}
                href={mod.href}
                className="bg-white border border-slate-200 hover:border-slate-400 rounded-lg p-5 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-slate-900 group-hover:text-emerald-400 text-slate-700 flex items-center justify-center transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-mono text-slate-500 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded">
                      {mod.stat}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {mod.description}
                  </p>
                </div>
                <div className="pt-4 mt-4 border-t border-slate-100 text-xs font-semibold text-slate-700 group-hover:text-emerald-700">
                  Open Module →
                </div>
              </Link>
            );
          })}
        </div>

        {/* Recent System & Administrative Audit Trail */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Recent System & Ticket Audit Log
              </h2>
              <p className="text-xs text-slate-500">
                Latest actions recorded across the JoeHan IT Service Desk.
              </p>
            </div>
            <Link
              href="/admin/audit"
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              View Full Audit Log →
            </Link>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {activityLogs.slice(0, 8).map((log) => (
              <div
                key={log.id}
                className="px-6 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div>
                  <span className="font-semibold text-slate-900">
                    {log.actor_name}
                  </span>{' '}
                  <span className="text-slate-600">— {log.description}</span>
                </div>
                <span className="font-mono text-xs text-slate-400 shrink-0">
                  {formatLagosDateTime(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </PortalShell>
  );
}

