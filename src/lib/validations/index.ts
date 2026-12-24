import { z } from 'zod';

const STAFF_ID_REGEX = /^[A-Z0-9][A-Z0-9\-\/]{1,29}$/i;
const PHONE_REGEX = /^[+\d][\d\s\-()]{6,19}$/;

/** Public (no-login) IT issue report. Validated on the server; never trust the client. */
export const publicTicketSchema = z.object({
  full_name: z
    .string()
    .min(3, 'Please enter your full name.')
    .max(100, 'Full name must be under 100 characters.'),
  staff_id: z
    .string()
    .min(2, 'Staff ID is required.')
    .max(30, 'Staff ID is too long.')
    .regex(STAFF_ID_REGEX, 'Staff ID may only contain letters, numbers, "-" or "/".'),
  organization_id: z.string().min(1, 'Please select your organization or client.').max(64),
  department_id: z.string().min(1, 'Please select your department.').max(64),
  email: z.string().max(160).email('Enter a valid official email address.'),
  phone: z
    .string()
    .max(20)
    .optional()
    .transform((v) => (v ? v : undefined))
    .refine((v) => !v || PHONE_REGEX.test(v), 'Enter a valid phone number.'),
  title: z
    .string()
    .min(5, 'Issue title must be at least 5 characters.')
    .max(160, 'Issue title must be under 160 characters.'),
  category_id: z.string().min(1, 'Please select an issue category.').max(64),
  description: z
    .string()
    .min(15, 'Please describe the problem in at least 15 characters so IT can assist you.')
    .max(4000, 'Description is too long (maximum 4,000 characters).'),
  priority: z
    .enum(['low', 'medium', 'high', 'critical'])
    .optional()
    .or(z.literal('').transform(() => undefined)),
  referenced_personnel_id: z.string().max(64).optional().or(z.literal('').transform(() => undefined)),
});

export type PublicTicketInput = z.infer<typeof publicTicketSchema>;

export const publicTrackSchema = z.object({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, 'Enter a valid ticket reference ID (e.g. IT-2026-48201 or IT20261102014501234).'),
  verifier: z.string().trim().min(2, 'Enter the email address or Staff ID used on the report.').max(160),
});

export const publicResolutionFeedbackSchema = z
  .object({
    reference: z
      .string()
      .trim()
      .toUpperCase()
      .min(3, 'Valid ticket reference ID is required.'),
    verifier: z
      .string()
      .trim()
      .min(2, 'Verification email or Staff ID is required.')
      .max(160),
    outcome: z.enum(['resolved', 'reopen']),
    rating: z.number().int().min(1).max(5).optional(),
    feedback: z
      .string()
      .trim()
      .max(2000, 'Feedback must be under 2,000 characters.')
      .optional()
      .default(''),
  })
  .refine(
    (data) => data.outcome === 'resolved' || data.feedback.length >= 5,
    {
      message: 'Please describe what still needs attention (at least 5 characters) to reopen this log.',
      path: ['feedback'],
    }
  );

export type PublicResolutionFeedbackInput = z.infer<typeof publicResolutionFeedbackSchema>;

export const ticketCommentSchema = z.object({
  ticket_id: z.string().min(1),
  body: z
    .string()
    .min(2, 'Message cannot be empty.')
    .max(3000, 'Message must be under 3,000 characters.'),
  is_internal: z.boolean().default(false),
});

export const ticketStatusUpdateSchema = z.object({
  ticket_id: z.string().min(1),
  status: z.enum([
    'open',
    'assigned',
    'in_progress',
    'pending_requester',
    'pending_third_party',
    'resolved',
    'closed',
  ]),
  note: z.string().max(2000).optional(),
  troubleshooting_steps: z.string().max(4000).optional(),
  resolution_notes: z.string().max(4000).optional(),
});

export const itPersonnelSchema = z.object({
  full_name: z.string().min(3, 'Full name is required.'),
  staff_id: z.string().min(3, 'Official Staff ID is required (e.g., JH-IT-007).'),
  email: z.string().email('Valid official email address is required.'),
  department_unit: z.string().min(2, 'Department or unit is required.'),
  designation: z.string().min(2, 'Job title / designation is required.'),
  contact_phone: z.string().min(5, 'Contact phone is required.'),
  specialisation: z.string().min(3, 'Area of specialisation is required.'),
  account_status: z.enum(['active', 'inactive']).default('active'),
});

export type ITPersonnelInput = z.infer<typeof itPersonnelSchema>;

export const staffPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters.')
  .max(128)
  .regex(/[A-Za-z]/, 'Password must contain a letter.')
  .regex(/\d/, 'Password must contain a number.');

export const departmentSchema = z.object({
  name: z.string().min(2, 'Department name is required.'),
  code: z.string().min(2, 'Department code is required.').max(10),
  description: z.string().max(500).optional(),
  is_active: z.boolean().default(true),
});

export const organizationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Organization / client name is required.')
    .max(80, 'Name must be under 80 characters.'),
  code: z
    .string()
    .trim()
    .min(2, 'Short code is required.')
    .max(16, 'Code must be 16 characters or fewer.'),
  kind: z.enum(['internal', 'client']).default('client'),
  description: z.string().trim().max(500).optional(),
  is_active: z.boolean().default(true),
});

export const helpDeskContactSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(2, 'Contact name is required.').max(100),
  position: z.string().trim().min(2, 'Position / role title is required.').max(100),
  hotline: z.string().trim().min(3, 'Hotline phone number is required.').max(80),
  email: z.string().trim().email('Enter a valid email address.').max(160),
});

export const helpDeskConfigSchema = z.object({
  title: z.string().trim().min(2, 'Help Desk heading is required.').max(100),
  subtitle: z.string().trim().min(2, 'Help Desk intro text is required.').max(240),
  contacts: z
    .array(helpDeskContactSchema)
    .min(1, 'At least one Help Desk contact is required.')
    .max(10, 'Maximum 10 Help Desk contacts allowed.'),
});

export const loginSchema = z.object({
  email: z.string().max(160).email('Enter your official JoeHan email address.'),
  password: z.string().min(1, 'Password is required.').max(128),
  remember_me: z.boolean().optional(),
});

export const verifyLoginOtpSchema = z.object({
  challenge_token: z.string().min(10, 'Your sign-in session expired. Please sign in again.'),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
  remember_me: z.boolean().optional(),
});

export const requestPasswordResetOtpSchema = z.object({
  email: z.string().max(160).email('Enter your registered official email address.'),
});

export const verifyOtpAndResetPasswordSchema = z
  .object({
    email: z.string().max(160).email('Enter your registered official email address.'),
    otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
    new_password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(128, 'Password is too long.')
      .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
      .regex(/\d/, 'Password must contain at least one number.'),
    confirm_password: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: 'Passwords do not match.',
    path: ['confirm_password'],
  });

