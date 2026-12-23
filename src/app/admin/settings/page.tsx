'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, HardDrive, Mail, Scale, Sliders } from 'lucide-react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { updateSystemSettingAction } from '@/actions/admin';
import {
  IP_AUTHOR_EMAIL,
  IP_AUTHOR_MAILTO,
  IP_AUTHOR_NAME,
  IP_BENEFICIARY_LEGAL,
  IP_LEGAL_PATH,
  IP_SUMMARY_DECLARATION,
  IP_TRADEMARK_SEPARATION,
  getCopyrightLine,
} from '@/lib/ip-notice';
import { formatLagosDateTime } from '@/lib/utils';

export default function AdminSystemSettingsPage() {
  const { currentUser, systemSettings, refreshWorkspace } =
    useWorkspace();
  const [savedKey, setSavedKey] = useState<string | null>(null);

  const isAuthorized = currentUser && currentUser.role === 'admin';
  if (!isAuthorized) {
    return (
      <PortalShell section="admin" title="System Settings — Restricted">
        <div className="max-w-xl bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <p className="text-xs text-slate-600">
            You do not have permission to modify system settings.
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

  async function handleUpdateSetting(
    key: string,
    newValue: string | number | boolean
  ) {
    setSavedKey(null);
    const res = await updateSystemSettingAction({ key, value: newValue });
    if (res.ok) {
      await refreshWorkspace();
      setSavedKey(key);
    }
  }

  return (
    <PortalShell
      section="admin"
      title="System Settings & Operational Policies"
      subtitle="Global configuration for ticket reference ID generation, auto-assignment rules, and upload limits."
    >
      <div className="max-w-3xl bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-6 py-4 flex items-center gap-2">
          <Sliders className="w-4 h-4 text-slate-500" />
          <h2 className="text-sm font-semibold text-slate-900">
            Platform Configuration Parameters
          </h2>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {systemSettings.map((setting) => {
            const isBoolean = typeof setting.value === 'boolean';
            const isNumber = typeof setting.value === 'number';
            const isImmutable =
              setting.key === 'reference_timezone' ||
              setting.key === 'organization_name';

            return (
              <div
                key={setting.id}
                className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <code className="font-mono font-semibold text-slate-900">
                      {setting.key}
                    </code>
                    {savedKey === setting.key && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3 h-3" />
                        Saved
                      </span>
                    )}
                  </div>
                  <p className="text-slate-500">{setting.description}</p>
                  <div className="text-xs font-mono text-slate-400">
                    Updated {formatLagosDateTime(setting.updated_at)}
                  </div>
                </div>

                <div className="shrink-0">
                  {isImmutable ? (
                    <span className="font-mono font-semibold px-3 py-1.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
                      {String(setting.value)}
                    </span>
                  ) : isBoolean ? (
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdateSetting(setting.key, !setting.value)
                      }
                      className={`px-3.5 py-1.5 rounded border font-semibold ${setting.value
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-slate-100 text-slate-700 border-slate-300'
                        }`}
                    >
                      {setting.value ? 'Enabled' : 'Disabled'}
                    </button>
                  ) : isNumber ? (
                    <input
                      type="number"
                      defaultValue={Number.isFinite(Number(setting.value)) ? Number(setting.value) : 0}
                      onBlur={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val)) {
                          void handleUpdateSetting(setting.key, val);
                        }
                      }}
                      className="w-24 h-9 px-3 rounded border border-slate-300 font-mono text-right"
                    />
                  ) : (
                    <input
                      type="text"
                      defaultValue={String(setting.value ?? '')}
                      onBlur={(e) =>
                        void handleUpdateSetting(setting.key, e.target.value.trim())
                      }
                      className="w-56 sm:w-72 h-9 px-3 rounded border border-slate-300 font-sans text-xs focus:border-[#0284c7] outline-none"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Database & Attachment Storage Cleanup Shortcut */}
      <div className="mt-6 max-w-3xl bg-white border border-slate-200 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <HardDrive className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900">
              Database &amp; Attachment Storage Cleanup
            </h2>
            <p className="text-xs font-normal text-slate-500 leading-relaxed">
              Reclaim database and upload storage by purging old attachments, resolved ticket logs,
              and audit records by date selection.
            </p>
          </div>
        </div>
        <Link
          href="/admin/cleanup"
          className="shrink-0 inline-flex items-center justify-center px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
        >
          Open Storage Cleanup →
        </Link>
      </div>

      {/* Immutable Platform Authorship & Intellectual Property Governance Notice */}
      <div className="mt-6 max-w-3xl bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#0284c7]" />
            <h2 className="text-sm font-semibold text-slate-900">
              Platform Authorship &amp; Intellectual Property
            </h2>
          </div>
          <span className="text-xs font-mono font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
            Immutable
          </span>
        </div>

        <div className="p-6 space-y-3 text-xs text-slate-600 leading-relaxed">
          <p>{IP_SUMMARY_DECLARATION}</p>
          <p className="text-slate-500">{IP_TRADEMARK_SEPARATION}</p>

          <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Author &amp; IP Holder
              </span>
              <span className="mt-0.5 block font-semibold text-slate-900">{IP_AUTHOR_NAME}</span>
              <a
                href={IP_AUTHOR_MAILTO}
                className="mt-1 inline-flex items-center gap-1 text-xs font-normal text-[#0284c7] hover:text-[#0f2d59] hover:underline break-all"
              >
                <Mail className="w-3 h-3 shrink-0" />
                <span>{IP_AUTHOR_EMAIL}</span>
              </a>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Permitted Internal User
              </span>
              <span className="mt-0.5 block font-semibold text-slate-900">{IP_BENEFICIARY_LEGAL}</span>
              <span className="mt-1 block text-xs text-slate-500">
                Permitted for internal use only · Not transferable to JoeHan
              </span>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 text-xs">
            <span className="font-normal text-slate-700">{getCopyrightLine()}</span>
            <Link
              href={IP_LEGAL_PATH}
              className="font-semibold text-[#0284c7] hover:text-[#0f2d59] hover:underline"
            >
              Read Full IP &amp; License Notice →
            </Link>
          </div>
        </div>
      </div>
    </PortalShell>
  );
}

