'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  FolderKanban,
  PlusCircle,
  Trash2,
  X,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { PriorityBadge } from '@/components/shared/badges';
import {
  createTicketCategoryAction,
  deleteTicketCategoryAction,
  toggleCategoryStatusAction,
  updateTicketCategoryAction,
} from '@/actions/admin';
import type { TicketCategory, TicketPriority } from '@/types';
import { CustomSelect } from '@/components/shared/custom-select';

export default function AdminCategoriesPage() {
  const { currentUser, categories, tickets, refreshWorkspace } =
    useWorkspace();

  // Create form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [defaultPriority, setDefaultPriority] =
    useState<TicketPriority>('medium');
  const [slaHours, setSlaHours] = useState(24);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Edit modal state
  const [editingCat, setEditingCat] = useState<TicketCategory | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPriority, setEditPriority] = useState<TicketPriority>('medium');
  const [editSlaHours, setEditSlaHours] = useState(24);
  const [editIsActive, setEditIsActive] = useState(true);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState('');

  // Delete modal state
  const [deletingCat, setDeletingCat] = useState<TicketCategory | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Banner notification
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const isAuthorized =
    currentUser &&
    ['admin', 'it_lead', 'it_support', 'it_specialist'].includes(
      currentUser.role
    );

  if (!isAuthorized) {
    return (
      <PortalShell
        section="admin"
        title="Categories & Priorities — Restricted"
      >
        <div className="max-w-xl bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <p className="text-xs text-slate-600">
            You do not have permission to manage categories and priorities.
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

    const res = await createTicketCategoryAction({
      name,
      description,
      default_priority: defaultPriority,
      sla_hours: slaHours,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Could not create category.');
      return;
    }

    setName('');
    setDescription('');
    await refreshWorkspace();
    setBanner({
      type: 'success',
      text: `Successfully created category "${name.trim()}".`,
    });
  }

  function openEditModal(cat: TicketCategory) {
    setEditingCat(cat);
    setEditName(cat.name);
    setEditDescription(cat.description || '');
    setEditPriority(cat.default_priority);
    setEditSlaHours(cat.sla_hours);
    setEditIsActive(cat.is_active);
    setEditError('');
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCat) return;

    setEditError('');
    setBanner(null);
    setEditSubmitting(true);

    const res = await updateTicketCategoryAction(editingCat.id, {
      name: editName,
      description: editDescription,
      default_priority: editPriority,
      sla_hours: editSlaHours,
      is_active: editIsActive,
    });
    setEditSubmitting(false);

    if (!res.ok) {
      setEditError(res.error || 'Failed to update category.');
      return;
    }

    setEditingCat(null);
    await refreshWorkspace();
    setBanner({
      type: 'success',
      text: `Updated category "${editName.trim()}".`,
    });
  }

  async function handleDeleteConfirm() {
    if (!deletingCat) return;

    setDeleteError('');
    setBanner(null);
    setDeleteSubmitting(true);

    const res = await deleteTicketCategoryAction(deletingCat.id);
    setDeleteSubmitting(false);

    if (!res.ok) {
      setDeleteError(res.error || 'Failed to delete category.');
      return;
    }

    const deletedName = deletingCat.name;
    setDeletingCat(null);
    await refreshWorkspace();
    setBanner({
      type: 'success',
      text: `Deleted category "${deletedName}".`,
    });
  }

  return (
    <PortalShell
      section="admin"
      title="Ticket Categories & SLA Priority Rules"
      subtitle="Configure the issue categories, default urgency levels, and target SLA hours used across the JoeHan IT Service Desk."
    >
      {/* Banner */}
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
            <span className="font-medium">{banner.text}</span>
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
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 text-xs"
        >
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <PlusCircle className="w-4 h-4 text-emerald-700" />
            <span>Add Issue Category</span>
          </h2>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Category Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., VoIP & Conferencing"
              className="w-full h-9 px-3 rounded-md border border-slate-300"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Default Priority
              </label>
              <CustomSelect
                value={defaultPriority}
                onChange={(e) =>
                  setDefaultPriority(e.target.value as TicketPriority)
                }
                className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </CustomSelect>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Target SLA (Hours)
              </label>
              <input
                type="number"
                min={1}
                max={168}
                value={slaHours}
                onChange={(e) => setSlaHours(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Guidance shown to employees selecting this category..."
              className="w-full p-2.5 rounded-md border border-slate-300"
            />
          </div>

          {error && <p className="text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition-colors"
          >
            {submitting ? 'Adding…' : 'Add Category'}
          </button>
        </form>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-900">
              Configured Categories ({categories.length})
            </h2>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {categories.map((cat) => {
              const count = tickets.filter(
                (t) => t.category_id === cat.id
              ).length;
              return (
                <div
                  key={cat.id}
                  className="p-5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900 text-sm">
                        {cat.name}
                      </span>
                      <PriorityBadge priority={cat.default_priority} size="xs" />
                      <span className="font-mono text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        SLA: {cat.sla_hours}h
                      </span>
                    </div>
                    {cat.description && (
                      <p className="text-slate-500">{cat.description}</p>
                    )}
                    <div className="text-[11px] font-mono text-slate-400">
                      {count} ticket(s) logged under this category
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleCategoryStatusAction(cat.id);
                        await refreshWorkspace();
                      }}
                      className={`px-3 py-1 rounded border text-[11px] font-semibold transition-colors ${
                        cat.is_active
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      {cat.is_active ? 'Active' : 'Disabled'}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(cat)}
                      title="Edit Category"
                      className="p-1.5 rounded border border-slate-200 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 hover:border-emerald-200 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDeletingCat(cat);
                        setDeleteError('');
                      }}
                      title="Delete Category"
                      className="p-1.5 rounded border border-slate-200 text-slate-600 hover:text-red-700 hover:bg-red-50 hover:border-red-200 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Edit Category Modal */}
      {editingCat && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Edit Category — {editingCat.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Update issue category name, default SLA urgency, and guidance.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdate} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Default Priority
                  </label>
                  <CustomSelect
                    value={editPriority}
                    onChange={(e) =>
                      setEditPriority(e.target.value as TicketPriority)
                    }
                    className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </CustomSelect>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Target SLA (Hours)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={editSlaHours}
                    onChange={(e) => setEditSlaHours(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full p-2.5 rounded-md border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Status
                </label>
                <select
                  value={editIsActive ? 'active' : 'inactive'}
                  onChange={(e) => setEditIsActive(e.target.value === 'active')}
                  className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Disabled</option>
                </select>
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
                  onClick={() => setEditingCat(null)}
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
      )}

      {/* Delete Confirmation Modal */}
      {deletingCat && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-red-600">
              <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Delete Category?
                </h3>
                <p className="text-xs text-slate-500">
                  {deletingCat.name}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete this ticket category? Categories with existing submitted tickets cannot be deleted to maintain reporting and audit integrity (they can be disabled instead).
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
                onClick={() => setDeletingCat(null)}
                className="px-4 py-2 rounded-md border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteSubmitting}
                onClick={handleDeleteConfirm}
                className="px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-sm transition-colors"
              >
                {deleteSubmitting ? 'Deleting…' : 'Delete Category'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
