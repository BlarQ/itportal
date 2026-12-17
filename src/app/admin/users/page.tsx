'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Shield } from 'lucide-react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { RoleBadge } from '@/components/shared/badges';
import { updateUserRoleAndStatusAction } from '@/actions/admin';
import { getInitials } from '@/lib/utils';
import type { UserRole } from '@/types';
import { CustomSelect } from '@/components/shared/custom-select';

export default function AdminUserAndRoleManagementPage() {
  const {
    currentUser,
    allProfiles,
    departments,
    roles,
    permissions,
    refreshWorkspace,
  } = useWorkspace();

  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [banner, setBanner] = useState('');

  const isAuthorized = currentUser && ['admin', 'it_lead', 'it_support', 'it_specialist'].includes(currentUser.role);
  if (!isAuthorized) {
    return (
      <PortalShell
        section="admin"
        title="User & Role Management — Restricted"
        subtitle="Only System Administrators may assign roles or modify user account access."
      >
        <div className="max-w-xl bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <p className="text-xs text-slate-600">
            You do not have permission to manage user accounts and system roles.
          </p>
          <Link
            href="/it"
            className="inline-flex items-center px-4 py-2 rounded-md bg-slate-900 text-white text-xs font-semibold"
          >
            Return to IT Queue
          </Link>
        </div>
      </PortalShell>
    );
  }

  async function handleRoleOrStatusChange(
    userId: string,
    newRole: UserRole,
    isActive: boolean
  ) {
    setSavingUserId(userId);
    setBanner('');
    const res = await updateUserRoleAndStatusAction({
      userId,
      role: newRole,
      isActive,
    });
    setSavingUserId(null);

    if (res.ok) {
      await refreshWorkspace();
      setBanner(`Updated access permissions for ${res.user?.full_name}.`);
    }
  }

  return (
    <PortalShell
      section="admin"
      title="User, Role & Permission Management"
      subtitle="Configure role-based access control (RBAC), department assignments, and account status across JoeHan staff."
    >
      <div className="space-y-8">
        {banner && (
          <div className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{banner}</span>
          </div>
        )}

        {/* Users Table */}
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Registered Employee & IT Accounts ({allProfiles.length})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Staff Member</th>
                  <th className="py-3.5 px-4">Department</th>
                  <th className="py-3.5 px-4">Current Role</th>
                  <th className="py-3.5 px-4">Assign Role</th>
                  <th className="py-3.5 px-5 text-right">Account Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {allProfiles.map((user) => (
                  <tr key={user.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center shrink-0">
                          {getInitials(user.full_name)}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">
                            {user.full_name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {user.staff_id} · {user.email}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200">
                        IT Support
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <RoleBadge role={user.role} />
                    </td>

                    <td className="py-3.5 px-4">
                      <CustomSelect
                        disabled={savingUserId === user.id}
                        value={user.role}
                        onChange={(e) =>
                          void handleRoleOrStatusChange(
                            user.id,
                            e.target.value as UserRole,
                            user.is_active
                          )
                        }
                        className="h-8 px-2.5 rounded border border-slate-300 bg-white text-xs font-medium text-slate-800"
                      >
                        <option value="employee">Employee / Requester</option>
                        <option value="it_support">IT Support Specialist</option>
                        <option value="it_lead">IT Team Lead</option>
                        <option value="admin">System Administrator</option>
                      </CustomSelect>
                    </td>

                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        disabled={savingUserId === user.id}
                        onClick={() =>
                          void handleRoleOrStatusChange(
                            user.id,
                            user.role,
                            !user.is_active
                          )
                        }
                        className={`px-2.5 py-1 rounded border text-[11px] font-semibold ${user.is_active
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                      >
                        {user.is_active ? 'Active' : 'Suspended'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Roles & Permissions Reference Matrix */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 stagger-children">
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-700" />
              Defined System Roles ({roles.length})
            </h3>
            <div className="divide-y divide-slate-100 text-xs">
              {roles.map((r) => (
                <div key={r.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      {r.label}
                    </span>
                    <RoleBadge role={r.name} />
                  </div>
                  <p className="text-slate-500">{r.description}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Granular Security Permissions ({permissions.length})
            </h3>
            <div className="divide-y divide-slate-100 text-xs max-h-72 overflow-y-auto">
              {permissions.map((perm) => (
                <div
                  key={perm.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                >
                  <div>
                    <code className="font-mono font-semibold text-slate-800">
                      {perm.name}
                    </code>
                    <p className="text-[11px] text-slate-500">
                      {perm.description}
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                    {perm.module}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </PortalShell>
  );
}

