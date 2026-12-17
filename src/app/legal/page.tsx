/*!
 * @license Proprietary — Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.
 * Voluntarily designed for JoeHan Network Marketing LTD under limited internal-use terms.
 */

import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowLeft,
  ShieldCheck,
  Scale,
  FileCheck2,
  Ban,
  Award,
  Building2,
  Code2,
  Mail,
} from 'lucide-react';
import {
  IP_AUTHOR_EMAIL,
  IP_AUTHOR_MAILTO,
  IP_AUTHOR_NAME,
  IP_BENEFICIARY_LEGAL,
  IP_BENEFICIARY_SHORT,
  IP_PRODUCT_NAME,
  getCopyrightLine,
  getCopyrightYearRange,
} from '@/lib/ip-notice';

export const metadata: Metadata = {
  title: `Intellectual Property & Licensing Notice — ${IP_PRODUCT_NAME}`,
  description: `Authorship, voluntary provision terms, and exclusive intellectual property notice for ${IP_PRODUCT_NAME}, voluntarily designed and developed by ${IP_AUTHOR_NAME} for ${IP_BENEFICIARY_LEGAL}.`,
};

export default function LegalNoticePage() {
  const yearRange = getCopyrightYearRange();
  const copyrightLine = getCopyrightLine();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      {/* Header */}
      <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-6 sm:px-10 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <Image
            src="/joehan-logo.png"
            alt="JoeHan Logo"
            width={30}
            height={30}
            className="h-7 w-auto object-contain"
            priority
          />
          <span className="text-slate-300 font-light text-lg">|</span>
          <span className="text-xs sm:text-sm font-bold text-[#0f2d59] tracking-tight">
            IT Support Desk
          </span>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0f2d59] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Portal</span>
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f2d59] hover:bg-[#163e77] text-white text-xs font-semibold shadow-xs transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
            <span>IT Login</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Hero Banner */}
        <div className="rounded-2xl bg-[#07172f] text-white p-6 sm:p-8 shadow-lg border border-slate-800 relative overflow-hidden">
          <div className="absolute -bottom-16 -right-16 w-64 h-64 bg-[#0284c7] rounded-full blur-3xl opacity-20 pointer-events-none" />
          <div className="relative z-10 space-y-3">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[11px] font-semibold tracking-wide">
              <Scale className="w-3.5 h-3.5" />
              <span>Proprietary Software &amp; Attribution Notice</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
              Intellectual Property &amp; Licensing Notice
            </h1>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
              This platform ({IP_PRODUCT_NAME}) was{' '}
              <strong className="text-white">
                independently and voluntarily designed and developed by {IP_AUTHOR_NAME}
              </strong>{' '}
              for the internal operational use of{' '}
              <strong className="text-white">{IP_BENEFICIARY_LEGAL}</strong> ({IP_BENEFICIARY_SHORT}).
              All software intellectual property rights remain exclusively reserved by{' '}
              <strong className="text-white">{IP_AUTHOR_NAME}</strong>.
            </p>

            {/* Quick Summary Grid */}
            <div className="pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <span className="block text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
                  Creator &amp; IP Owner
                </span>
                <span className="mt-1 block font-bold text-white">{IP_AUTHOR_NAME}</span>
                <a
                  href={IP_AUTHOR_MAILTO}
                  className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 hover:underline break-all"
                >
                  <Mail className="w-3 h-3 shrink-0" />
                  <span>{IP_AUTHOR_EMAIL}</span>
                </a>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <span className="block text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
                  Authorized Internal User
                </span>
                <span className="mt-1 block font-bold text-white">{IP_BENEFICIARY_LEGAL}</span>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <span className="block text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
                  License Status
                </span>
                <span className="mt-1 block font-bold text-white">
                  Proprietary · All Rights Reserved ({yearRange})
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Detailed Legal Sections */}
        <div className="mt-6 bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100">
          {/* Section 1 */}
          <section className="p-6 sm:p-7 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 text-[#0284c7] flex items-center justify-center shrink-0">
                <Award className="w-4 h-4" />
              </div>
              <h2 className="text-sm sm:text-base font-bold text-[#0a192f]">
                1. Authorship &amp; Voluntary Provision
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              This software product—including its source code, system architecture, database schema
              design, user interface (UI/UX), visual design system, workflows, automation logic,
              copy, and technical documentation (collectively, the <strong>&ldquo;Software&rdquo;</strong>)—was
              independently and voluntarily designed and developed by{' '}
              <strong>{IP_AUTHOR_NAME}</strong> and made available for the internal IT service desk
              operations of <strong>{IP_BENEFICIARY_LEGAL}</strong> (&ldquo;{IP_BENEFICIARY_SHORT}&rdquo;).
            </p>
          </section>

          {/* Section 2 */}
          <section className="p-6 sm:p-7 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 text-[#0284c7] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h2 className="text-sm sm:text-base font-bold text-[#0a192f]">
                2. Exclusive Intellectual Property Ownership (No Transfer of Rights)
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              <strong>{copyrightLine}</strong> Full legal and beneficial ownership of all copyright,
              design rights, trade secrets, and other intellectual property rights in and to the
              Software remains solely and exclusively with <strong>{IP_AUTHOR_NAME}</strong>.
            </p>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              The voluntary design, development, customization, or deployment of this Software for{' '}
              {IP_BENEFICIARY_SHORT} does <strong>not</strong> constitute a transfer, assignment,
              sale, gift of copyright, work-made-for-hire transfer, dedication to the public domain,
              or waiver of any proprietary or moral rights. No ownership rights are transferred
              unless expressly executed in a separate written Intellectual Property Assignment
              Agreement signed personally by {IP_AUTHOR_NAME}.
            </p>
          </section>

          {/* Section 3 */}
          <section className="p-6 sm:p-7 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <FileCheck2 className="w-4 h-4" />
              </div>
              <h2 className="text-sm sm:text-base font-bold text-[#0a192f]">
                3. Limited Voluntary License for Internal Operational Use
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Subject to continued compliance with these terms, {IP_AUTHOR_NAME} grants{' '}
              {IP_BENEFICIARY_LEGAL} a limited, non-exclusive, non-transferable, non-sublicensable
              license to operate the Software strictly for {IP_BENEFICIARY_SHORT}&rsquo;s internal
              IT support and incident management operations. This permission is personal to{' '}
              {IP_BENEFICIARY_LEGAL}, conveys no title to the underlying Software, and may be
              revoked upon material breach of these terms.
            </p>
          </section>

          {/* Section 4 */}
          <section className="p-6 sm:p-7 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Ban className="w-4 h-4" />
              </div>
              <h2 className="text-sm sm:text-base font-bold text-[#0a192f]">
                4. Prohibited Conduct &amp; Attribution Integrity
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Without the prior written consent of {IP_AUTHOR_NAME}, no individual, company,
              affiliate, employee, contractor, or third party may:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
              <li>
                Claim authorship, inventorship, ownership, or proprietary rights over the Software,
                its visual design, or its source code;
              </li>
              <li>
                Remove, obscure, alter, or suppress copyright, authorship, or intellectual property
                notices displayed in the interface, source code, metadata, HTTP headers, emails, or
                documentation;
              </li>
              <li>
                Copy, redistribute, publish, resell, lease, sublicense, white-label, or deploy the
                Software (in whole or in part) for any external entity or commercial venture; or
              </li>
              <li>
                Fork or derive competing or rebranded products intended to bypass the Author&rsquo;s
                ownership and moral rights.
              </li>
            </ul>
          </section>

          {/* Section 5 */}
          <section className="p-6 sm:p-7 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                <Scale className="w-4 h-4" />
              </div>
              <h2 className="text-sm sm:text-base font-bold text-[#0a192f]">
                5. Reservation of Moral Rights
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {IP_AUTHOR_NAME} expressly asserts and retains all moral rights recognized under
              applicable copyright laws, including the perpetual right to be identified as the
              creator and designer of this Software and the right to object to false attribution or
              derogatory treatment of the work.
            </p>
          </section>

          {/* Section 6 */}
          <section className="p-6 sm:p-7 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 text-[#0284c7] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <h2 className="text-sm sm:text-base font-bold text-[#0a192f]">
                6. Separation of Trademarks &amp; Organizational Data
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              The names &ldquo;{IP_BENEFICIARY_SHORT}&rdquo; and &ldquo;{IP_BENEFICIARY_LEGAL}&rdquo;,
              the JoeHan corporate logo, and all operational records, support tickets, employee
              details, and file attachments submitted through this platform remain the sole
              property of <strong>{IP_BENEFICIARY_LEGAL}</strong>. Display of {IP_BENEFICIARY_SHORT}
              &rsquo;s branding within this deployment is strictly for internal identification and
              confers no ownership or copyright interest in the underlying Software.
            </p>
          </section>

          {/* Section 7 */}
          <section className="p-6 sm:p-7 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                <Code2 className="w-4 h-4" />
              </div>
              <h2 className="text-sm sm:text-base font-bold text-[#0a192f]">
                7. Third-Party Open-Source Components
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              This platform incorporates independent third-party open-source packages (such as
              Next.js, React, Tailwind CSS, Lucide Icons, Zod, and Nodemailer), each governed solely
              by its own respective open-source license.
            </p>
          </section>

          {/* Section 8 */}
          <section className="p-6 sm:p-7 space-y-3 bg-slate-50/60">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 text-[#0284c7] flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <h2 className="text-sm sm:text-base font-bold text-[#0a192f]">
                8. Author Contact &amp; Licensing Inquiries
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              For product inquiries, customization requests, written permissions, or formal
              licensing discussions, please contact <strong>{IP_AUTHOR_NAME}</strong> directly:
            </p>
            <div>
              <a
                href={IP_AUTHOR_MAILTO}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0f2d59] hover:bg-[#163e77] text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <Mail className="w-3.5 h-3.5 text-sky-300" />
                <span>{IP_AUTHOR_EMAIL}</span>
              </a>
            </div>
          </section>
        </div>

        {/* Bottom signature bar */}
        <div className="mt-6 text-center text-[11px] text-slate-500 space-y-1">
          <p className="font-semibold text-slate-700">
            Voluntarily designed for {IP_BENEFICIARY_SHORT} by {IP_AUTHOR_NAME} ·{' '}
            <a
              href={IP_AUTHOR_MAILTO}
              className="text-[#0284c7] hover:text-[#0f2d59] hover:underline"
            >
              {IP_AUTHOR_EMAIL}
            </a>
          </p>
          <p>{copyrightLine} Full license terms also documented in repository LICENSE &amp; NOTICE files.</p>
        </div>
      </main>
    </div>
  );
}
