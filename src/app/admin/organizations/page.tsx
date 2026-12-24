'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Edit3,
  PlusCircle,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { CustomSelect } from '@/components/shared/custom-select';
import {
  createOrganizationAction,
  deleteOrganizationAction,
  toggleOrganizationStatusAction,
  updateOrganizationAction,
} from '@/actions/admin';
import type { Organization, OrganizationKind } from '@/types';

export default function AdminOrganizationsPage() {
  const { currentUser, organizations, tickets, refreshWorkspace } = useWorkspace();

  // Create form state
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [kind, setKind] = useState<OrganizationKind>('client');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Edit modal state
  const [editingOrg, setEditingOrg] = useState<Organization | null>(null);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editKind, setEditKind] = useState<OrganizationKind>('client');
  const [editDescription, setEditDescription] = useState('');
  const [editIsActive, setEditIsActive] = useState(true);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState('');

  // Delete modal state
  const [deletingOrg, setDeletingOrg] = useState<Organization | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Notification banner
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const isAuthorized = currentUser && currentUser.role === 'admin';

  if (!isAuthorized) {
    return (
      <PortalShell
        section="admin"
        title="Clients & Organizations — Restricted"
        subtitle="Only System Administrators may add, edit, or remove client and staff affiliation options."
      >
        <div className="max-w-xl bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2 text-amber-800 font-semibold text-sm">
            <ShieldAlert className="w-5 h-5 text-amber-600" />
            <span>Administrator Privileges Required</span>
          </div>
          <p className="text-xs font-normal text-slate-600 leading-relaxed">
            You do not have permission to modify Clients &amp; Organizations. Contact your System
            Administrator to add or remove client options.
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

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBanner(null);
    setSubmitting(true);

    const res = await createOrganizationAction({
      name,
      code,
      kind,
      description,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Failed to add option.');
      return;
    }

    const addedName = name.trim();
    setName('');
    setCode('');
    setCodeManuallyEdited(false);
    setKind('client');
    setDescription('');
    await refreshWorkspace();
    setBanner({
      type: 'success',
      text: `Added "${addedName}" — it is now selectable on the issue logging form.`,
    });
  }

  function openEditModal(org: Organization) {
    setEditingOrg(org);
    setEditName(org.name);
    setEditCode(org.code);
    setEditKind(org.kind);
    setEditDescription(org.description || '');
    setEditIsActive(org.is_active);
    setEditError('');
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editingOrg) return;

    setEditError('');
    setBanner(null);
    setEditSubmitting(true);

    const res = await updateOrganizationAction(editingOrg.id, {
      name: editName,
      code: editCode,
      kind: editKind,
      description: editDescription,
      is_active: editIsActive,
    });
    setEditSubmitting(false);

    if (!res.ok) {
      setEditError(res.error || 'Failed to update option.');
      return;
    }

    const updatedName = editName.trim();
    setEditingOrg(null);
    await refreshWorkspace();
    setBanner({
      type: 'success',
      text: `Updated "${updatedName}".`,
    });
  }

  async function handleToggle(org: Organization) {
    setBanner(null);
    const res = await toggleOrganizationStatusAction(org.id);
    if (!res.ok) {
      setBanner({ type: 'error', text: res.error || 'Could not update status.' });
      return;
    }
    await refreshWorkspace();
    setBanner({
      type: 'success',
      text: `"${org.name}" is now ${org.is_active ? 'Inactive (hidden from form)' : 'Active (visible on form)'}.`,
    });
  }

  async function handleDeleteConfirm() {
    if (!deletingOrg) return;

    setDeleteError('');
    setBanner(null);
    setDeleteSubmitting(true);

    const res = await deleteOrganizationAction(deletingOrg.id);
    setDeleteSubmitting(false);

    if (!res.ok) {
      setDeleteError(res.error || 'Failed to remove option.');
      return;
    }

    const deletedName = deletingOrg.name;
    setDeletingOrg(null);
    await refreshWorkspace();
    setBanner({
      type: 'success',
      text: `Removed "${deletedName}" from the selectable options list.`,
    });
  }

  const editModal = editingOrg ? (
    <div
      className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => !editSubmitting && setEditingOrg(null)}
    >
      <div
        className="bg-white rounded-xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Edit Option — {editingOrg.name}
            </h3>
            <p className="text-xs font-normal text-slate-500">
              Update client or staff affiliation name, short code, type, and visibility.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditingOrg(null)}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleUpdate} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Organization / Client Name *
            </label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Short Code *
              </label>
              <input
                type="text"
                required
                maxLength={16}
                value={editCode}
                onChange={(e) => setEditCode(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono uppercase text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Type</label>
              <CustomSelect
                value={editKind}
                onChange={(e) => setEditKind(e.target.value as OrganizationKind)}
                className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs text-slate-900"
              >
                <option value="client">Client / Partner</option>
                <option value="internal">Internal Staff</option>
              </CustomSelect>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              className="w-full p-2.5 rounded-md border border-slate-300 text-xs text-slate-900"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Status</label>
            <CustomSelect
              value={editIsActive ? 'active' : 'inactive'}
              onChange={(e) => setEditIsActive(e.target.value === 'active')}
              className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs text-slate-900"
            >
              <option value="active">Active (Selectable on Log Form)</option>
              <option value="inactive">Inactive (Hidden from Log Form)</option>
            </CustomSelect>
          </div>

          {editError && (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{editError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setEditingOrg(null)}
              className="px-4 py-2 rounded-md border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editSubmitting}
              className="px-4 py-2 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-semibold shadow-sm transition-colors"
            >
              {editSubmitting ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  const deleteModal = deletingOrg ? (
    <div
      className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => !deleteSubmitting && setDeletingOrg(null)}
    >
      <div
        className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 text-red-600">
          <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center shrink-0">
            <Trash2 className="w-5 h-5 text-red-600" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Remove Client / Organization?
            </h3>
            <p className="text-xs font-normal text-slate-500">
              {deletingOrg.name} ({deletingOrg.code})
            </p>
          </div>
        </div>

        <p className="text-xs font-normal text-slate-600 leading-relaxed">
          Removing this option will immediately take it off the public issue logging form. Any
          historical logs previously submitted under <strong>{deletingOrg.name}</strong> will keep
          their recorded label safely intact.
        </p>

        {deleteError && (
          <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{deleteError}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={deleteSubmitting}
            onClick={() => setDeletingOrg(null)}
            className="px-4 py-2 rounded-md border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleteSubmitting}
            onClick={() => void handleDeleteConfirm()}
            className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-sm transition-colors"
          >
            {deleteSubmitting ? 'Removing…' : 'Remove Option'}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <PortalShell
      section="admin"
      title="Clients & Organizations Management"
      subtitle="Configure the client and internal staff affiliations (e.g., JoeHan Staff, UBA, Our FEPs, Fidelity) selectable when logging an issue."
    >
      {banner && (
        <div
          className={`mb-6 p-4 rounded-lg border text-xs flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span className="font-normal">{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start stagger-children">
        {/* Add Option Form */}
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 text-xs"
        >
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <PlusCircle className="w-4 h-4 text-emerald-700" />
            <span>Add Client / Organization</span>
          </h2>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                const val = e.target.value;
                setName(val);
                if (!codeManuallyEdited) {
                  const suggested = val
                    .trim()
                    .replace(/[^a-zA-Z0-9]+/g, '-')
                    .replace(/^-|-$/g, '')
                    .toUpperCase()
                    .slice(0, 12);
                  setCode(suggested);
                }
              }}
              placeholder="e.g., Access Bank, Zenith, Our FEPs"
              className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Short Code *
              </label>
              <input
                type="text"
                required
                maxLength={16}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setCodeManuallyEdited(true);
                }}
                placeholder="e.g., ACCESS"
                className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono uppercase text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Affiliation Type
              </label>
              <CustomSelect
                value={kind}
                onChange={(e) => setKind(e.target.value as OrganizationKind)}
                className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs text-slate-900"
              >
                <option value="client">Client / Partner</option>
                <option value="internal">Internal Staff</option>
              </CustomSelect>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Description (Optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief note about this client or staff group..."
              className="w-full p-2.5 rounded-md border border-slate-300 text-xs text-slate-900"
            />
          </div>

          {error && <p className="text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Adding…' : 'Add Option'}
          </button>
        </form>

        {/* Configured Options List */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-900">
                Configured Options ({organizations.length})
              </h2>
            </div>
            <span className="text-xs font-normal text-slate-500">
              Active options appear immediately on the public log form
            </span>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {organizations.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                No clients or organizations configured yet. Add one using the form on the left.
              </div>
            ) : (
              organizations.map((org) => {
                const orgTicketCount = tickets.filter(
                  (t) =>
                    t.organization_id === org.id ||
                    (!t.organization_id &&
                      t.organization_name?.toLowerCase() === org.name.toLowerCase())
                ).length;

                return (
                  <div
                    key={org.id}
                    className="p-5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 text-sm">
                          {org.name}
                        </span>
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-semibold">
                          {org.code}
                        </span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded border font-semibold ${
                            org.kind === 'internal'
                              ? 'bg-sky-50 text-sky-800 border-sky-200'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          {org.kind === 'internal' ? 'Internal Staff' : 'Client'}
                        </span>
                      </div>
                      {org.description && (
                        <p className="text-slate-500 font-normal">{org.description}</p>
                      )}
                      <div className="text-xs font-mono text-slate-400">
                        {orgTicketCount} log(s) submitted under this option
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggle(org)}
                        className={`px-3 py-1 rounded border text-xs font-semibold transition-colors cursor-pointer ${
                          org.is_active
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                        }`}
                      >
                        {org.is_active ? 'Active' : 'Inactive'}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(org)}
                        title="Edit option"
                        className="p-1.5 rounded border border-slate-200 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 hover:border-emerald-200 transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDeletingOrg(org);
                          setDeleteError('');
                        }}
                        title="Remove option"
                        className="p-1.5 rounded border border-slate-200 text-slate-600 hover:text-red-700 hover:bg-red-50 hover:border-red-200 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {editModal && typeof document !== 'undefined'
        ? createPortal(editModal, document.body)
        : null}
      {deleteModal && typeof document !== 'undefined'
        ? createPortal(deleteModal, document.body)
        : null}
    </PortalShell>
  );
}
