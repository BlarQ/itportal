export type UserRole = 'employee' | 'it_support' | 'it_lead' | 'admin';

export type TicketPriority = 'low' | 'medium' | 'high' | 'critical';

export type TicketStatus =
  | 'open'
  | 'assigned'
  | 'in_progress'
  | 'pending_requester'
  | 'pending_third_party'
  | 'resolved'
  | 'closed';

export type PersonnelAccountStatus = 'active' | 'inactive';

export type OrganizationKind = 'internal' | 'client';

export interface Organization {
  id: string;
  name: string;
  code: string;
  kind: OrganizationKind;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Role {
  id: string;
  name: UserRole;
  label: string;
  description: string | null;
}

export interface Permission {
  id: string;
  name: string;
  module: string;
  description: string | null;
}

export interface Profile {
  id: string;
  full_name: string;
  staff_id: string;
  email: string;
  department_id: string | null;
  department_name?: string;
  role_id: string;
  role: UserRole;
  job_title: string | null;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
}

export interface ITPersonnel {
  id: string;
  profile_id: string | null;
  full_name: string;
  staff_id: string;
  email: string;
  department_unit: string;
  designation: string;
  contact_phone: string | null;
  avatar_url: string | null;
  specialisation: string;
  account_status: PersonnelAccountStatus;
  active_ticket_count?: number;
  resolved_ticket_count?: number;
  complaints_against_count?: number;
  created_at: string;
  updated_at: string;
}

export interface TicketCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  default_priority: TicketPriority;
  sla_hours: number;
  sort_order: number;
  is_active: boolean;
}

export interface Ticket {
  id: string;
  reference: string;
  title: string;
  description: string;
  category_id: string;
  category_name: string;
  priority: TicketPriority;
  status: TicketStatus;
  /** Null for public (unauthenticated) submissions — requester details are stored on the ticket. */
  requester_id: string | null;
  requester_name: string;
  requester_staff_id: string;
  requester_email: string;
  requester_phone?: string | null;
  /** 'requester' when chosen on the form, 'category_default' when derived for IT review. */
  priority_source?: 'requester' | 'category_default' | 'it_review';
  submission_channel?: 'public_form' | 'staff_portal';
  department_id: string | null;
  department_name: string;
  organization_id?: string | null;
  organization_name?: string | null;
  target_personnel_id: string | null;
  target_personnel_name?: string | null;
  target_personnel_staff_id?: string | null;
  target_personnel_designation?: string | null;
  assigned_personnel_id: string | null;
  assigned_personnel_name?: string | null;
  assigned_personnel_staff_id?: string | null;
  assigned_personnel_designation?: string | null;
  is_personnel_complaint?: boolean;
  troubleshooting_steps: string | null;
  resolution_notes: string | null;
  requester_confirmed_resolved: boolean;
  requester_feedback?: string | null;
  requester_feedback_rating?: number | null;
  requester_feedback_at?: string | null;
  reopen_count: number;
  created_at: string;
  updated_at: string;
  assigned_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
}

export interface TicketComment {
  id: string;
  ticket_id: string;
  author_id: string;
  author_name: string;
  author_role: UserRole;
  author_designation?: string;
  body: string;
  is_internal: boolean;
  created_at: string;
}

export interface TicketAttachment {
  id: string;
  ticket_id: string;
  comment_id: string | null;
  uploaded_by: string;
  uploader_name: string;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  /** Random server-side storage name (never derived from user input). */
  storage_name?: string;
  scan_status?: 'clean' | 'not_scanned';
  /** @deprecated legacy inline storage, migrated to disk on load. */
  data_url?: string;
  created_at: string;
}

/** Limited, public-safe view of a ticket returned by the tracking endpoint. */
export interface PublicTicketView {
  reference: string;
  title: string;
  status: TicketStatus;
  category_name: string;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  closed_at: string | null;
  requester_confirmed_resolved: boolean;
  requester_feedback: string | null;
  requester_feedback_rating: number | null;
  requester_feedback_at: string | null;
  feedback_window_ends_at: string | null;
  can_submit_feedback: boolean;
  last_public_update: string | null;
  responses: { author: string; body: string; created_at: string; is_requester?: boolean }[];
}

/** Public-safe IT personnel option (no contact details). */
export interface PublicPersonnelOption {
  id: string;
  full_name: string;
  staff_id?: string;
  designation: string;
  department_unit: string;
}

export interface TicketActivityLog {
  id: string;
  ticket_id: string;
  ticket_reference?: string;
  actor_id: string | null;
  actor_name: string;
  actor_role?: UserRole;
  action: string;
  old_value: string | null;
  new_value: string | null;
  description: string;
  created_at: string;
}

export interface TicketAssignment {
  id: string;
  ticket_id: string;
  assigned_to: string;
  assigned_to_name: string;
  assigned_by: string | null;
  assigned_by_name: string;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  unassigned_at: string | null;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  ticket_id: string | null;
  ticket_reference: string | null;
  title: string;
  body: string;
  type: 'ticket_created' | 'ticket_assigned' | 'status_changed' | 'comment_added' | 'ticket_resolved' | 'personnel_complaint';
  is_read: boolean;
  created_at: string;
}

export interface SystemSetting {
  id: string;
  key: string;
  value: string | number | boolean;
  description: string;
  updated_at: string;
}

export interface HelpDeskContact {
  id: string;
  name: string;
  position: string;
  hotline: string;
  email: string;
}

export interface HelpDeskConfig {
  title: string;
  subtitle: string;
  contacts: HelpDeskContact[];
}

export interface PasswordResetOtp {
  id: string;
  email: string;
  otp_hash: string;
  expires_at: string;
  attempts: number;
  used: boolean;
  created_at: string;
}

export interface LoginOtpToken {
  id: string;
  user_id: string;
  email: string;
  otp_hash: string;
  expires_at: string;
  attempts: number;
  used: boolean;
  created_at: string;
}

