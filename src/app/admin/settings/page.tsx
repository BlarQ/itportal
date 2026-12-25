'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  HardDrive,
  Headphones,
  Mail,
  Plus,
  Save,
  Scale,
  Sliders,
  Trash2,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import {
  updateHelpDeskConfigAction,
  updateSystemSettingAction,
} from '@/actions/admin';
import {
  HELP_DESK_SETTING_KEY,
  parseHelpDeskConfigFromSettings,
} from '@/lib/help-desk';
import {
  IP_AUTHOR_EMAIL,
  IP_AUTHOR_LINKEDIN,
  IP_AUTHOR_MAILTO,
  IP_AUTHOR_NAME,
  IP_BENEFICIARY_LEGAL,
  IP_LEGAL_PATH,
  IP_SUMMARY_DECLARATION,
  IP_TRADEMARK_SEPARATION,
  getCopyrightLine,
} from '@/lib/ip-notice';
import { formatLagosDateTime } from '@/lib/utils';
import type { HelpDeskConfig, HelpDeskContact } from '@/types';

export default function AdminSystemSettingsPage() {
  const { currentUser, systemSettings, refreshWorkspace } = useWorkspace();
  const [savedKey, setSavedKey] = useState<string | null>(null);

  // Help Desk editor state (uses saved settings until modified)
  const savedHelpDesk = useMemo(
    () => parseHelpDeskConfigFromSettings(systemSettings),
    [systemSettings]
  );
  const [draftHelpDesk, setDraftHelpDesk] = useState<HelpDeskConfig | null>(null);
  const [savingHelpDesk, setSavingHelpDesk] = useState(false);
  const [helpDeskFeedback, setHelpDeskFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const activeHelpDesk = draftHelpDesk ?? savedHelpDesk;
  const visibleSystemSettings = useMemo(
    () => systemSettings.filter((s) => s.key !== HELP_DESK_SETTING_KEY),
    [systemSettings]
  );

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

  function updateDraft(updater: (prev: HelpDeskConfig) => HelpDeskConfig) {
    setHelpDeskFeedback(null);
    setDraftHelpDesk((prev) => updater(prev ?? savedHelpDesk));
  }

  function updateContact(
    index: number,
    field: keyof Omit<HelpDeskContact, 'id'>,
    value: string
  ) {
    updateDraft((prev) => ({
      ...prev,
      contacts: prev.contacts.map((c, i) =>
        i === index ? { ...c, [field]: value } : c
      ),
    }));
  }

  function handleAddContact() {
    updateDraft((prev) => ({
      ...prev,
      contacts: [
        ...prev.contacts,
        {
          id: `hd-${Date.now()}`,
          name: '',
          position: '',
          hotline: '',
          email: '',
        },
      ],
    }));
  }

  function handleRemoveContact(index: number) {
    updateDraft((prev) => {
      if (prev.contacts.length <= 1) return prev;
      return {
        ...prev,
        contacts: prev.contacts.filter((_, i) => i !== index),
      };
    });
  }

  function handleMoveContact(index: number, direction: -1 | 1) {
    updateDraft((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.contacts.length) return prev;
      const next = [...prev.contacts];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, contacts: next };
    });
  }

  async function handleSaveHelpDesk(e: React.FormEvent) {
    e.preventDefault();
    setSavingHelpDesk(true);
    setHelpDeskFeedback(null);
    try {
      const res = await updateHelpDeskConfigAction(activeHelpDesk);
      if (!res.ok) {
        setHelpDeskFeedback({
          type: 'error',
          message: res.error || 'Failed to save Help Desk details.',
        });
        return;
      }
      await refreshWorkspace();
      setDraftHelpDesk(null);
      setHelpDeskFeedback({
        type: 'success',
        message: 'Public IT Support Help Desk details saved and live on the Help tab.',
      });
    } finally {
      setSavingHelpDesk(false);
    }
  }

  return (
    <PortalShell
      section="admin"
      title="System Settings & Operational Policies"
      subtitle="Manage public IT Support Help Desk contact details, ticket configuration parameters, and storage policies."
    >
      {/* IT Support Help Desk Contact Information Editor (Public Help Tab) */}
      <form
        onSubmit={handleSaveHelpDesk}
        className="max-w-3xl bg-white border border-slate-200 rounded-lg divide-y divide-slate-200"
      >
        <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Headphones className="w-4 h-4 text-[#0284c7]" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                IT Support Help Desk Contacts (Public Help Tab)
              </h2>
              <p className="text-xs font-normal text-slate-500">
                Edit the heading, emergency note, and contact cards displayed when users click the
                Help tab on the main portal.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAddContact}
            disabled={activeHelpDesk.contacts.length >= 10}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Contact</span>
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs">
          {helpDeskFeedback && (
            <div
              className={`p-3 rounded-lg border flex items-center gap-2 ${
                helpDeskFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {helpDeskFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span className="font-semibold">{helpDeskFeedback.message}</span>
            </div>
          )}

          {/* Heading & Intro */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Section Heading *
              </label>
              <input
                type="text"
                required
                value={activeHelpDesk.title}
                onChange={(e) =>
                  updateDraft((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="e.g. IT Support Help Desk"
                className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-900 focus:border-[#0284c7] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Emergency Intro Note *
              </label>
              <input
                type="text"
                required
                value={activeHelpDesk.subtitle}
                onChange={(e) =>
                  updateDraft((prev) => ({ ...prev, subtitle: e.target.value }))
                }
                placeholder="e.g. For urgent network or server emergencies, contact central IT:"
                className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-900 focus:border-[#0284c7] outline-none"
              />
            </div>
          </div>

          {/* Contact Cards */}
          <div className="space-y-3">
            {activeHelpDesk.contacts.map((contact, idx) => (
              <div
                key={contact.id}
                className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                  <span className="text-xs font-semibold text-slate-800">
                    Contact #{idx + 1}
                    {contact.name ? ` — ${contact.name}` : ''}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveContact(idx, -1)}
                      title="Move up"
                      aria-label="Move contact up"
                      className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === activeHelpDesk.contacts.length - 1}
                      onClick={() => handleMoveContact(idx, 1)}
                      title="Move down"
                      aria-label="Move contact down"
                      className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={activeHelpDesk.contacts.length <= 1}
                      onClick={() => handleRemoveContact(idx)}
                      title="Remove contact"
                      aria-label="Remove contact"
                      className="p-1 rounded border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-700 disabled:opacity-35 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={contact.name}
                      onChange={(e) => updateContact(idx, 'name', e.target.value)}
                      placeholder="e.g. Engr. Ebere Emelike"
                      className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs text-slate-900 focus:border-[#0284c7] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Position / Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={contact.position}
                      onChange={(e) => updateContact(idx, 'position', e.target.value)}
                      placeholder="e.g. IT Team Lead"
                      className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs text-slate-900 focus:border-[#0284c7] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Hotline *{' '}
                      <span className="font-normal text-slate-400">
                        (separate multiple with /)
                      </span>
                    </label>
                    <input
                      type="text"
                      required
                      value={contact.hotline}
                      onChange={(e) => updateContact(idx, 'hotline', e.target.value)}
                      placeholder="e.g. +234 803 409 3347"
                      className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white font-mono text-xs text-slate-900 focus:border-[#0284c7] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Official Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={contact.email}
                      onChange={(e) => updateContact(idx, 'email', e.target.value)}
                      placeholder="e.g. name@joehanmarketing.org"
                      className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs text-slate-900 focus:border-[#0284c7] outline-none"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            {draftHelpDesk && (
              <button
                type="button"
                disabled={savingHelpDesk}
                onClick={() => {
                  setDraftHelpDesk(null);
                  setHelpDeskFeedback(null);
                }}
                className="px-3.5 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Discard Unsaved Changes
              </button>
            )}
            <button
              type="submit"
              disabled={savingHelpDesk}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingHelpDesk ? 'Saving…' : 'Save Help Desk Info'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Platform Configuration Parameters */}
      <div className="mt-6 max-w-3xl bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-6 py-4 flex items-center gap-2">
          <Sliders className="w-4 h-4 text-slate-500" />
          <h2 className="text-sm font-semibold text-slate-900">
            Platform Configuration Parameters
          </h2>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {visibleSystemSettings.map((setting) => {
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
                      className={`px-3.5 py-1.5 rounded border font-semibold ${
                        setting.value
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-slate-100 text-slate-700 border-slate-300'
                      }`}
                    >
                      {setting.value ? 'Enabled' : 'Disabled'}
                    </button>
                  ) : isNumber ? (
                    <input
                      type="number"
                      defaultValue={
                        Number.isFinite(Number(setting.value))
                          ? Number(setting.value)
                          : 0
                      }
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
              <a
                href={IP_AUTHOR_LINKEDIN}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-0.5 inline-block font-semibold text-slate-900 hover:text-[#0284c7] hover:underline underline-offset-2 transition-colors"
                title={`View ${IP_AUTHOR_NAME} on LinkedIn`}
              >
                {IP_AUTHOR_NAME}
              </a>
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
