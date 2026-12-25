/*!
 * @license Proprietary — Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.
 * Built to support the IT team at JoeHan Network Marketing LTD. Not transferable to JoeHan; permitted for internal use by JoeHan only.
 */

import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { WorkspaceProvider } from '@/components/providers/workspace-provider';
import {
  IP_AUTHOR_EMAIL,
  IP_AUTHOR_LINKEDIN,
  IP_AUTHOR_NAME,
  IP_AUTHOR_WITH_EMAIL,
  IP_BENEFICIARY_LEGAL,
  IP_PRODUCT_NAME,
  IP_SUMMARY_DECLARATION,
  getCopyrightLine,
} from '@/lib/ip-notice';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: `${IP_PRODUCT_NAME} — ${IP_BENEFICIARY_LEGAL}`,
  description: `Enterprise IT Service Desk, Incident Reporting & Registered IT Personnel Portal for ${IP_BENEFICIARY_LEGAL}. Designed and built by ${IP_AUTHOR_WITH_EMAIL} to support the IT team at JoeHan (not transferable to JoeHan; permitted for internal use only).`,
  authors: [{ name: IP_AUTHOR_NAME, url: IP_AUTHOR_LINKEDIN }],
  creator: IP_AUTHOR_WITH_EMAIL,
  other: {
    copyright: getCopyrightLine(),
    rights: `All intellectual property rights reserved by ${IP_AUTHOR_WITH_EMAIL}.`,
    'author-contact': IP_AUTHOR_EMAIL,
    'intellectual-property': IP_SUMMARY_DECLARATION,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <WorkspaceProvider>{children}</WorkspaceProvider>
      </body>
    </html>
  );
}
