'use client';

/*!
 * @license Proprietary — Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.
 * Built to support the IT team at JoeHan Network Marketing LTD. Not transferable to JoeHan; permitted for internal use by JoeHan only.
 */

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Zap,
  Layers,
  Clock,
  UploadCloud,
  X,
  Send,
  AlertCircle,
  Copy,
  Check,
  ShieldCheck,
  User,
  UserCheck,
  Users,
  Mail,
  PenTool,
  AlignLeft,
  FileText,
  BadgeCheck,
} from 'lucide-react';
import { HONEYPOT_FIELD, ACCEPT_ATTRIBUTE, UPLOAD_LIMITS } from '@/lib/constants-client';
import { cn, getInitials } from '@/lib/utils';
import { IpAttribution } from '@/components/shared/ip-attribution';
import { CustomSelect } from '@/components/shared/custom-select';
import type { PublicSubmissionReceipt } from '@/lib/services/public-tickets';
import type { PublicTicketView, PublicPersonnelOption } from '@/types';

export default function LandingPage() {
  const [activeTab, setActiveTab] = useState<'report' | 'track' | 'help'>('report');

  // Form Token & Options
  const [formToken, setFormToken] = useState<string>('');
  const [departments, setDepartments] = useState<{ id: string; name: string }[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string; default_priority: string }[]>([]);
  const [personnel, setPersonnel] = useState<PublicPersonnelOption[]>([]);

  // Form Fields (compact matching single-screen requirements)
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [previews, setPreviews] = useState<Record<string, string>>({});

  // IT Personnel Assignment Modal state
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedPersonnelId, setSelectedPersonnelId] = useState<string>('');

  // Submitting & Feedback
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PublicSubmissionReceipt | null>(null);
  const [copied, setCopied] = useState(false);

  // Track Tab quick state
  const [trackRef, setTrackRef] = useState('');
  const [trackVerifier, setTrackVerifier] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackResult, setTrackResult] = useState<PublicTicketView | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    async function loadData() {
      try {
        const [tokRes, optRes] = await Promise.all([
          fetch('/api/public/form-token').then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch('/api/public/options').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (tokRes?.token) setFormToken(tokRes.token);
        if (optRes?.departments) setDepartments(optRes.departments);
        if (optRes?.categories) setCategories(optRes.categories);
        if (optRes?.personnel) setPersonnel(optRes.personnel);
      } catch (e) {
        console.error('Failed to load initial form data', e);
      }
    }
    void loadData();
  }, []);

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const autoPriorityLabel = selectedCategory?.default_priority
    ? `Auto (${selectedCategory.default_priority.charAt(0).toUpperCase()}${selectedCategory.default_priority.slice(1)})`
    : 'Default';

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files) return;
    const selected = Array.from(e.target.files);
    const combined = [...attachments, ...selected];
    if (combined.length > UPLOAD_LIMITS.maxFiles) {
      setErrors((prev) => ({
        ...prev,
        attachments: `Max ${UPLOAD_LIMITS.maxFiles} files allowed.`,
      }));
      return;
    }
    setAttachments(combined);
    selected.forEach((file) => {
      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        setPreviews((p) => ({ ...p, [file.name]: url }));
      }
    });
    e.target.value = '';
  }

  function removeFile(index: number) {
    const file = attachments[index];
    if (file && previews[file.name]) {
      URL.revokeObjectURL(previews[file.name]);
      setPreviews((p) => {
        const next = { ...p };
        delete next[file.name];
        return next;
      });
    }
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  }

  function handleInitialSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setGlobalError(null);

    const newErrors: Record<string, string> = {};
    if (!fullName.trim() || fullName.trim().length < 3) {
      newErrors.full_name = 'Please enter your full name (at least 3 characters).';
    }
    if (!email.trim() || !email.includes('@')) {
      newErrors.email = 'Please enter a valid official email address.';
    }
    if (!departmentId) {
      newErrors.department_id = 'Please select your department.';
    }
    if (!categoryId) {
      newErrors.category_id = 'Please select a log category.';
    }
    if (!title.trim() || title.trim().length < 5) {
      newErrors.title = 'Title must be at least 5 characters.';
    }
    if (!description.trim() || description.trim().length < 15) {
      newErrors.description = 'Please describe the problem in at least 15 characters.';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setShowAssignModal(true);
  }

  async function handleConfirmSubmit() {
    setSubmitting(true);
    setGlobalError(null);

    const formData = new FormData();
    formData.append('form_token', formToken);
    formData.append(HONEYPOT_FIELD, '');
    formData.append('full_name', fullName);
    formData.append('staff_id', 'STAFF');
    formData.append('department_id', departmentId || departments[0]?.id || 'dept-it');
    formData.append('email', email);
    formData.append('title', title);
    formData.append('category_id', categoryId || categories[0]?.id || 'cat-general');
    if (priority) {
      formData.append('priority', priority);
    }
    formData.append('description', description);
    if (selectedPersonnelId) {
      formData.append('referenced_personnel_id', selectedPersonnelId);
    }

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
        if (data.fieldErrors) setErrors(data.fieldErrors);
        setGlobalError(data.error || 'Failed to submit log.');
        setShowAssignModal(false);
        setSubmitting(false);
        return;
      }

      setShowAssignModal(false);
      setReceipt(data.receipt);
    } catch {
      setGlobalError('Connection error. Please try again.');
      setShowAssignModal(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTrackSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTrackError(null);
    setTrackResult(null);
    setTrackLoading(true);

    try {
      const res = await fetch('/api/public/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference: trackRef.trim().toUpperCase(), verifier: trackVerifier.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTrackError(data.error || 'No matching log found.');
        setTrackLoading(false);
        return;
      }
      setTrackResult(data.ticket);
    } catch {
      setTrackError('Failed to retrieve log details.');
    } finally {
      setTrackLoading(false);
    }
  }

  function handleCopyReference() {
    if (!receipt) return;
    void navigator.clipboard.writeText(receipt.reference);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="min-h-screen lg:h-screen w-full overflow-x-hidden overflow-y-auto lg:overflow-hidden flex flex-col font-sans bg-slate-50 text-slate-800 relative">
      {/* Background Architectural Image Layer & Decorative Accents */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div
          className="absolute inset-0 bg-cover bg-right sm:bg-center opacity-50"
          style={{
            backgroundImage: `url('/architectural-backdrop.svg')`,
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-50 via-slate-50/95 to-sky-50/50" />

        {/* Decorative Brand Accent (Bottom Left) */}
        <div className="absolute -bottom-16 -left-16 w-80 h-80 bg-[#0f2d59] rounded-full blur-3xl opacity-10" />
        <div className="absolute bottom-0 left-0 w-72 h-28 bg-gradient-to-tr from-[#0a1c38] via-[#103b75] to-[#0284c7] opacity-20 rounded-tr-[100px]" />
      </div>

      {/* Header */}
      <header className="relative z-20 h-14 shrink-0 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-6 sm:px-12 flex items-center justify-between">
        {/* Brand Logo & Name */}
        <Link href="/" className="flex items-center gap-2.5">
          <Image
            src="/joehan-logo.png"
            alt="JoeHan Logo"
            width={32}
            height={32}
            className="h-8 w-auto object-contain"
            priority
          />
          <span className="text-slate-300 font-normal text-sm">|</span>
          <span className="text-sm font-semibold text-[#0f2d59] tracking-tight">
            IT Support Desk
          </span>
        </Link>

        {/* Navigation Tabs & IT Login */}
        <div className="flex items-center gap-6 sm:gap-8">
          <nav className="flex items-center gap-6 text-xs font-semibold">
            <button
              onClick={() => { setActiveTab('report'); setReceipt(null); }}
              className={`pb-0.5 transition-colors ${activeTab === 'report'
                ? 'text-[#0f2d59] border-b-2 border-[#0284c7]'
                : 'text-slate-500 hover:text-slate-900'
                }`}
            >
              Report Issue
            </button>
            <button
              onClick={() => setActiveTab('track')}
              className={`pb-0.5 transition-colors ${activeTab === 'track'
                ? 'text-[#0f2d59] border-b-2 border-[#0284c7]'
                : 'text-slate-500 hover:text-slate-900'
                }`}
            >
              Track Log
            </button>
            <button
              onClick={() => setActiveTab('help')}
              className={`pb-0.5 transition-colors ${activeTab === 'help'
                ? 'text-[#0f2d59] border-b-2 border-[#0284c7]'
                : 'text-slate-500 hover:text-slate-900'
                }`}
            >
              Help
            </button>
          </nav>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0f2d59] hover:bg-[#163e77] text-white text-xs font-semibold shadow-sm transition-all"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
            <span>IT Login</span>
          </Link>
        </div>
      </header>

      {/* Main Single-Screen Content (Fit without scrolling when viewport allows) */}
      <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-6 sm:px-12 py-3 lg:py-4 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center min-h-0">
        {/* Left Side: Headline & 3 Features */}
        <div className="lg:col-span-6 space-y-4 lg:space-y-5 flex flex-col justify-center">
          <div>
            <span className="block text-xs font-semibold tracking-[0.2em] text-[#0284c7] uppercase">
              JoeHan IT SERVICE DESK
            </span>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#0a192f] leading-[1.15]">
              Log an Issue <br />
              or Service Request
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-md">
              Report IT-related issues, system faults or service requests to the IT Team for prompt attention and resolution.
            </p>
          </div>

          {/* 3 Pillars */}
          <div className="grid grid-cols-3 gap-4 pt-1">
            <div className="space-y-1">
              <div className="w-7 h-7 flex items-center justify-center text-[#0284c7]">
                <Zap className="w-5 h-5" strokeWidth={2.2} />
              </div>
              <h4 className="text-xs font-semibold text-[#0a192f]">Quick & Simple</h4>
              <p className="text-xs text-slate-500 leading-tight">
                Submit a log in minutes without any login required
              </p>
            </div>

            <div className="space-y-1">
              <div className="w-7 h-7 flex items-center justify-center text-[#0284c7]">
                <Layers className="w-5 h-5" strokeWidth={2.2} />
              </div>
              <h4 className="text-xs font-semibold text-[#0a192f]">Attach Evidence</h4>
              <p className="text-xs text-slate-500 leading-tight">
                Upload a screenshot or document of the issue
              </p>
            </div>

            <div className="space-y-1">
              <div className="w-7 h-7 flex items-center justify-center text-[#0284c7]">
                <Clock className="w-5 h-5" strokeWidth={2.2} />
              </div>
              <h4 className="text-xs font-semibold text-[#0a192f]">Get Resolution</h4>
              <p className="text-xs text-slate-500 leading-tight">
                Your log will be reviewed and treated by the IT Team
              </p>
            </div>
          </div>
        </div>

        {/* Right Side: The White Form Card (Compact & fitted) */}
        <div className="lg:col-span-6 w-full max-w-lg mx-auto flex flex-col justify-center">
          <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100 p-5 sm:p-5.5 transition-all">
            {/* TAB 1: REPORT ISSUE FORM */}
            {activeTab === 'report' && (
              <>
                {receipt ? (
                  /* Success Confirmation Screen */
                  <div className="space-y-4 text-center py-2">
                    <div className="w-12 h-12 bg-sky-50 text-[#0284c7] rounded-full flex items-center justify-center mx-auto">
                      <BadgeCheck className="w-7 h-7" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[#0a192f]">
                        Log Submitted Successfully
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Your issue report has been received by JoeHan IT Service Desk.
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-[#0f2d59] text-white flex items-center justify-between gap-3">
                      <div className="text-left">
                        <span className="block text-xs uppercase font-mono tracking-wider text-sky-300 font-semibold">
                          Reference ID
                        </span>
                        <span className="text-sm font-mono font-semibold tracking-tight">
                          {receipt.reference}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyReference}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold transition-colors"
                      >
                        {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copied ? 'Copied' : 'Copy ID'}</span>
                      </button>
                    </div>

                    {receipt.referenced_personnel_name ? (
                      <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-xs flex items-center gap-2 text-left">
                        <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div>
                          <span className="block text-xs text-emerald-600 font-normal">Assigned IT Specialist:</span>
                          <span className="font-semibold text-xs">{receipt.referenced_personnel_name}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 text-xs flex items-center gap-2 text-left">
                        <Users className="w-4 h-4 text-slate-500 shrink-0" />
                        <div>
                          <span className="block text-xs text-slate-400 font-normal">Routing:</span>
                          <span className="font-semibold text-xs">General IT Support Queue</span>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setReceipt(null);
                        setDepartmentId('');
                        setCategoryId('');
                        setPriority('');
                        setSelectedPersonnelId('');
                        setTitle('');
                        setDescription('');
                        setAttachments([]);
                      }}
                      className="w-full py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Submit Another Log
                    </button>
                  </div>
                ) : (
                  /* Compact Form matching the exact reference image */
                  <>
                    {/* Header */}
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0284c7] shrink-0">
                        <FileText className="w-4 h-4" strokeWidth={2} />
                      </div>
                      <div>
                        <h2 className="text-sm font-semibold text-[#0a192f] tracking-tight">
                          Log an Issue
                        </h2>
                        <p className="text-xs text-slate-500">
                          Provide the details of the issue you are experiencing.
                        </p>
                      </div>
                    </div>

                    {globalError && (
                      <div className="mb-2.5 p-2 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-600" />
                        <span>{globalError}</span>
                      </div>
                    )}

                      <form onSubmit={handleInitialSubmit} className="space-y-2">
                        {/* Row 1: Full Name & Official Email */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div className="min-w-0">
                                <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                                  Full Name <span className="text-red-500">*</span>
                                </label>
                                <div className="relative">
                                  <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="text"
                                    required
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    placeholder="Enter your full name"
                                    className="w-full h-9 pl-8 pr-2 rounded-md border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0284c7] outline-none"
                                  />
                                </div>
                                {errors.full_name && (
                                  <p className="mt-0.5 text-xs text-red-500 font-normal">{errors.full_name}</p>
                                )}
                              </div>

                                <div className="min-w-0">
                                  <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                                    Official Email <span className="text-red-500">*</span>
                                  </label>
                                  <div className="relative">
                                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                    <input
                                      type="email"
                                      required
                                      value={email}
                                      onChange={(e) => setEmail(e.target.value)}
                                      placeholder="e.g. name@joehan.com"
                                      className="w-full h-9 pl-8 pr-2 rounded-md border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0284c7] outline-none"
                                    />
                                  </div>
                                  {errors.email && (
                                    <p className="mt-0.5 text-xs text-red-500 font-normal">{errors.email}</p>
                                  )}
                                </div>
                              </div>

                              {/* Row 2: Department, Category & Priority */}
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div className="min-w-0">
                                  <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                                    Department <span className="text-red-500">*</span>
                                  </label>
                                  <CustomSelect
                                    required
                                    value={departmentId}
                                    onChange={(e) => setDepartmentId(e.target.value)}
                                    className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-800 focus:border-[#0284c7] outline-none"
                                  >
                                    <option value="">Select dept…</option>
                                    {departments.map((d) => (
                                      <option key={d.id} value={d.id}>
                                        {d.name}
                                      </option>
                                    ))}
                                  </CustomSelect>
                                  {errors.department_id && (
                                    <p className="mt-0.5 text-xs text-red-500 font-normal">{errors.department_id}</p>
                                  )}
                                </div>

                                <div className="min-w-0">
                                  <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                                    Category <span className="text-red-500">*</span>
                                  </label>
                                  <CustomSelect
                                    required
                                    value={categoryId}
                                    onChange={(e) => setCategoryId(e.target.value)}
                                    className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-800 focus:border-[#0284c7] outline-none"
                                  >
                                    <option value="">Select category…</option>
                                    {categories.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.name}
                                      </option>
                                    ))}
                                  </CustomSelect>
                                  {errors.category_id && (
                                    <p className="mt-0.5 text-xs text-red-500 font-normal">{errors.category_id}</p>
                                  )}
                                </div>

                                <div className="min-w-0">
                                  <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                                    Priority
                                  </label>
                                  <CustomSelect
                                    value={priority}
                                    onChange={(e) => setPriority(e.target.value)}
                                    className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-800 focus:border-[#0284c7] outline-none"
                                  >
                                    <option value="">{autoPriorityLabel}</option>
                                    <option value="low">Low</option>
                                    <option value="medium">Medium</option>
                                    <option value="high">High</option>
                                    <option value="critical">Critical</option>
                                  </CustomSelect>
                                  {errors.priority && (
                                    <p className="mt-0.5 text-xs text-red-500 font-normal">{errors.priority}</p>
                                  )}
                                </div>
                              </div>

                              {/* Row 3: Log Title */}
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                                  Log Title <span className="text-red-500">*</span>
                                </label>
                                <div className="relative">
                                  <PenTool className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="text"
                                    required
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    placeholder="Brief title of the issue"
                                    className="w-full h-9 pl-8 pr-2 rounded-md border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0284c7] outline-none"
                                  />
                                </div>
                                {errors.title && (
                                  <p className="mt-0.5 text-xs text-red-500 font-normal">{errors.title}</p>
                                )}
                              </div>

                              {/* Row 3: Issue Description */}
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                                  Issue Description <span className="text-red-500">*</span>
                                </label>
                                <div className="relative">
                                  <AlignLeft className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                                  <textarea
                                    required
                                    rows={2}
                                    maxLength={500}
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="Describe the issue in detail (what happened, when, and any error message if available)"
                                    className="w-full pl-8 pr-2 py-2 rounded-md border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0284c7] outline-none resize-none"
                                  />
                                </div>
                                {errors.description && (
                                  <p className="mt-0.5 text-xs text-red-500 font-normal">{errors.description}</p>
                                )}
                                <div className="text-right text-xs text-slate-400 mt-0.5">
                                  {description.length}/500
                                </div>
                              </div>

                              {/* Row 4: Attach Image (optional) */}
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">
                                  Attach Image (optional)
                                </label>
                                <div
                                  onClick={() => fileInputRef.current?.click()}
                                  onDragOver={(e) => e.preventDefault()}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    if (e.dataTransfer.files) {
                                      const files = Array.from(e.dataTransfer.files);
                                      setAttachments((prev) => [...prev, ...files]);
                                    }
                                  }}
                                  className="border border-dashed border-slate-200 hover:border-[#0284c7] rounded-lg py-1.5 px-3 text-center cursor-pointer bg-slate-50/50 hover:bg-sky-50/20 transition-all flex flex-col items-center justify-center"
                                >
                                  <input
                                    ref={fileInputRef}
                                    type="file"
                                    multiple
                                    accept={ACCEPT_ATTRIBUTE}
                                    onChange={handleFileSelect}
                                    className="hidden"
                                  />
                                  <UploadCloud className="w-4 h-4 text-[#0284c7] mb-0.5" />
                                  <p className="text-xs font-normal text-slate-700">
                                    Click to upload or drag and drop
                                  </p>
                                  <p className="text-xs text-slate-400">
                                    PNG, JPG or JPEG (Max. 10MB)
                                  </p>
                                </div>

                                {/* File preview list */}
                                {attachments.length > 0 && (
                                  <div className="mt-1.5 space-y-1">
                                    {attachments.map((f, i) => (
                                      <div key={i} className="flex items-center justify-between text-xs px-2 py-1 bg-slate-50 border border-slate-200 rounded">
                                        <span className="truncate max-w-[220px] text-slate-700">{f.name}</span>
                                        <button type="button" onClick={() => removeFile(i)} className="text-slate-400 hover:text-red-600">
                                          <X className="w-3 h-3" />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {/* Submit Button */}
                              <button
                                type="submit"
                                disabled={submitting}
                                className="w-full mt-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-[#0f2d59] hover:bg-[#163e77] text-white font-semibold text-xs shadow-sm transition-all"
                              >
                                {submitting ? (
                                  <>
                                    <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    <span>Submitting GRP Log…</span>
                                  </>
                                ) : (
                                  <>
                                    <Send className="w-3.5 h-3.5" />
                                    <span>Submit Log</span>
                                  </>
                                )}
                              </button>
                            </form>
                          </>
                )}
                        </>
            )}

                        {/* TAB 2: TRACK LOG */}
                        {activeTab === 'track' && (
                          <div className="space-y-4 py-1">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-sky-50 flex items-center justify-center text-[#0284c7]">
                                <Clock className="w-4 h-4" />
                              </div>
                              <div>
                                <h3 className="text-sm font-semibold text-[#0a192f]">Track Your Log</h3>
                                <p className="text-xs text-slate-500">Check resolution progress.</p>
                              </div>
                            </div>

                            <form onSubmit={handleTrackSubmit} className="space-y-3">
                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                                  Ticket Reference ID
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={trackRef}
                                  onChange={(e) => setTrackRef(e.target.value.toUpperCase())}
                                  placeholder="e.g. IT-2026-48201"
                                  className="w-full h-9 px-2.5 rounded-md border border-slate-200 font-mono text-xs uppercase focus:border-[#0284c7] outline-none"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-0.5">
                                  Official Email or Staff ID
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={trackVerifier}
                                  onChange={(e) => setTrackVerifier(e.target.value)}
                                  placeholder="e.g. name@joehan.com or JH-EMP-104"
                                  className="w-full h-9 px-2.5 rounded-md border border-slate-200 text-xs focus:border-[#0284c7] outline-none"
                                />
                              </div>

                              {trackError && (
                                <div className="p-2 rounded bg-red-50 text-red-800 text-xs">
                                  {trackError}
                                </div>
                              )}

                              <button
                                type="submit"
                                disabled={trackLoading}
                                className="w-full py-2 rounded-lg bg-[#0f2d59] hover:bg-[#163e77] text-white font-semibold text-xs"
                              >
                                {trackLoading ? 'Searching…' : 'Find Log'}
                              </button>
                            </form>

                            {trackResult && (
                              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                                <div className="flex justify-between items-center">
                                  <span className="font-mono font-semibold text-slate-900">{trackResult.reference}</span>
                                  <span className="px-2 py-0.5 rounded text-xs font-semibold bg-sky-100 text-sky-800 uppercase">
                                    {trackResult.status}
                                  </span>
                                </div>
                                <p className="font-semibold text-slate-800">{trackResult.title}</p>
                              </div>
                            )}
                          </div>
                        )}

                        {/* TAB 3: HELP */}
                        {activeTab === 'help' && (
                          <div className="space-y-3 py-1 text-xs">
                            <h3 className="text-sm font-semibold text-[#0a192f]">IT Support Help Desk</h3>
                            <p className="text-slate-600 text-xs">
                              For urgent network or server emergencies, contact central IT:
                            </p>
                            <div className="space-y-2.5">
                              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-xs">
                                <p className="font-semibold text-slate-800">
                                  Name: <span className="font-semibold text-[#0a192f]">Engr. Ebere Emelike</span>
                                </p>
                                <p className="font-semibold text-slate-800">
                                  Position: <span className="font-normal text-slate-700">IT Team Lead</span>
                                </p>
                                <p className="font-semibold text-slate-800">
                                  Hotline:{' '}
                                  <a href="tel:+2348034093347" className="font-mono text-[#0284c7] hover:underline">
                                    +234 803 409 3347
                                  </a>
                                </p>
                                <p className="font-semibold text-slate-800">
                                  Email:{' '}
                                  <a href="mailto:ebere.emelike@joehanmarketing.org" className="text-[#0284c7] hover:underline">
                                    ebere.emelike@joehanmarketing.org
                                  </a>
                                </p>
                              </div>

                              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-xs">
                                <p className="font-semibold text-slate-800">
                                  Name: <span className="font-semibold text-[#0a192f]">Adedamola Ogunlala</span>
                                </p>
                                <p className="font-semibold text-slate-800">
                                  Position: <span className="font-normal text-slate-700">Application Support Engineer</span>
                                </p>
                                <p className="font-semibold text-slate-800">
                                  Hotline:{' '}
                                  <span className="font-mono text-[#0284c7]">
                                    <a href="tel:+2349167965298" className="hover:underline">+234 916 796 5298</a> / <a href="tel:+2349016916974" className="hover:underline">+234 901 691 6974</a>
                                  </span>
                                </p>
                                <p className="font-semibold text-slate-800">
                                  Email:{' '}
                                  <a href="mailto:adedamola.ogunlala@joehanmarketing.org" className="text-[#0284c7] hover:underline">
                                    adedamola.ogunlala@joehanmarketing.org
                                  </a>
                                </p>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </main>

                {/* Strategic Attribution & IP Footer */}
                <div className="relative z-20 shrink-0 bg-white/85 backdrop-blur-sm border-t border-slate-200/80 px-6 sm:px-12 py-2">
                  <div className="max-w-7xl mx-auto">
                    <IpAttribution variant="light" />
                  </div>
                </div>

                {/* IT Personnel Assignment Modal Popup */}
                {showAssignModal && (
                  <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
                    <div
                      className="fixed inset-0"
                      onClick={() => !submitting && setShowAssignModal(false)}
                    />
                    <div className="relative bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden flex flex-col max-h-[90vh] z-10 animate-scale-in">
                      {/* Modal Header */}
                      <div className="p-4 sm:p-5 border-b border-slate-100 flex items-start justify-between gap-3 bg-gradient-to-r from-sky-50/50 to-emerald-50/30">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-[#0f2d59] text-white flex items-center justify-center shadow-sm shrink-0">
                            <UserCheck className="w-5 h-5" />
                          </div>
                          <div>
                            <h3 className="text-sm font-semibold text-[#0a192f] tracking-tight">
                              Assign to IT Personnel
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Select the IT specialist who should handle this log, or choose General Queue.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setShowAssignModal(false)}
                          className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                          aria-label="Close"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Personnel Selection List */}
                      <div className="p-4 sm:p-5 overflow-y-auto space-y-2.5 max-h-[380px]">
                        {/* Option 1: General Queue */}
                        <div
                          onClick={() => !submitting && setSelectedPersonnelId('')}
                          className={cn(
                            'p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3',
                            selectedPersonnelId === ''
                              ? 'border-[#0284c7] bg-sky-50/60 ring-1 ring-[#0284c7] shadow-sm'
                              : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                              <Users className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-slate-900">
                                  General IT Support Queue
                                </span>
                                <span className="text-xs font-semibold text-sky-700 bg-sky-100/80 px-1.5 py-0.5 rounded">
                                  Auto-triage
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5 truncate">
                                Assigned to the first available IT specialist
                              </p>
                            </div>
                          </div>
                          <div
                            className={cn(
                              'w-4 h-4 rounded-full border flex items-center justify-center shrink-0',
                              selectedPersonnelId === ''
                                ? 'border-[#0284c7] bg-[#0284c7] text-white'
                                : 'border-slate-300'
                            )}
                          >
                            {selectedPersonnelId === '' && <Check className="w-3 h-3" strokeWidth={3} />}
                          </div>
                        </div>

                        <div className="relative py-1 flex items-center">
                          <div className="flex-grow border-t border-slate-200" />
                          <span className="flex-shrink mx-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                            Or select a specialist
                          </span>
                          <div className="flex-grow border-t border-slate-200" />
                        </div>

                        {/* Specific Specialists */}
                        {personnel.length === 0 ? (
                          <div className="p-4 text-center text-xs text-slate-400">
                            Loading registered IT personnel...
                          </div>
                        ) : (
                          personnel.map((p) => {
                            const isSelected = selectedPersonnelId === p.id;
                            return (
                              <div
                                key={p.id}
                                onClick={() => !submitting && setSelectedPersonnelId(p.id)}
                                className={cn(
                                  'p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3',
                                  isSelected
                                    ? 'border-[#0284c7] bg-sky-50/60 ring-1 ring-[#0284c7] shadow-sm'
                                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                )}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-9 h-9 rounded-full bg-[#07172f] text-white flex items-center justify-center text-xs font-semibold shrink-0">
                                    {getInitials(p.full_name)}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-semibold text-slate-900 truncate">
                                        {p.full_name}
                                      </span>
                                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Active" />
                                    </div>
                                    <p className="text-xs text-slate-600 font-normal truncate">
                                      {p.designation}
                                    </p>
                                    <p className="text-xs text-slate-400 truncate">
                                      {p.department_unit} {p.staff_id ? `· ${p.staff_id}` : ''}
                                    </p>
                                  </div>
                                </div>
                                <div
                                  className={cn(
                                    'w-4 h-4 rounded-full border flex items-center justify-center shrink-0',
                                    isSelected
                                      ? 'border-[#0284c7] bg-[#0284c7] text-white'
                                      : 'border-slate-300'
                                  )}
                                >
                                  {isSelected && <Check className="w-3 h-3" strokeWidth={3} />}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Modal Footer */}
                      <div className="p-3.5 sm:p-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-end gap-2.5">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setShowAssignModal(false)}
                          className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Back to Edit
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleConfirmSubmit}
                          className="px-4 py-2 rounded-lg bg-[#0f2d59] hover:bg-[#163e77] active:bg-[#0a1f3d] text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {submitting ? (
                            <>
                              <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                              <span>Submitting Log…</span>
                            </>
                          ) : (
                            <>
                              <Send className="w-3.5 h-3.5" />
                              <span>Confirm & Submit</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
}
