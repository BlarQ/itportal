/*!
 * @license Proprietary — Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.
 * Built to support the IT team at JoeHan Network Marketing LTD. Not transferable to JoeHan; permitted for internal use by JoeHan only.
 */

import nodemailer, { type Transporter } from 'nodemailer';
import type { Ticket } from '@/types';
import { ORGANIZATION_NAME, PORTAL_TITLE } from '@/lib/constants';
import {
  IP_AUTHOR_EMAIL,
  IP_AUTHOR_LINKEDIN,
  IP_AUTHOR_MAILTO,
  IP_AUTHOR_NAME,
  IP_BENEFICIARY_SHORT,
  getCopyrightLine,
  getFullAttributionSentence,
} from '@/lib/ip-notice';

/**
 * Open-Source Mailing Platform for JoeHan IT Service Desk.
 * Powered by Nodemailer (open-source MIT library).
 *
 * Supports:
 * - Any standard open-source SMTP server (Mailpit, MailHog, Postal, Stalwart, Mailcow, Haraka, Postfix)
 * - Cloud SMTP providers (Amazon SES, SendGrid, Mailgun, Brevo, Gmail SMTP, etc.)
 * - Optional fallback to Resend API when RESEND_API_KEY is configured
 * - Local zero-config dev transport (logs full email payload cleanly to terminal/console)
 */

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST || process.env.MAIL_URL);
}

export function isEmailConfigured(): boolean {
  return isSmtpConfigured() || Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

function getSenderAddress(): string {
  if (process.env.SMTP_FROM) return process.env.SMTP_FROM;
  if (process.env.EMAIL_FROM) return process.env.EMAIL_FROM;
  return `"${PORTAL_TITLE}" <no-reply@joehanmarketing.org>`;
}

let cachedTransporter: Transporter | null = null;
let cachedPortConfigKey = '';

function buildSmtpTransporter(host: string, port: number, secure: boolean): Transporter {
  const hasAuth = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
  return nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS: !secure && port === 587,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    auth: hasAuth
      ? {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      }
      : undefined,
    tls: {
      rejectUnauthorized:
        process.env.NODE_ENV === 'production' &&
        process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== 'false',
    },
  });
}

function getTransporter(): Transporter {
  if (isSmtpConfigured()) {
    const host = process.env.SMTP_HOST || 'localhost';
    const port = Number(process.env.SMTP_PORT) || 587;
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const key = `${host}:${port}:${secure}`;

    if (cachedTransporter && cachedPortConfigKey === key) {
      return cachedTransporter;
    }

    cachedTransporter = buildSmtpTransporter(host, port, secure);
    cachedPortConfigKey = key;
    console.log(`[Open-Source Mailer] Configured SMTP server at ${host}:${port} (secure: ${secure})`);
    return cachedTransporter;
  }

  if (cachedTransporter && cachedPortConfigKey === 'json') {
    return cachedTransporter;
  }

  // Fallback: local dev transport with JSON capture
  cachedTransporter = nodemailer.createTransport({
    jsonTransport: true,
  });
  cachedPortConfigKey = 'json';

  return cachedTransporter;
}

function isSmtpConnectionError(err: unknown): boolean {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code?: unknown }).code) : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    ['ETIMEDOUT', 'ECONNREFUSED', 'ESOCKET', 'ENETUNREACH', 'EHOSTUNREACH', 'ECONNRESET'].includes(code) ||
    /timeout|ETIMEDOUT|ECONNREFUSED|Greeting never received/i.test(msg)
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let warnedMissingBaseUrl = false;

