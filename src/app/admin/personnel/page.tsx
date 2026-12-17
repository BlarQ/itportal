'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Power,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { PersonnelStatusBadge } from '@/components/shared/badges';
import {
  deleteITPersonnelAction,
  registerITPersonnelAction,
  toggleITPersonnelStatusAction,
  updateITPersonnelAction,
} from '@/actions/admin';
import { getInitials } from '@/lib/utils';
import type { ITPersonnel, PersonnelAccountStatus } from '@/types';
import { CustomSelect } from '@/components/shared/custom-select';

export default function AdminITPersonnelManagementPage() {
  const { currentUser, itPersonnel, refreshWorkspace } =
    useWorkspace();

  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ITPersonnel | null>(null);

  const [fullName, setFullName] = useState('');
  const [staffId, setStaffId] = useState('');
  const [email, setEmail] = useState('');
  const [departmentUnit, setDepartmentUnit] = useState(
    'Network & Core Infrastructure'
  );
  const [designation, setDesignation] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [specialisation, setSpecialisation] = useState('');
  const [accountStatus, setAccountStatus] =
    useState<PersonnelAccountStatus>('active');
  const [role, setRole] = useState<'it_support' | 'it_lead'>('it_support');

  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const isAuthorized = currentUser && ['admin', 'it_lead', 'it_support', 'it_specialist'].includes(currentUser.role);
  if (!isAuthorized) {
    return (
      <PortalShell
        section="admin"
        title="IT Personnel Directory Management — Restricted"
        subtitle="Only authorised administrators may register, edit, deactivate, or remove IT personnel."
      >
        <div className="max-w-xl bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <p className="text-xs text-slate-600">
            You do not have permission to manage the Registered IT Personnel Directory.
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

  function openNewModal() {
    setEditingRecord(null);
    setFullName('');
    setStaffId(`JH-IT-00${itPersonnel.length + 1}`);
    setEmail('');
    setDepartmentUnit('End-User Computing & Support Desk');
    setDesignation('');
    setContactPhone('+234 803 ');
    setSpecialisation('');
    setAccountStatus('active');
    setRole('it_support');
    setShowRegisterForm(true);
  }

  function openEditModal(record: ITPersonnel) {
    setEditingRecord(record);
    setFullName(record.full_name);
    setStaffId(record.staff_id);
    setEmail(record.email);
    setDepartmentUnit(record.department_unit);
    setDesignation(record.designation);
    setContactPhone(record.contact_phone || '');
    setSpecialisation(record.specialisation);
    setAccountStatus(record.account_status);
    setShowRegisterForm(true);
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setBanner(null);

    if (editingRecord) {
      const res = await updateITPersonnelAction(editingRecord.id, {
        full_name: fullName,
        staff_id: staffId,
        email,
        department_unit: departmentUnit,
        designation,
        contact_phone: contactPhone,
        specialisation,
        account_status: accountStatus,
      });
      setSubmitting(false);

      if (!res.ok) {
        setBanner({ type: 'error', text: res.error || 'Update failed.' });
        return;
      }

      setShowRegisterForm(false);
      setEditingRecord(null);
      await refreshWorkspace();
      setBanner({
        type: 'success',
        text: `Updated IT personnel profile for ${fullName}.`,
      });
    } else {
      const res = await registerITPersonnelAction({
        full_name: fullName,
        staff_id: staffId,
        email,
        department_unit: departmentUnit,
        designation,
        contact_phone: contactPhone,
        specialisation,
        account_status: accountStatus,
        role,
      });
      setSubmitting(false);

      if (!res.ok) {
        setBanner({ type: 'error', text: res.error || 'Registration failed.' });
        return;
      }

      setShowRegisterForm(false);
      await refreshWorkspace();
      setBanner({
        type: 'success',
        text: `Registered ${fullName} (${staffId}) into the IT Personnel Directory.`,
      });
    }
  }

  async function handleToggleStatus(record: ITPersonnel) {
    const res = await toggleITPersonnelStatusAction(record.id);
    if (res.ok) {
      await refreshWorkspace();
      setBanner({
        type: 'success',
        text: `${record.full_name} is now marked as ${record.account_status === 'active' ? 'Inactive' : 'Active'
          }.`,
      });
    }
  }

  async function handleRemove(record: ITPersonnel) {
    const res = await deleteITPersonnelAction(record.id);
    if (res.ok) {
      await refreshWorkspace();
      setBanner({
        type: 'success',
        text: `Removed ${record.full_name} (${record.staff_id}) from the directory.`,
      });
    }
  }

  return (
    <PortalShell
      section="admin"
      title="Registered IT Personnel Directory Management"
      subtitle="Register, edit, activate, or deactivate IT specialists available in the employee ticket submission directory."
      headerActions={
        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Register IT Personnel</span>
        </button>
      }
    >
      <div className="space-y-6">
        {banner && (
          <div
            className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between ${banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
              }`}
          >
            <div className="flex items-center gap-2">
              {banner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600" />
              )}
              <span>{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-[11px] underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Register / Edit Drawer Form */}
        {showRegisterForm && (
          <form
            onSubmit={handleFormSubmit}
            className="bg-white border border-slate-300 rounded-lg p-6 space-y-4 shadow-sm animate-scale-in"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {editingRecord
                    ? `Edit IT Personnel — ${editingRecord.full_name}`
                    : 'Register New IT Personnel Member'}
                </h2>
                <p className="text-xs text-slate-500">
                  Active personnel are immediately selectable by employees on the ticket submission form.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRegisterForm(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Segun Adebayo"
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Official Staff ID *
                </label>
                <input
                  type="text"
                  required
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                  placeholder="JH-IT-007"
                  className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Official Email *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="s.adebayo@joehanmarketing.com"
                  className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Department / Unit *
                </label>
                <input
                  type="text"
                  required
                  value={departmentUnit}
                  onChange={(e) => setDepartmentUnit(e.target.value)}
                  placeholder="Network & Core Infrastructure"
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Job Title / Designation *
                </label>
                <input
                  type="text"
                  required
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="Senior Support Engineer"
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Contact Phone *
                </label>
                <input
                  type="text"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+234 803 000 0000"
                  className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">
                  Specialisation / Area of Responsibility *
                </label>
                <input
                  type="text"
                  required
                  value={specialisation}
                  onChange={(e) => setSpecialisation(e.target.value)}
                  placeholder="e.g., Distributor ERP, Branch VPN, Microsoft 365 & Printers"
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Account Status
                </label>
                <CustomSelect
                  value={accountStatus}
                  onChange={(e) =>
                    setAccountStatus(e.target.value as PersonnelAccountStatus)
                  }
                  className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white"
                >
                  <option value="active">Active (Selectable by Employees)</option>
                  <option value="inactive">Inactive (Hidden from New Tickets)</option>
                </CustomSelect>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRegisterForm(false)}
                className="px-4 py-2 rounded-md border border-slate-200 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
              >
                {submitting
                  ? 'Saving…'
                  : editingRecord
                    ? 'Save Changes'
                    : 'Register IT Specialist'}
              </button>
            </div>
          </form>
        )}

        {/* Directory Table */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">IT Specialist</th>
                  <th className="py-3.5 px-4">Unit & Designation</th>
                  <th className="py-3.5 px-4">Specialisation</th>
                  <th className="py-3.5 px-4">Contact</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {itPersonnel.map((person) => (
                  <tr key={person.id} className="hover:bg-slate-50/70">
                    <td className="py-4 px-5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#0b1220] text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0">
                          {getInitials(person.full_name)}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">
                            {person.full_name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {person.staff_id}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="font-semibold text-slate-800">
                        {person.designation}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {person.department_unit}
                      </div>
                    </td>

                    <td className="py-4 px-4 max-w-xs text-slate-600">
                      {person.specialisation}
                    </td>

                    <td className="py-4 px-4 font-mono text-[11px] text-slate-600">
                      <div>{person.email}</div>
                      <div className="text-slate-400">{person.contact_phone}</div>
                    </td>

                    <td className="py-4 px-4">
                      <PersonnelStatusBadge status={person.account_status} />
                    </td>

                    <td className="py-4 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(person)}
                          className="p-1.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900"
                          title="Edit IT personnel details"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(person)}
                          className="p-1.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900"
                          title={
                            person.account_status === 'active'
                              ? 'Deactivate account'
                              : 'Activate account'
                          }
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemove(person)}
                          className="p-1.5 rounded border border-slate-200 bg-white hover:bg-red-50 text-slate-500 hover:text-red-600"
                          title="Remove from IT directory"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PortalShell>
  );
}

