/*!
 * @license Proprietary — Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.
 * Built to support the IT team at JoeHan Network Marketing LTD. Not transferable to JoeHan; permitted for internal use by JoeHan only.
 */

import React from 'react';
import Link from 'next/link';
import { Mail, Shield } from 'lucide-react';
import {
  IP_AUTHOR_EMAIL,
  IP_AUTHOR_LINKEDIN,
  IP_AUTHOR_MAILTO,
  IP_AUTHOR_NAME,
  IP_BENEFICIARY_SHORT,
  IP_LEGAL_PATH,
  getCopyrightLine,
} from '@/lib/ip-notice';
import { cn } from '@/lib/utils';

interface IpAttributionProps {
  variant?: 'light' | 'dark' | 'sidebar';
  className?: string;
}

export function IpAttribution({
  variant = 'light',
  className,
}: IpAttributionProps) {
  const copyrightLine = getCopyrightLine();

  if (variant === 'sidebar') {
    return (
      <div
        className={cn(
          'px-3.5 py-2.5 border-t border-white/10 bg-[#051124]/60 text-xs leading-snug text-slate-400 space-y-0.5',
          className
        )}
      >
        <p className="text-slate-300/90 font-normal">
          Built to support the {IP_BENEFICIARY_SHORT} team by{' '}
          <a
            href={IP_AUTHOR_LINKEDIN}
            target="_blank"
            rel="noopener noreferrer"
            className="text-white font-semibold hover:text-sky-300 hover:underline underline-offset-2 transition-colors"
            title={`View ${IP_AUTHOR_NAME} on LinkedIn`}
          >
            {IP_AUTHOR_NAME}
          </a>
        </p>
        <a
          href={IP_AUTHOR_MAILTO}
          className="inline-flex items-center gap-1 text-xs text-sky-400/90 hover:text-sky-300 transition-colors break-all"
        >
          <Mail className="w-2.5 h-2.5 shrink-0" />
          <span>{IP_AUTHOR_EMAIL}</span>
        </a>
        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
          <span className="truncate">{copyrightLine}</span>
        </div>
        <Link
          href={IP_LEGAL_PATH}
          className="pt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300 transition-colors"
        >
          <Shield className="w-3 h-3 shrink-0" />
          <span>IP &amp; License Notice</span>
        </Link>
      </div>
    );
  }

  if (variant === 'dark') {
    return (
      <div
        className={cn(
          'text-xs leading-relaxed text-slate-400 space-y-0.5',
          className
        )}
      >
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span>
            Built to support the {IP_BENEFICIARY_SHORT} team by{' '}
            <a
              href={IP_AUTHOR_LINKEDIN}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-200 font-semibold hover:text-sky-300 hover:underline underline-offset-2 transition-colors"
              title={`View ${IP_AUTHOR_NAME} on LinkedIn`}
            >
              {IP_AUTHOR_NAME}
            </a>
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <a
            href={IP_AUTHOR_MAILTO}
            className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 hover:underline underline-offset-2 transition-colors"
          >
            <Mail className="w-2.5 h-2.5 shrink-0" />
            <span>{IP_AUTHOR_EMAIL}</span>
          </a>
        </p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span>{copyrightLine}</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <Link
            href={IP_LEGAL_PATH}
            className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-normal underline-offset-2 hover:underline transition-colors"
          >
            <Shield className="w-2.5 h-2.5 shrink-0" />
            <span>IP &amp; License Notice</span>
          </Link>
        </p>
      </div>
    );
  }

  return (
    <footer
      className={cn(
        'text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-1.5 sm:gap-4',
        className
      )}
    >
      <p className="flex flex-wrap items-center justify-center sm:justify-start gap-x-1.5 gap-y-0.5 text-center sm:text-left">
        <span>
          Built to support the {IP_BENEFICIARY_SHORT} team by{' '}
          <a
            href={IP_AUTHOR_LINKEDIN}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-slate-700 hover:text-[#0284c7] hover:underline underline-offset-2 transition-colors"
            title={`View ${IP_AUTHOR_NAME} on LinkedIn`}
          >
            {IP_AUTHOR_NAME}
          </a>
        </span>
        <span aria-hidden="true" className="text-slate-300">
          ·
        </span>
        <a
          href={IP_AUTHOR_MAILTO}
          className="inline-flex items-center gap-1 font-normal text-[#0284c7] hover:text-[#0f2d59] hover:underline underline-offset-2 transition-colors"
        >
          <Mail className="w-3 h-3 shrink-0" />
          <span>{IP_AUTHOR_EMAIL}</span>
        </a>
      </p>
      <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-2 gap-y-0.5">
        <span>{copyrightLine}</span>
        <span aria-hidden="true" className="text-slate-300">
          ·
        </span>
        <Link
          href={IP_LEGAL_PATH}
          className="inline-flex items-center gap-1 font-semibold text-[#0284c7] hover:text-[#0f2d59] transition-colors"
        >
          <Shield className="w-3 h-3 shrink-0" />
          <span>IP &amp; License Notice</span>
        </Link>
      </div>
    </footer>
  );
}