const appBaseUrl = () => {
  const configured =
    process.env.APP_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_BASE_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.trim()}` : '');
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (process.env.NODE_ENV === 'production' && !warnedMissingBaseUrl) {
    warnedMissingBaseUrl = true;
    console.warn(
      '[Mailer] APP_BASE_URL is not configured in production; email links will default to http://localhost:3000.'
    );
  }
  return 'http://localhost:3000';
};
const trackUrl = () => `${appBaseUrl()}/track`;

interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/**
 * Universal mail delivery method using Nodemailer.
 */
async function deliverEmail(payload: EmailPayload): Promise<{ ok: boolean; error?: string }> {
  const from = getSenderAddress();

  // Never log plaintext email contents (which include live OTP codes) in production
  if (process.env.NODE_ENV !== 'production') {
    console.log('\n======================================================');
    console.log(`[OPEN-SOURCE MAILER DELIVERY]`);
    console.log(`From    : ${from}`);
    console.log(`To      : ${payload.to}`);
    console.log(`Subject : ${payload.subject}`);
    console.log('------------------------------------------------------');
    console.log(payload.text);
    console.log('======================================================\n');
  } else {
    console.log(`[Mailer] Dispatching "${payload.subject}" to ${payload.to}`);
  }

  // If Resend is explicitly configured and SMTP is not, use Resend API
  if (!isSmtpConfigured() && process.env.RESEND_API_KEY && process.env.EMAIL_FROM) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM,
          to: [payload.to],
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
        }),
      });
      if (!res.ok) {
        console.error('[Resend API] Delivery returned status', res.status);
      }
      return { ok: res.ok };
    } catch (err) {
      console.error('[Resend API] Delivery exception:', err);
      return { ok: false, error: String(err) };
    }
  }

  // Otherwise, use Nodemailer (with automatic 465 <-> 587 TLS port failover if one port is blocked)
  const mailOptions = {
    from,
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
  };

  try {
    const transporter = getTransporter();
    const info = await transporter.sendMail(mailOptions);

    if (info.messageId) {
      console.log(`[Nodemailer] Email dispatched successfully (ID: ${info.messageId})`);
    }
    return { ok: true };
  } catch (err) {
    if (isSmtpConfigured() && isSmtpConnectionError(err)) {
      const host = process.env.SMTP_HOST || 'localhost';
      const primaryPort = Number(process.env.SMTP_PORT) || 587;
      const fallbackPort = primaryPort === 465 ? 587 : 465;
      const fallbackSecure = fallbackPort === 465;

      console.warn(
        `[Nodemailer] Primary SMTP port ${primaryPort} failed (${err instanceof Error ? err.message : String(err)}); retrying ${host}:${fallbackPort} (secure: ${fallbackSecure})...`
      );
      try {
        const fallbackTransporter = buildSmtpTransporter(host, fallbackPort, fallbackSecure);
        const info = await fallbackTransporter.sendMail(mailOptions);
        cachedTransporter = fallbackTransporter;
        cachedPortConfigKey = `${host}:${fallbackPort}:${fallbackSecure}`;
        if (info.messageId) {
          console.log(`[Nodemailer] Email dispatched via fallback port ${fallbackPort} (ID: ${info.messageId})`);
        }
        return { ok: true };
      } catch (fallbackErr) {
        cachedTransporter = null;
        cachedPortConfigKey = '';
        console.error('[Nodemailer] Fallback SMTP port delivery also failed:', fallbackErr);
        return { ok: false, error: String(fallbackErr) };
      }
    }

    cachedTransporter = null;
    cachedPortConfigKey = '';
    console.error('[Nodemailer] Email delivery failed:', err);
    return { ok: false, error: String(err) };
  }
}

/**
 * Standard branded HTML email template for JoeHan IT Service Desk.
 */
function buildBrandedHtmlEmail(options: {
  title: string;
  badge?: { text: string; color: string; bg: string };
  paragraphs: string[];
  callToAction?: { label: string; url: string };
  calloutBox?: {
    title: string;
    items: { label: string; value: string; isHighlight?: boolean }[];
    borderTone?: 'emerald' | 'amber' | 'sky' | 'slate';
  };
}): string {
  const borderColors: Record<string, string> = {
    emerald: '#10b981',
    amber: '#f59e0b',
    sky: '#0284c7',
    slate: '#94a3b8',
  };
  const borderColor = borderColors[options.calloutBox?.borderTone || 'sky'];

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(options.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;line-height:1.6;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 6px -1px rgba(0,0,0,0.05),0 2px 4px -2px rgba(0,0,0,0.05);border:1px solid #e2e8f0;">
          
          <!-- Header Bar -->
          <tr>
            <td style="background-color:#07172f;padding:24px 32px;border-bottom:3px solid #0284c7;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="color:#ffffff;font-size:14px;font-weight:600;letter-spacing:-0.5px;">JoeHan</span>
                    <span style="color:#38bdf8;font-size:14px;font-weight:600;margin-left:8px;">| IT Service Desk</span>
                  </td>
                  <td align="right">
                    <span style="color:#94a3b8;font-size:12px;text-transform:uppercase;letter-spacing:1px;font-weight:600;">Automated Notification</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content Body -->
          <tr>
            <td style="padding:32px;">
              ${options.badge
      ? `<div style="display:inline-block;padding:4px 10px;border-radius:6px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;color:${options.badge.color};background-color:${options.badge.bg};margin-bottom:16px;">${escapeHtml(options.badge.text)}</div>`
      : ''
    }

              <h1 style="margin:0 0 16px 0;font-size:24px;font-weight:600;color:#0a192f;letter-spacing:-0.5px;line-height:1.3;">
                ${escapeHtml(options.title)}
              </h1>

              ${options.paragraphs
      .map(
        (p) =>
          `<p style="margin:0 0 14px 0;font-size:14px;color:#334155;line-height:1.6;">${escapeHtml(p)}</p>`
      )
      .join('')}

              ${options.calloutBox
      ? `
              <div style="margin:24px 0;padding:18px;border-radius:12px;background-color:#f8fafc;border-left:4px solid ${borderColor};border-top:1px solid #e2e8f0;border-right:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;">
                <div style="font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.8px;color:#475569;margin-bottom:12px;">
                  ${escapeHtml(options.calloutBox.title)}
                </div>
                <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
                  ${options.calloutBox.items
        .map(
          (item) => `
                    <tr>
                      <td style="padding:6px 0;color:#64748b;font-weight:400;width:38%;vertical-align:top;">${escapeHtml(item.label)}:</td>
                      <td style="padding:6px 0;color:${item.isHighlight ? '#0284c7' : '#0f172a'};font-weight:600;vertical-align:top;">${escapeHtml(item.value)}</td>
                    </tr>`
        )
        .join('')}
                </table>
              </div>`
      : ''
    }

              ${options.callToAction
      ? `
              <div style="margin:28px 0 8px 0;text-align:left;">
                <a href="${options.callToAction.url}" style="display:inline-block;padding:12px 24px;border-radius:8px;background-color:#0f2d59;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;letter-spacing:0.2px;">
                  ${escapeHtml(options.callToAction.label)} &rarr;
                </a>
              </div>`
      : ''
    }
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8fafc;padding:20px 32px;border-top:1px solid #e2e8f0;text-align:center;">
              <p style="margin:0 0 6px 0;font-size:12px;font-weight:600;color:#475569;">
                ${escapeHtml(ORGANIZATION_NAME)} · ${escapeHtml(PORTAL_TITLE)}
              </p>
              <p style="margin:0 0 8px 0;font-size:12px;color:#94a3b8;">
                This is an automated system notification. For assistance, visit the IT Support Desk or contact your system administrator.
              </p>
              <p style="margin:0;font-size:12px;color:#64748b;">
                Built to support the ${escapeHtml(IP_BENEFICIARY_SHORT)} team by <a href="${escapeHtml(IP_AUTHOR_LINKEDIN)}" target="_blank" rel="noopener noreferrer" style="color:#0f172a;font-weight:600;text-decoration:none;">${escapeHtml(IP_AUTHOR_NAME)}</a> (<a href="${escapeHtml(IP_AUTHOR_MAILTO)}" style="color:#0284c7;text-decoration:none;">${escapeHtml(IP_AUTHOR_EMAIL)}</a>) · ${escapeHtml(getCopyrightLine())}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// =============================================================================
// 1. PASSWORD RESET OTP NOTIFICATION
// =============================================================================

export async function sendPasswordResetOtpEmail(input: {
  to: string;
  name: string;
  otp: string;
}): Promise<{ ok: boolean; devOtp?: string }> {
  const subject = `JoeHan IT Service Desk — Password Reset OTP: ${input.otp}`;

  const textLines = [
    `Hello ${input.name},`,
    `We received a request to reset the password for your JoeHan IT Service Desk account (${input.to}).`,
    ``,
    `Your One-Time Password (OTP) verification code is:`,
    `>>> ${input.otp} <<<`,
    ``,
    `This verification code will expire in 10 minutes.`,
    `If you did not initiate this password reset, please ignore this email or notify IT Security immediately.`,
    ``,
    `JoeHan IT Service Desk · JoeHan Network Marketing LTD`,
    getFullAttributionSentence(),
  ];

  const html = buildBrandedHtmlEmail({
    title: 'Password Reset OTP Verification',
    badge: { text: 'Security Verification', color: '#0369a1', bg: '#e0f2fe' },
    paragraphs: [
      `Hello ${input.name},`,
      `We received a request to reset the password for your JoeHan IT Service Desk account (${input.to}).`,
      `Please use the 6-digit One-Time Password (OTP) below to verify your identity and set a new password:`,
    ],
    calloutBox: {
      title: 'Verification Code',
      borderTone: 'sky',
      items: [
        { label: 'One-Time Password (OTP)', value: input.otp, isHighlight: true },
        { label: 'Validity Period', value: '10 minutes from receipt' },
        { label: 'Associated Account', value: input.to },
      ],
    },
  });

  const res = await deliverEmail({
    to: input.to,
    subject,
    text: textLines.join('\n'),
    html,
  });

  return {
    ok: res.ok,
    devOtp: !isEmailConfigured() || process.env.NODE_ENV !== 'production' ? input.otp : undefined,
  };
}

// =============================================================================
// 1B. SIGN-IN 2-STEP OTP VERIFICATION
// =============================================================================

export async function sendLoginOtpEmail(input: {
  to: string;
  name: string;
  otp: string;
  rememberFor30Days?: boolean;
}): Promise<{ ok: boolean; devOtp?: string }> {
  const subject = `JoeHan IT Service Desk — Sign-In Verification Code: ${input.otp}`;

  const trustLine = input.rememberFor30Days
    ? 'Once verified, this browser will be remembered for 30 days before requiring a new OTP.'
    : 'You will be asked for a verification code on future sign-ins unless you tick "Remember me for 30 days".';

  const textLines = [
    `Hello ${input.name},`,
    `Someone entered your password to sign in to your JoeHan IT Service Desk account (${input.to}).`,
    ``,
    `Your 6-digit Sign-In One-Time Password (OTP) is:`,
    `>>> ${input.otp} <<<`,
    ``,
    `This verification code expires in 10 minutes.`,
    trustLine,
    `If you did not attempt to sign in, do not share this code and reset your password immediately.`,
    ``,
    `JoeHan IT Service Desk · JoeHan Network Marketing LTD`,
    getFullAttributionSentence(),
  ];

  const html = buildBrandedHtmlEmail({
    title: 'Sign-In Verification Code (OTP)',
    badge: { text: 'Two-Step Sign-In', color: '#0369a1', bg: '#e0f2fe' },
    paragraphs: [
      `Hello ${input.name},`,
      `To finish signing in to your JoeHan IT Service Desk account (${input.to}), enter the 6-digit One-Time Password (OTP) below:`,
      trustLine,
    ],
    calloutBox: {
      title: 'Sign-In Verification Code',
      borderTone: 'sky',
      items: [
        { label: 'One-Time Password (OTP)', value: input.otp, isHighlight: true },
        { label: 'Validity Period', value: '10 minutes from receipt' },
        { label: 'Associated Account', value: input.to },
        {
          label: 'Device Trust Option',
          value: input.rememberFor30Days
            ? 'Remember this browser for 30 days after verification'
            : 'Single session (OTP required on next sign-in)',
        },
      ],
    },
  });

  const res = await deliverEmail({
    to: input.to,
    subject,
    text: textLines.join('\n'),
    html,
  });

  return {
    ok: res.ok,
    devOtp: !isEmailConfigured() || process.env.NODE_ENV !== 'production' ? input.otp : undefined,
  };
}

// =============================================================================
// 2. LOG SUBMISSION NOTIFICATION — TO THE PERSON LOGGING THE ISSUE (REQUESTER)
// =============================================================================

export async function sendSubmissionConfirmationToRequester(input: {
  ticket: Ticket;
  requesterName: string;
  requesterEmail: string;
  assignedPersonnelName: string | null;
  assignedPersonnelDesignation?: string | null;
}): Promise<{ ok: boolean }> {
  const { ticket, requesterName, requesterEmail, assignedPersonnelName, assignedPersonnelDesignation } = input;

  const isAssigned = Boolean(assignedPersonnelName);
  const assignmentText = isAssigned
    ? `Assigned Specialist : ${assignedPersonnelName} (${assignedPersonnelDesignation || 'IT Specialist'})`
    : `Assignment Status   : Not assigned to any specialist yet (Routed to General IT Support Queue for Triage)`;

  const subject = `[${ticket.reference}] IT Issue Logged Successfully — JoeHan IT Service Desk`;

  const textLines = [
    `Hello ${requesterName},`,
    `Your IT issue report has been successfully logged on the JoeHan IT Service Desk.`,
    ``,
    `Ticket Reference : ${ticket.reference}`,
    `Issue Title      : ${ticket.title}`,
    `Category         : ${ticket.category_name}`,
    `Priority         : ${ticket.priority.toUpperCase()}`,
    ...(ticket.organization_name ? [`Organization     : ${ticket.organization_name}`] : []),
    `Department       : ${ticket.department_name}`,
    ``,
    `ASSIGNMENT STATUS:`,
    assignmentText,
    ``,
    `You can track live resolution progress at any time using your Reference ID and official email address:`,
    `${trackUrl()}?ref=${ticket.reference}`,
    ``,
    `JoeHan IT Service Desk · JoeHan Network Marketing LTD`,
    getFullAttributionSentence(),
  ];

  const html = buildBrandedHtmlEmail({
    title: 'Your IT Issue Has Been Logged Successfully',
    badge: {
      text: `Reference: ${ticket.reference}`,
      color: '#065f46',
      bg: '#d1fae5',
    },
    paragraphs: [
      `Hello ${requesterName},`,
      `Thank you for reaching out. Your IT service request has been registered in our system under reference ID ${ticket.reference}.`,
      isAssigned
        ? `Your issue has been directly assigned to ${assignedPersonnelName} who will investigate and attend to it.`
        : `Your issue is currently unassigned and has been placed in the General IT Support Queue for triage and assignment by an IT Team Lead.`,
    ],
    calloutBox: {
      title: 'Ticket Summary & Assignment Details',
      borderTone: isAssigned ? 'emerald' : 'amber',
      items: [
        { label: 'Reference ID', value: ticket.reference, isHighlight: true },
        { label: 'Issue Title', value: ticket.title },
        { label: 'Category', value: ticket.category_name },
        { label: 'Priority Level', value: ticket.priority.toUpperCase() },
        ...(ticket.organization_name
          ? [{ label: 'Organization / Client', value: ticket.organization_name }]
          : []),
        { label: 'Department', value: ticket.department_name },
        {
          label: 'Assigned IT Personnel',
          value: isAssigned
            ? `${assignedPersonnelName} (${assignedPersonnelDesignation || 'IT Specialist'})`
            : 'Unassigned (General IT Support Queue)',
          isHighlight: isAssigned,
        },
      ],
    },
    callToAction: {
      label: 'Track Ticket Progress',
      url: `${trackUrl()}?ref=${ticket.reference}`,
    },
  });

  return deliverEmail({
    to: requesterEmail,
    subject,
    text: textLines.join('\n'),
    html,
  });
}

// =============================================================================
// 3. LOG SUBMISSION NOTIFICATION — TO THE IT PERSONNEL ON THE PLATFORM
// =============================================================================

export async function sendSubmissionNotificationToITPersonnel(input: {
  recipientEmail: string;
  recipientName: string;
  isAssignedToThisPerson: boolean;
  ticket: Ticket;
  assignedPersonnelName: string | null;
  assignedPersonnelDesignation?: string | null;
}): Promise<{ ok: boolean }> {
  const {
    recipientEmail,
    recipientName,
    isAssignedToThisPerson,
    ticket,
    assignedPersonnelName,
    assignedPersonnelDesignation,
  } = input;

  const isAssigned = Boolean(assignedPersonnelName);

  let assignmentNoteText: string;
  let assignmentNoteHtml: string;

  if (isAssignedToThisPerson) {
    assignmentNoteText = `🎯 ACTION REQUIRED: This ticket has been assigned to YOU (${assignedPersonnelName}) for investigation and treatment.`;
    assignmentNoteHtml = `🎯 Notice: This new ticket has been assigned to YOU for treatment. Please review the details and attend to it promptly.`;
  } else if (isAssigned) {
    assignmentNoteText = `Assigned Specialist : ${assignedPersonnelName} (${assignedPersonnelDesignation || 'IT Specialist'})`;
    assignmentNoteHtml = `Assigned to : ${assignedPersonnelName} (${assignedPersonnelDesignation || 'IT Specialist'}).`;
  } else {
    assignmentNoteText = `Assignment Status   : Unassigned (Awaiting review and assignment in the General IT Support Queue)`;
    assignmentNoteHtml = `Assignment Status   : Not assigned to any specialist. Currently in the General IT Support Queue awaiting assignment.`;
  }

  const subject = `[New IT Log: ${ticket.reference}] ${ticket.title} — ${ticket.priority.toUpperCase()}${isAssignedToThisPerson ? ' [ASSIGNED TO YOU]' : ''
    }`;

  const textLines = [
    `Hello ${recipientName},`,
    `A new IT issue report has been logged on the JoeHan IT Service Desk.`,
    ``,
    `Ticket Reference : ${ticket.reference}`,
    `Issue Title      : ${ticket.title}`,
    `Category         : ${ticket.category_name}`,
    `Priority Level   : ${ticket.priority.toUpperCase()}`,
    `Requester        : ${ticket.requester_name} (${ticket.requester_staff_id})`,
    `Requester Email  : ${ticket.requester_email}`,
    ...(ticket.organization_name ? [`Organization     : ${ticket.organization_name}`] : []),
    `Department       : ${ticket.department_name}`,
    ``,
    `ASSIGNMENT STATUS:`,
    assignmentNoteText,
    ``,
    `Issue Description:`,
    ticket.description,
    ``,
    `Open this ticket in the IT dashboard:`,
    `${appBaseUrl()}/it/tickets/${ticket.id}`,
    ``,
    `JoeHan IT Service Desk · JoeHan Network Marketing LTD`,
    getFullAttributionSentence(),
  ];

  const html = buildBrandedHtmlEmail({
    title: isAssignedToThisPerson
      ? `New Ticket Assigned to You: ${ticket.reference}`
      : `New IT Support Log: ${ticket.reference}`,
    badge: {
      text: `${ticket.priority.toUpperCase()} PRIORITY · ${ticket.category_name}`,
      color: ticket.priority === 'critical' ? '#991b1b' : ticket.priority === 'high' ? '#c2410c' : '#0369a1',
      bg: ticket.priority === 'critical' ? '#fee2e2' : ticket.priority === 'high' ? '#ffedd5' : '#e0f2fe',
    },
    paragraphs: [
      `Hello ${recipientName},`,
      `A new issue report has been submitted by an employee on the platform.`,
      assignmentNoteHtml,
    ],
    calloutBox: {
      title: 'Ticket Particulars & Assignment',
      borderTone: isAssignedToThisPerson ? 'emerald' : isAssigned ? 'sky' : 'amber',
      items: [
        { label: 'Reference ID', value: ticket.reference, isHighlight: true },
        { label: 'Issue Title', value: ticket.title },
        {
          label: 'Assignment Status',
          value: isAssignedToThisPerson
            ? `Assigned to You (${assignedPersonnelName})`
            : isAssigned
              ? `Assigned to ${assignedPersonnelName}`
              : 'Unassigned (General Queue)',
          isHighlight: isAssignedToThisPerson,
        },
        { label: 'Requester', value: `${ticket.requester_name} (${ticket.requester_staff_id})` },
        { label: 'Requester Email', value: ticket.requester_email },
        ...(ticket.organization_name
          ? [{ label: 'Organization / Client', value: ticket.organization_name }]
          : []),
        { label: 'Department', value: ticket.department_name },
        { label: 'Priority', value: ticket.priority.toUpperCase() },
        { label: 'Category', value: ticket.category_name },
      ],
    },
    callToAction: {
      label: 'Open Ticket in IT Dashboard',
      url: `${appBaseUrl()}/it/tickets/${ticket.id}`,
    },
  });

  return deliverEmail({
    to: recipientEmail,
    subject,
    text: textLines.join('\n'),
    html,
  });
}

// Backward-compatible alias
export const sendSubmissionConfirmation = sendSubmissionConfirmationToRequester;

export function sendPublicUpdate(input: {
  to: string;
  name: string;
  reference: string;
  title: string;
  message: string;
}) {
  const subject = `[${input.reference}] Update on your IT report`;
  const text = [
    `Hello ${input.name},`,
    `There is an update on your report "${input.title}" (${input.reference}):`,
    input.message,
    `Track your report at ${trackUrl()}.`,
    `${PORTAL_TITLE} · ${ORGANIZATION_NAME}\n${getFullAttributionSentence()}`,
  ].join('\n\n');

  const html = buildBrandedHtmlEmail({
    title: `Update on Ticket ${input.reference}`,
    paragraphs: [
      `Hello ${input.name},`,
      `There is a new update regarding your IT ticket "${input.title}":`,
      input.message,
    ],
    callToAction: {
      label: 'View Ticket Progress',
      url: `${trackUrl()}?ref=${input.reference}`,
    },
  });

  return deliverEmail({
    to: input.to,
    subject,
    text,
    html,
  });
}
