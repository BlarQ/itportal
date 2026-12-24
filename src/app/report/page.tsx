'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import NextImage from 'next/image';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Check,
  UploadCloud,
  FileText,
  Image as ImageIcon,
  X,
  AlertCircle,
  Send,
  HelpCircle,
  ShieldAlert,
} from 'lucide-react';
import { HONEYPOT_FIELD, ACCEPT_ATTRIBUTE, UPLOAD_LIMITS } from '@/lib/constants-client';
import type { PublicPersonnelOption, TicketPriority } from '@/types';
import type { PublicSubmissionReceipt } from '@/lib/services/public-tickets';
import { CustomSelect } from '@/components/shared/custom-select';
import { IpAttribution } from '@/components/shared/ip-attribution';

interface OrganizationOption {
  id: string;
  name: string;
  code: string;
  kind: 'internal' | 'client';
}

interface DepartmentOption {
  id: string;
  name: string;
}

interface CategoryOption {
  id: string;
  name: string;
  description: string | null;
  default_priority: TicketPriority;
}

export default function PublicReportPage() {
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [personnel, setPersonnel] = useState<PublicPersonnelOption[]>([]);
  const [formToken, setFormToken] = useState<string>('');
  const [loadingInitial, setLoadingInitial] = useState(true);

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [staffId, setStaffId] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<string>('');
  const [referencedPersonnelId, setReferencedPersonnelId] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [previews, setPreviews] = useState<Record<string, string>>({});

  // Submission State
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PublicSubmissionReceipt | null>(null);
  const [copied, setCopied] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    async function loadInitial() {
      try {
        const [tokenRes, optionsRes] = await Promise.all([
          fetch('/api/public/form-token').then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch('/api/tickets').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (tokenRes?.token) {
          setFormToken(tokenRes.token);
        }
      } catch (err) {
        console.error('Failed to load form session', err);
      }
    }
    void loadInitial();
  }, []);

  // Fetch reference options directly
  useEffect(() => {
    async function fetchOptions() {
      try {
        const res = await fetch('/api/public/form-token');
        const data = await res.json();
        if (data.token) setFormToken(data.token);

        // Fetch categories & departments from public API
        const optRes = await fetch('/api/public/options');
        if (optRes.ok) {
          const optData = await optRes.json();
          setOrganizations(optData.organizations || []);
          setDepartments(optData.departments || []);
          setCategories(optData.categories || []);
          setPersonnel(optData.personnel || []);
        }
      } catch (err) {
        console.error('Error fetching options', err);
      } finally {
        setLoadingInitial(false);
      }
    }
    void fetchOptions();
  }, []);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files) return;
    const selected = Array.from(e.target.files);
    addFiles(selected);
    e.target.value = '';
  }

  function addFiles(newFiles: File[]) {
    const combined = [...attachments, ...newFiles];
    if (combined.length > UPLOAD_LIMITS.maxFiles) {
      setErrors((prev) => ({
        ...prev,
        attachments: `You can upload up to ${UPLOAD_LIMITS.maxFiles} files in total.`,
      }));
      return;
    }

    const totalBytes = combined.reduce((acc, f) => acc + f.size, 0);
    if (totalBytes > UPLOAD_LIMITS.maxTotalBytes) {
      setErrors((prev) => ({
        ...prev,
        attachments: 'Total attachment size cannot exceed 25 MB.',
      }));
      return;
    }

    setErrors((prev) => {
      const next = { ...prev };
      delete next.attachments;
      return next;
    });

    setAttachments(combined);

    // Generate previews for images
    combined.forEach((file) => {
      if (file.type.startsWith('image/') && !previews[file.name]) {
        const url = URL.createObjectURL(file);
        setPreviews((p) => ({ ...p, [file.name]: url }));
      }
    });
  }

  function removeFile(index: number) {
    const removed = attachments[index];
    if (removed && previews[removed.name]) {
      URL.revokeObjectURL(previews[removed.name]);
      setPreviews((p) => {
        const next = { ...p };
        delete next[removed.name];
        return next;
      });
    }
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrors({});
    setGlobalError(null);
    setSubmitting(true);

    const formData = new FormData();
    formData.append('form_token', formToken);
    formData.append(HONEYPOT_FIELD, ''); // honeypot left blank
    formData.append('full_name', fullName);
    formData.append('staff_id', staffId);
    formData.append('organization_id', organizationId);
    formData.append('department_id', departmentId);
    formData.append('email', email);
    formData.append('phone', phone);
    formData.append('title', title);
    formData.append('category_id', categoryId);
    formData.append('description', description);
    formData.append('priority', priority);
    formData.append('referenced_personnel_id', referencedPersonnelId);

    attachments.forEach((file) => {
      formData.append('attachments', file);
    });

    try {
      const res = await fetch('/api/public/tickets', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.fieldErrors) {
          setErrors(data.fieldErrors);
        }
        setGlobalError(data.error || 'Failed to submit report. Please review your details.');
        setSubmitting(false);
        return;
      }

      setReceipt(data.receipt);
    } catch {
      setGlobalError('A network error occurred while submitting your report. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopyReference() {
    if (!receipt) return;
    void navigator.clipboard.writeText(receipt.reference);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  // --- Confirmation Screen ---
  if (receipt) {
    return (
      <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8 flex flex-col justify-center items-center">
        <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden animate-scale-in">
          <div className="p-8 text-center bg-linear-to-b from-emerald-50/60 to-white border-b border-slate-100">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Report Submitted Successfully
            </h1>
            <p className="text-sm text-slate-600 mt-2">
              The IT department has received your request. An IT technician or team lead will review and assign your issue shortly.
            </p>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            {/* Reference Box */}
            <div className="p-4 rounded-xl bg-slate-900 text-white flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                <span className="block text-xs uppercase font-mono tracking-wider text-emerald-400 font-semibold">
                  Ticket Reference ID
                </span>
                <span className="text-sm font-mono font-semibold tracking-tight">
                  {receipt.reference}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyReference}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied ID' : 'Copy Reference ID'}</span>
              </button>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 divide-y divide-slate-100 text-xs">
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Issue Title</span>
                <span className="font-semibold text-slate-900 text-right">{receipt.title}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Employee Name</span>
                <span className="font-normal text-slate-800">{receipt.requester_name}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Department</span>
                <span className="font-normal text-slate-800">{receipt.department_name}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Initial Status</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Open (Received)
                </span>
              </div>
              {receipt.referenced_personnel_name && (
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">Referenced IT Staff</span>
                  <span className="font-normal text-slate-800">{receipt.referenced_personnel_name}</span>
                </div>
              )}
              {receipt.attachment_count > 0 && (
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500">Uploaded Attachments</span>
                  <span className="font-normal text-slate-800">{receipt.attachment_count} file(s) attached</span>
                </div>
              )}
            </div>

            <div className="bg-amber-50 border border-amber-200/80 rounded-lg p-3.5 text-xs text-amber-900">
              <p className="font-semibold">Important:</p>
              <p className="mt-0.5 text-amber-800">
                Please retain your reference ID. You can use it at any time on the <strong>Track Report</strong> page alongside your email or Staff ID to inspect real-time progress.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link
                href={`/track?ref=${receipt.reference}`}
                className="flex-1 inline-flex items-center justify-center py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-colors"
              >
                Track This Ticket Now
              </Link>
              <Link
                href="/"
                className="flex-1 inline-flex items-center justify-center py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-colors"
              >
                Return to Home
              </Link>
            </div>
          </div>
        </div>
        <div className="w-full max-w-xl mt-6">
          <IpAttribution variant="light" />
        </div>
      </div>
    );
  }

  // --- Main Form Screen ---
  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        {/* Navigation / Header */}
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>

          <Link
            href="/track"
            className="text-xs font-normal text-emerald-700 hover:text-emerald-800"
          >
            Already submitted? Track your report →
          </Link>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden animate-fade-in-up">
          <div className="p-6 sm:p-8 border-b border-slate-200 bg-linear-to-b from-slate-50 to-white">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold mb-2">
              <span>Public Submission — No Account Needed</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Report an IT Issue or Complaint
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Please complete this form with accurate information so the IT department can investigate and resolve your problem quickly.
            </p>
          </div>

          {globalError && (
            <div className="mx-6 sm:mx-8 mt-6 p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <div>
                <p className="font-semibold">Unable to submit report</p>
                <p className="mt-0.5 text-red-700">{globalError}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-8">
            {/* Section A: Employee Information */}
            <div>
              <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                  Section A: Employee Information
                </h3>
                <span className="text-xs text-slate-400">All fields required except phone</span>
              </div>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Adaeze Nwosu"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 outline-none"
                  />
                  {errors.full_name && <p className="mt-1 text-xs text-red-600">{errors.full_name}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Staff ID <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={staffId}
                    onChange={(e) => setStaffId(e.target.value.toUpperCase())}
                    placeholder="e.g. JH-EMP-104"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 font-mono placeholder:font-sans placeholder:text-slate-400 focus:border-slate-900 outline-none"
                  />
                  {errors.staff_id && <p className="mt-1 text-xs text-red-600">{errors.staff_id}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Organization / Client <span className="text-red-500">*</span>
                  </label>
                  <CustomSelect
                    required
                    value={organizationId}
                    onChange={(e) => setOrganizationId(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white focus:border-slate-900 outline-none"
                  >
                    <option value="">Select where you belong…</option>
                    {organizations.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name}
                      </option>
                    ))}
                  </CustomSelect>
                  {errors.organization_id && (
                    <p className="mt-1 text-xs text-red-600">{errors.organization_id}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Department <span className="text-red-500">*</span>
                  </label>
                  <CustomSelect
                    required
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white focus:border-slate-900 outline-none"
                  >
                    <option value="">Select your corporate department…</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </CustomSelect>
                  {errors.department_id && <p className="mt-1 text-xs text-red-600">{errors.department_id}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Official Email Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. a.nwosu@joehanmarketing.com"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 outline-none"
                  />
                  {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone / Extension Number <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +234 803 123 4567 or Ext. 402"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 outline-none"
                  />
                  {errors.phone && <p className="mt-1 text-xs text-red-600">{errors.phone}</p>}
                </div>
              </div>
            </div>

            {/* Section B: Issue Information */}
            <div>
              <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                  Section B: Issue Information
                </h3>
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Issue Title / Subject <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Brief summary (e.g. Cannot connect to Office Wi-Fi on 2nd Floor)"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 outline-none"
                  />
                  {errors.title && <p className="mt-1 text-xs text-red-600">{errors.title}</p>}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Issue Category <span className="text-red-500">*</span>
                    </label>
                    <CustomSelect
                      required
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white focus:border-slate-900 outline-none"
                    >
                      <option value="">Select the category…</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </CustomSelect>
                    {errors.category_id && <p className="mt-1 text-xs text-red-600">{errors.category_id}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Priority Level <span className="text-slate-400 font-normal">(Optional — subject to IT review)</span>
                    </label>
                    <CustomSelect
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white focus:border-slate-900 outline-none"
                    >
                      <option value="">Default (Determined by Category)</option>
                      <option value="low">Low — General inquiry / minor workaround available</option>
                      <option value="medium">Medium — Standard fault affecting individual productivity</option>
                      <option value="high">High — Urgent issue blocking key departmental tasks</option>
                      <option value="critical">Critical — Complete system outage or security breach</option>
                    </CustomSelect>
                    {errors.priority && <p className="mt-1 text-xs text-red-600">{errors.priority}</p>}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Relevant IT Personnel <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <CustomSelect
                    value={referencedPersonnelId}
                    onChange={(e) => setReferencedPersonnelId(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 bg-white focus:border-slate-900 outline-none"
                  >
                    <option value="">Not Sure / General IT Support Queue</option>
                    {personnel.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} — {p.designation} ({p.department_unit})
                      </option>
                    ))}
                  </CustomSelect>
                  <p className="mt-1 text-xs text-slate-500">
                    The log will be assigned directly to the selected IT specialist.
                  </p>
                  {errors.referenced_personnel_id && (
                    <p className="mt-1 text-xs text-red-600">{errors.referenced_personnel_id}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Detailed Problem Description <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={5}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe what happened, error codes on screen, steps you already tried, and which device or application is affected..."
                    className="w-full p-3 rounded-lg border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 outline-none"
                  />
                  {errors.description && <p className="mt-1 text-xs text-red-600">{errors.description}</p>}
                </div>
              </div>
            </div>

            {/* Section C: Supporting Evidence */}
            <div>
              <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                  Section C: Supporting Evidence (Images & Documents)
                </h3>
                <span className="text-xs text-slate-400">Optional · Max 5 files · Up to 10 MB each</span>
              </div>

              <div className="mt-4">
                {/* Drag & Drop Area */}
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files) {
                      addFiles(Array.from(e.dataTransfer.files));
                    }
                  }}
                  className="border-2 border-dashed border-slate-300 hover:border-slate-400 rounded-xl p-6 text-center cursor-pointer bg-slate-50/50 transition-colors"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={ACCEPT_ATTRIBUTE}
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <UploadCloud className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-800">
                    Click to browse files or drag & drop here
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Screenshots (PNG, JPG, WebP), PDFs, Word (.docx), Excel (.xlsx), or text files. Executable files (.exe, .bat, etc.) are strictly blocked.
                  </p>
                </div>

                {errors.attachments && (
                  <p className="mt-2 text-xs text-red-600 font-normal">{errors.attachments}</p>
                )}

                {/* File Attachment List */}
                {attachments.length > 0 && (
                  <div className="mt-4 space-y-2">
                    {attachments.map((file, idx) => {
                      const isImg = file.type.startsWith('image/');
                      const preview = previews[file.name];
                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 bg-white"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {isImg && preview ? (
                              <NextImage
                                src={preview}
                                alt="preview"
                                width={36}
                                height={36}
                                unoptimized
                                className="w-9 h-9 object-cover rounded border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                                <FileText className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate">
                                {file.name}
                              </p>
                              <p className="text-xs text-slate-400">
                                {(file.size / (1024 * 1024)).toFixed(2)} MB · {file.type || 'Document'}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeFile(idx)}
                            className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-slate-50"
                            title="Remove file"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Submit Action */}
            <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
              <p className="text-xs text-slate-500 text-center sm:text-left">
                By submitting this form, you confirm you are an authorized employee of JoeHan Network Marketing LTD.
              </p>

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold text-xs shadow-xs transition-colors"
              >
                {submitting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Submitting Report…</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit IT Issue Report</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        <IpAttribution
          variant="light"
          className="mt-8 pt-4 border-t border-slate-200/80"
        />
      </div>
    </div>
  );
}

