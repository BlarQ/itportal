'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Edit3,
  PlusCircle,
  Trash2,
  X,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import {
  createDepartmentAction,
  deleteDepartmentAction,
  toggleDepartmentStatusAction,
  updateDepartmentAction,
} from '@/actions/admin';
import type { Department } from '@/types';

export default function AdminDepartmentsPage() {
  const { currentUser, departments, tickets, refreshWorkspace } =
    useWorkspace();

  // Create form state
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Edit modal state
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editIsActive, setEditIsActive] = useState(true);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState('');

  // Delete modal state
  const [deletingDept, setDeletingDept] = useState<Department | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Notification banner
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
        title="Department Management — Restricted"
      >
        <div className="max-w-xl bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <p className="text-xs text-slate-600">
            You do not have permission to manage departments.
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

    const res = await createDepartmentAction({ name, code, description });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Failed to create department.');
      return;
    }

    setName('');
    setCode('');
    setDescription('');
    await refreshWorkspace();
    setBanner({
      type: 'success',
      text: `Successfully created department "${name.trim()}".`,
    });
  }

  function openEditModal(dept: Department) {
    setEditingDept(dept);
    setEditName(dept.name);
    setEditCode(dept.code);
    setEditDescription(dept.description || '');
    setEditIsActive(dept.is_active);
    setEditError('');
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDept) return;

    setEditError('');
    setBanner(null);
    setEditSubmitting(true);

    const res = await updateDepartmentAction(editingDept.id, {
      name: editName,
      code: editCode,
      description: editDescription,
      is_active: editIsActive,
    });
    setEditSubmitting(false);

    if (!res.ok) {
      setEditError(res.error || 'Failed to update department.');
      return;
    }

    setEditingDept(null);
    await refreshWorkspace();
    setBanner({
      type: 'success',
      text: `Updated department "${editName.trim()}".`,
    });
  }

  async function handleDeleteConfirm() {
    if (!deletingDept) return;

    setDeleteError('');
    setBanner(null);
    setDeleteSubmitting(true);

    const res = await deleteDepartmentAction(deletingDept.id);
    setDeleteSubmitting(false);

    if (!res.ok) {
      setDeleteError(res.error || 'Failed to delete department.');
      return;
    }

    const deletedName = deletingDept.name;
    setDeletingDept(null);
    await refreshWorkspace();
    setBanner({
      type: 'success',
      text: `Deleted department "${deletedName}".`,
    });
  }

  return (
    <PortalShell
      section="admin"
      title="Corporate Department Management"
      subtitle="Manage JoeHan Network Marketing LTD organizational departments available across employee profiles and ticket routing."
    >
      {/* Banner */}
      {banner && (
        <div
          className={`mb-6 p-4 rounded-lg border text-xs flex items-center justify-between gap-3 ${banner.type === 'success'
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
        {/* Create Department Form */}
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 text-xs"
        >
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <PlusCircle className="w-4 h-4 text-emerald-700" />
            <span>Add Corporate Department</span>
          </h2>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Department Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Regional Distributor Training"
              className="w-full h-9 px-3 rounded-md border border-slate-300"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Short Code *
            </label>
            <input
              type="text"
              required
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g., RDT"
              className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono uppercase"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of department operations..."
              className="w-full p-2.5 rounded-md border border-slate-300"
            />
          </div>

          {error && <p className="text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition-colors"
          >
            {submitting ? 'Creating…' : 'Create Department'}
          </button>
        </form>

        {/* Department Directory List */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-900">
              Configured Departments ({departments.length})
            </h2>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {departments.map((dept) => {
              const deptTicketCount = tickets.filter(
                (t) => t.department_id === dept.id
              ).length;
              return (
                <div
                  key={dept.id}
                  className="p-5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 text-sm">
                        {dept.name}
                      </span>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-semibold">
                        {dept.code}
                      </span>
                    </div>
                    {dept.description && (
                      <p className="text-slate-500">{dept.description}</p>
                    )}
                    <div className="text-[11px] font-mono text-slate-400">
                      {deptTicketCount} ticket(s) submitted by this department
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleDepartmentStatusAction(dept.id);
                        await refreshWorkspace();
                      }}
                      className={`px-3 py-1 rounded border text-[11px] font-semibold transition-colors ${dept.is_active
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                        }`}
                    >
                      {dept.is_active ? 'Active' : 'Inactive'}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(dept)}
                      title="Edit Department"
                      className="p-1.5 rounded border border-slate-200 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 hover:border-emerald-200 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDeletingDept(dept);
                        setDeleteError('');
                      }}
                      title="Delete Department"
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

      {/* Edit Department Modal */}
      {editingDept && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Edit Department — {editingDept.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Update corporate department name, short code, and description.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDept(null)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdate} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Department Name *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Short Code *
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono uppercase"
                />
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
                  <option value="inactive">Inactive</option>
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
                  onClick={() => setEditingDept(null)}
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
      {deletingDept && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-red-600">
              <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Delete Department?
                </h3>
                <p className="text-xs text-slate-500">
                  {deletingDept.name} ({deletingDept.code})
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete this corporate department? Any staff or ticket records linked to this department will remain safe with their department designation unlinked.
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
                onClick={() => setDeletingDept(null)}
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
                {deleteSubmitting ? 'Deleting…' : 'Delete Department'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
