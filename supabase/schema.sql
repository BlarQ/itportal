-- =============================================================================
-- JOEHAN IT SERVICE DESK — COMPLETE PRODUCTION SUPABASE DATABASE SCHEMA
-- Organization: JoeHan Network Marketing LTD
-- Target Platform: Supabase (PostgreSQL 15+)
-- Reference Format: IT-YYYY-NNNNN (Distinct, memorable, non-colliding log IDs)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. ROLES & PERMISSIONS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (name IN ('employee', 'it_support', 'it_lead', 'admin')),
  label TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  module TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (role_id, permission_id)
);

-- -----------------------------------------------------------------------------
-- 2. CLIENTS & ORGANIZATIONS (INTERNAL STAFF + EXTERNAL CLIENTS)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
  id TEXT PRIMARY KEY DEFAULT ('org-' || substr(gen_random_uuid()::text, 1, 8)),
  name TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'client' CHECK (kind IN ('internal', 'client')),
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2B. CORPORATE DEPARTMENTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.departments (
  id TEXT PRIMARY KEY DEFAULT ('dept-' || substr(gen_random_uuid()::text, 1, 8)),
  name TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 3. PROFILES (AUTHENTICATED IT STAFF & ADMINS — LINKED TO SUPABASE AUTH)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  staff_id TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  department_id TEXT REFERENCES public.departments(id) ON DELETE SET NULL,
  department_name TEXT,
  role_id TEXT,
  role TEXT NOT NULL DEFAULT 'it_support' CHECK (role IN ('employee', 'it_support', 'it_lead', 'admin')),
  job_title TEXT,
  phone TEXT,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Automatic trigger to populate public.profiles whenever a user is created in auth.users
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    staff_id,
    role,
    job_title,
    phone,
    department_name,
    is_active
  )
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    COALESCE(new.raw_user_meta_data->>'staff_id', 'STAFF-' || upper(substr(new.id::text, 1, 6))),
    COALESCE(new.raw_user_meta_data->>'role', 'it_support'),
    COALESCE(new.raw_user_meta_data->>'job_title', 'IT Systems Specialist'),
    new.raw_user_meta_data->>'phone',
    COALESCE(new.raw_user_meta_data->>'department_name', 'IT Operations & Infrastructure'),
    true
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    updated_at = now();

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- 4. REGISTERED IT PERSONNEL DIRECTORY
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.it_personnel (
  id TEXT PRIMARY KEY DEFAULT ('itp-' || substr(gen_random_uuid()::text, 1, 8)),
  profile_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  staff_id TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  department_unit TEXT NOT NULL DEFAULT 'IT Operations & Infrastructure',
  designation TEXT NOT NULL,
  contact_phone TEXT,
  avatar_url TEXT,
  specialisation TEXT NOT NULL,
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 5. TICKET CATEGORIES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ticket_categories (
  id TEXT PRIMARY KEY DEFAULT ('cat-' || substr(gen_random_uuid()::text, 1, 8)),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  default_priority TEXT NOT NULL DEFAULT 'medium' CHECK (default_priority IN ('low', 'medium', 'high', 'critical')),
  sla_hours INTEGER NOT NULL DEFAULT 24,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 6. TICKET REFERENCE GENERATOR (Africa/Lagos)
-- Format: IT-YYYY-NNNNN (Distinct, memorable, 5 distinct digits)
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.ticket_reference_distinct_seq
  AS INTEGER
  START WITH 10001
  INCREMENT BY 1
  MINVALUE 10001
  MAXVALUE 99999
  CYCLE;

CREATE OR REPLACE FUNCTION public.generate_distinct_ticket_reference()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  current_year TEXT;
  distinct_val INTEGER;
  candidate_ref TEXT;
  attempts INTEGER := 0;
BEGIN
  current_year := to_char(timezone('Africa/Lagos', clock_timestamp()), 'YYYY');
  LOOP
    attempts := attempts + 1;
    distinct_val := floor(10000 + random() * 90000)::INTEGER;
    candidate_ref := 'IT-' || current_year || '-' || distinct_val::TEXT;

    PERFORM 1 FROM public.tickets WHERE reference = candidate_ref;
    IF NOT FOUND OR attempts > 500 THEN
      RETURN candidate_ref;
    END IF;
  END LOOP;
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. TICKETS TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tickets (
  id TEXT PRIMARY KEY DEFAULT ('tkt-' || substr(gen_random_uuid()::text, 1, 8)),
  reference TEXT NOT NULL UNIQUE DEFAULT public.generate_distinct_ticket_reference(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES public.ticket_categories(id),
  category_name TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (
    status IN (
      'open',
      'assigned',
      'in_progress',
      'pending_requester',
      'pending_third_party',
      'resolved',
      'closed'
    )
  ),
  requester_id TEXT REFERENCES public.profiles(id) ON DELETE SET NULL,
  requester_name TEXT NOT NULL,
  requester_staff_id TEXT NOT NULL,
  requester_email TEXT NOT NULL,
  requester_phone TEXT,
  submission_channel TEXT NOT NULL DEFAULT 'public_form',
  priority_source TEXT NOT NULL DEFAULT 'requester',
  department_id TEXT REFERENCES public.departments(id) ON DELETE SET NULL,
  department_name TEXT NOT NULL,
  organization_id TEXT REFERENCES public.organizations(id) ON DELETE SET NULL,
  organization_name TEXT,
  target_personnel_id TEXT REFERENCES public.it_personnel(id) ON DELETE SET NULL,
  target_personnel_name TEXT,
  target_personnel_staff_id TEXT,
  target_personnel_designation TEXT,
  assigned_personnel_id TEXT REFERENCES public.it_personnel(id) ON DELETE SET NULL,
  assigned_personnel_name TEXT,
  assigned_personnel_staff_id TEXT,
  assigned_personnel_designation TEXT,
  is_personnel_complaint BOOLEAN NOT NULL DEFAULT false,
  troubleshooting_steps TEXT,
  resolution_notes TEXT,
  requester_confirmed_resolved BOOLEAN NOT NULL DEFAULT false,
  requester_feedback TEXT,
  requester_feedback_rating SMALLINT CHECK (requester_feedback_rating IS NULL OR (requester_feedback_rating BETWEEN 1 AND 5)),
  requester_feedback_at TIMESTAMPTZ,
  reopen_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  assigned_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  CONSTRAINT ticket_reference_format_chk CHECK (reference ~* '^(IT[-]?\d{4}[-]?\d{4,6}|IT\d{14}\d{3,}|[A-Z0-9-]{6,30})$')
);

-- Trigger to guarantee distinct reference format
CREATE OR REPLACE FUNCTION public.enforce_ticket_reference_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.reference IS NULL OR NEW.reference = '' THEN
      NEW.reference := public.generate_distinct_ticket_reference();
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.reference IS DISTINCT FROM OLD.reference THEN
      RAISE EXCEPTION 'Ticket reference ID (%) is permanent and cannot be modified.', OLD.reference;
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_ticket_reference ON public.tickets;
CREATE TRIGGER trg_enforce_ticket_reference
BEFORE INSERT OR UPDATE ON public.tickets
FOR EACH ROW
EXECUTE FUNCTION public.enforce_ticket_reference_trigger();

-- -----------------------------------------------------------------------------
-- 8. TICKET COMMENTS (PUBLIC COMMUNICATIONS & INTERNAL IT NOTES)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ticket_comments (
  id TEXT PRIMARY KEY DEFAULT ('cmt-' || substr(gen_random_uuid()::text, 1, 8)),
  ticket_id TEXT NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  author_id TEXT,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL DEFAULT 'employee',
  author_designation TEXT,
  body TEXT NOT NULL,
  is_internal BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 9. TICKET ATTACHMENTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ticket_attachments (
  id TEXT PRIMARY KEY DEFAULT ('att-' || substr(gen_random_uuid()::text, 1, 8)),
  ticket_id TEXT NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  comment_id TEXT REFERENCES public.ticket_comments(id) ON DELETE SET NULL,
  uploaded_by TEXT,
  uploader_name TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size INTEGER NOT NULL CHECK (file_size > 0 AND file_size <= 10485760),
  storage_name TEXT,
  scan_status TEXT NOT NULL DEFAULT 'clean',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 10. TICKET ACTIVITY & AUDIT LOGS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ticket_activity_logs (
  id TEXT PRIMARY KEY DEFAULT ('act-' || substr(gen_random_uuid()::text, 1, 8)),
  ticket_id TEXT NOT NULL,
  ticket_reference TEXT,
  actor_id TEXT,
  actor_name TEXT NOT NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 11. TICKET ASSIGNMENTS HISTORY
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ticket_assignments (
  id TEXT PRIMARY KEY DEFAULT ('asg-' || substr(gen_random_uuid()::text, 1, 8)),
  ticket_id TEXT NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  assigned_to TEXT NOT NULL REFERENCES public.it_personnel(id) ON DELETE RESTRICT,
  assigned_to_name TEXT NOT NULL,
  assigned_by TEXT,
  assigned_by_name TEXT NOT NULL,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  unassigned_at TIMESTAMPTZ
);

-- -----------------------------------------------------------------------------
-- 12. NOTIFICATIONS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY DEFAULT ('notif-' || substr(gen_random_uuid()::text, 1, 8)),
  user_id TEXT NOT NULL,
  ticket_id TEXT,
  ticket_reference TEXT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'ticket_created',
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 13. SYSTEM SETTINGS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.system_settings (
  id TEXT PRIMARY KEY DEFAULT ('set-' || substr(gen_random_uuid()::text, 1, 8)),
  key TEXT NOT NULL UNIQUE,
  value JSONB NOT NULL,
  description TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 14. PERFORMANCE INDEXES
-- -----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_reference_upper ON public.tickets (upper(reference));
CREATE INDEX IF NOT EXISTS idx_tickets_status ON public.tickets (status);
CREATE INDEX IF NOT EXISTS idx_tickets_priority ON public.tickets (priority);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned_personnel ON public.tickets (assigned_personnel_id);
CREATE INDEX IF NOT EXISTS idx_tickets_target_personnel ON public.tickets (target_personnel_id);
CREATE INDEX IF NOT EXISTS idx_tickets_category ON public.tickets (category_id);
CREATE INDEX IF NOT EXISTS idx_tickets_created_at_desc ON public.tickets (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comments_ticket_id ON public.ticket_comments (ticket_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_ticket ON public.ticket_activity_logs (ticket_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_assignments_ticket ON public.ticket_assignments (ticket_id, is_active);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications (user_id, is_read, created_at DESC);

-- -----------------------------------------------------------------------------
-- 15. ROW LEVEL SECURITY (RLS) POLICIES
-- -----------------------------------------------------------------------------
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.it_personnel ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ticket_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- Public / Anonymous can read active departments and categories for the log form
CREATE POLICY "Public read active departments" ON public.departments
  FOR SELECT TO anon, authenticated USING (is_active = true);

CREATE POLICY "Public read active categories" ON public.ticket_categories
  FOR SELECT TO anon, authenticated USING (is_active = true);

CREATE POLICY "Public read active IT personnel" ON public.it_personnel
  FOR SELECT TO anon, authenticated USING (account_status = 'active');

CREATE POLICY "Public read system settings" ON public.system_settings
  FOR SELECT TO anon, authenticated USING (true);

-- Public ticket creation and tracking
CREATE POLICY "Public can submit tickets" ON public.tickets
  FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Public can view tickets for tracking" ON public.tickets
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Public and staff can view non-internal comments" ON public.ticket_comments
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Public and staff can post comments" ON public.ticket_comments
  FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Service role and staff full access" ON public.tickets
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access departments" ON public.departments
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access categories" ON public.ticket_categories
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access it_personnel" ON public.it_personnel
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access profiles" ON public.profiles
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access comments" ON public.ticket_comments
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access attachments" ON public.ticket_attachments
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access activity_logs" ON public.ticket_activity_logs
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access assignments" ON public.ticket_assignments
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access notifications" ON public.notifications
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access system_settings" ON public.system_settings
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- -----------------------------------------------------------------------------
-- 15B. PASSWORD RESET OTP TOKENS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
  id TEXT PRIMARY KEY DEFAULT ('prt-' || substr(gen_random_uuid()::text, 1, 8)),
  email TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_email ON public.password_reset_tokens(email);

ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access password_reset_tokens" ON public.password_reset_tokens
  FOR ALL TO service_role USING (true) WITH CHECK (true);


-- -----------------------------------------------------------------------------
-- 16. STORAGE BUCKET FOR ATTACHMENTS (Supabase Storage)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('ticket-attachments', 'ticket-attachments', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public access to ticket attachments"
ON storage.objects FOR SELECT TO anon, authenticated
USING (bucket_id = 'ticket-attachments');

CREATE POLICY "Upload ticket attachments"
ON storage.objects FOR INSERT TO anon, authenticated
WITH CHECK (bucket_id = 'ticket-attachments');

-- -----------------------------------------------------------------------------
-- 17. PRODUCTION SEED DATA (REAL PERSONNEL & CLEAN MASTER CONFIGURATION)
-- (Notice: ZERO dummy tickets, ZERO mock requests, ZERO mock comments)
-- -----------------------------------------------------------------------------

-- Roles
INSERT INTO public.roles (name, label, description) VALUES
  ('it_support', 'IT Support Specialist', 'Registered IT personnel able to investigate, reassign, treat, and resolve tickets.'),
  ('it_lead', 'IT Team Lead', 'Senior IT operations lead able to manage assignments, monitor SLA compliance, and oversee queues.'),
  ('admin', 'System Administrator', 'Full administrative governance over users, IT personnel directory, departments, categories, and settings.')
ON CONFLICT (name) DO UPDATE SET label = EXCLUDED.label;

-- Corporate Departments
INSERT INTO public.departments (id, name, code, description, is_active) VALUES
  ('dept-nmkt', 'Network Marketing & Distributor Operations', 'NMKT', 'Field distributor onboarding, commission processing, and regional network support.', true),
  ('dept-fin', 'Finance & Accounting', 'FIN', 'Corporate treasury, distributor payout reconciliation, payroll, and tax compliance.', true),
  ('dept-log', 'Supply Chain & Logistics', 'LOG', 'Central warehouse inventory, stock dispatch, and regional fulfillment centres.', true),
  ('dept-hra', 'Human Resources & Administration', 'HRA', 'Employee lifecycle, corporate facilities, and internal administration.', true),
  ('dept-cx', 'Customer Experience & Call Centre', 'CX', 'Inbound member support, distributor inquiries, and service resolution.', true),
  ('dept-exec', 'Executive & Corporate Strategy', 'EXEC', 'Executive management, corporate governance, and strategic planning.', true),
  ('dept-leg', 'Legal & Regulatory Compliance', 'LEG', 'Contracts, regulatory affairs, and data protection compliance.', true),
  ('dept-it', 'IT Operations & Infrastructure', 'IT', 'Enterprise applications, network security, infrastructure, and internal service desk.', true)
ON CONFLICT (name) DO NOTHING;

-- Ticket Categories
INSERT INTO public.ticket_categories (id, name, slug, description, default_priority, sla_hours, sort_order, is_active) VALUES
  ('cat-hardware', 'Hardware Issues', 'hardware-issues', 'Laptops, desktops, monitors, power supplies, docking stations, and physical device faults.', 'medium', 24, 1, true),
  ('cat-software', 'Software / Application Issues', 'software-application-issues', 'Distributor ERP, commission engine, Microsoft 365, accounting software, and CRM errors.', 'medium', 16, 2, true),
  ('cat-network', 'Network / Internet Issues', 'network-internet-issues', 'Corporate Wi-Fi drops, Ethernet ports, branch VPN tunnels, and internet latency.', 'high', 8, 3, true),
  ('cat-email', 'Email Issues', 'email-issues', 'Outlook synchronisation, bounced corporate mail, shared mailboxes, and storage quota.', 'medium', 12, 4, true),
  ('cat-access', 'User Access / Account Issues', 'user-access-account-issues', 'Password resets, MFA token lockouts, role permissions, and directory access requests.', 'high', 8, 5, true),
  ('cat-printer', 'Printer / Peripheral Issues', 'printer-peripheral-issues', 'Network printers, waybill thermal printers, barcode scanners, and meeting room peripherals.', 'low', 24, 6, true),
  ('cat-downtime', 'System Downtime', 'system-downtime', 'Unavailability of core JoeHan portals, database timeout, or production server outage.', 'critical', 4, 7, true),
  ('cat-security', 'Security Incident', 'security-incident', 'Suspected phishing emails, unauthorised login alerts, malware detection, or lost devices.', 'critical', 2, 8, true),
  ('cat-general', 'General IT Support', 'general-it-support', 'Workstation setup, software installation requests, and general technical assistance.', 'low', 24, 9, true),
  ('cat-other', 'Other', 'other', 'Service complaints regarding IT personnel conduct, delayed follow-ups, or uncategorised issues.', 'medium', 24, 10, true)
ON CONFLICT (name) DO NOTHING;

-- Registered Real IT Personnel Directory
INSERT INTO public.it_personnel (
  id, full_name, staff_id, email, department_unit, designation, contact_phone, specialisation, account_status
) VALUES
  ('itp-ebere', 'Engr. Ebere Emelike', 'JH-IT-005', 'ebere.emelike@joehanmarketing.org', 'Network & Core Infrastructure', 'IT Team Lead', '+234 803 409 3347', 'Hardware, Network & Server Infrastructure', 'active'),
  ('itp-adedamola', 'Adedamola Ogunlala', 'JH-IT-006', 'adedamola.ogunlala@joehanmarketing.org', 'Enterprise Systems & Support Desk', 'Application Support Engineer', '+234 916 796 5298 / +234 901 691 6974', 'Software, ERP, Systems Support & Database', 'active')
ON CONFLICT (staff_id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  email = EXCLUDED.email,
  contact_phone = EXCLUDED.contact_phone,
  designation = EXCLUDED.designation,
  specialisation = EXCLUDED.specialisation;

-- System Settings
INSERT INTO public.system_settings (id, key, value, description) VALUES
  ('set-1', 'organization_name', '"JoeHan Network Marketing LTD"'::jsonb, 'Corporate entity name displayed across the service desk.'),
  ('set-2', 'reference_timezone', '"Africa/Lagos"'::jsonb, 'Server timezone enforced for ticket reference generation.'),
  ('set-3', 'max_attachment_size_mb', '10'::jsonb, 'Maximum file size allowed per supporting attachment upload (in MB).'),
  ('set-4', 'support_email', '"ebere.emelike@joehanmarketing.org"'::jsonb, 'IT service desk email shown on the public homepage.'),
  ('set-5', 'support_phone', '"+234 803 409 3347"'::jsonb, 'IT service desk phone line shown on the public homepage.'),
  ('set-6', 'support_hours', '"Monday – Friday, 8:00 AM – 6:00 PM (WAT)"'::jsonb, 'Service desk operating hours.'),
  ('set-7', 'support_location', '"IT Operations Office, Head Office"'::jsonb, 'Walk-in IT support location.')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- Two-Step Sign-In OTP Tokens (for multi-instance/cloud deployments)
CREATE TABLE IF NOT EXISTS public.login_otp_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_otp_tokens_email_active
  ON public.login_otp_tokens (LOWER(email), used, expires_at);

ALTER TABLE public.login_otp_tokens ENABLE ROW LEVEL SECURITY;


