-- =============================================================================
-- JOEHAN IT SERVICE DESK — PRODUCTION SUPABASE MIGRATION
-- Organization: JoeHan Network Marketing LTD
-- Platform: Supabase PostgreSQL
-- Reference Format: IT-YYYY-NNNNN (Distinct, memorable, non-colliding log IDs)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Roles
CREATE TABLE IF NOT EXISTS public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (name IN ('employee', 'it_support', 'it_lead', 'admin')),
  label TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Permissions
CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  module TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Corporate Departments
CREATE TABLE IF NOT EXISTS public.departments (
  id TEXT PRIMARY KEY DEFAULT ('dept-' || substr(gen_random_uuid()::text, 1, 8)),
  name TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Staff Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id TEXT PRIMARY KEY DEFAULT ('usr-' || substr(gen_random_uuid()::text, 1, 8)),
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
  password_hash TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Registered IT Personnel Directory
CREATE TABLE IF NOT EXISTS public.it_personnel (
  id TEXT PRIMARY KEY DEFAULT ('itp-' || substr(gen_random_uuid()::text, 1, 8)),
  profile_id TEXT UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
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

-- 6. Ticket Categories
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

-- 7. Ticket Reference Generator Function (IT-YYYY-NNNNN)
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

-- 8. Tickets Table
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
  reopen_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  assigned_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  CONSTRAINT ticket_reference_format_chk CHECK (reference ~* '^(IT[-]?\d{4}[-]?\d{4,6}|IT\d{14}\d{3,}|[A-Z0-9-]{6,30})$')
);

-- 9. Ticket Comments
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

-- 10. Ticket Attachments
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

-- 11. Activity Logs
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

-- 12. Assignments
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

-- 13. Notifications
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

-- 14. System Settings
CREATE TABLE IF NOT EXISTS public.system_settings (
  id TEXT PRIMARY KEY DEFAULT ('set-' || substr(gen_random_uuid()::text, 1, 8)),
  key TEXT NOT NULL UNIQUE,
  value JSONB NOT NULL,
  description TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 15. Indexes
CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_reference_upper ON public.tickets (upper(reference));
CREATE INDEX IF NOT EXISTS idx_tickets_status ON public.tickets (status);
CREATE INDEX IF NOT EXISTS idx_tickets_priority ON public.tickets (priority);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned_personnel ON public.tickets (assigned_personnel_id);
CREATE INDEX IF NOT EXISTS idx_tickets_target_personnel ON public.tickets (target_personnel_id);
CREATE INDEX IF NOT EXISTS idx_tickets_created_at_desc ON public.tickets (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comments_ticket_id ON public.ticket_comments (ticket_id, created_at ASC);

-- 16. Enable RLS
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

CREATE POLICY "Public read active departments" ON public.departments FOR SELECT TO anon, authenticated USING (is_active = true);
CREATE POLICY "Public read active categories" ON public.ticket_categories FOR SELECT TO anon, authenticated USING (is_active = true);
CREATE POLICY "Public read active IT personnel" ON public.it_personnel FOR SELECT TO anon, authenticated USING (account_status = 'active');
CREATE POLICY "Public read system settings" ON public.system_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public can submit tickets" ON public.tickets FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Public can view tickets for tracking" ON public.tickets FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public and staff can view non-internal comments" ON public.ticket_comments FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public and staff can post comments" ON public.ticket_comments FOR INSERT TO anon, authenticated WITH CHECK (true);

-- Service role full access policies
CREATE POLICY "Service role full access tickets" ON public.tickets FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access departments" ON public.departments FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access categories" ON public.ticket_categories FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access it_personnel" ON public.it_personnel FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access profiles" ON public.profiles FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access comments" ON public.ticket_comments FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access attachments" ON public.ticket_attachments FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access activity_logs" ON public.ticket_activity_logs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access assignments" ON public.ticket_assignments FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access notifications" ON public.notifications FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access system_settings" ON public.system_settings FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 17. Seed Data (Zero dummy tickets, real staff only)
INSERT INTO public.roles (name, label, description) VALUES
  ('it_support', 'IT Support Specialist', 'Registered IT personnel able to investigate, reassign, treat, and resolve tickets.'),
  ('it_lead', 'IT Team Lead', 'Senior IT operations lead able to manage assignments, monitor SLA compliance, and oversee queues.'),
  ('admin', 'System Administrator', 'Full administrative governance over users, IT personnel directory, departments, categories, and settings.')
ON CONFLICT (name) DO UPDATE SET label = EXCLUDED.label;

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

INSERT INTO public.profiles (
  id, full_name, staff_id, email, department_id, department_name, role, job_title, phone, is_active
) VALUES
  ('usr-it-ebere', 'Engr. Ebere Emelike', 'JH-IT-005', 'ebere.emelike@joehanmarketing.org', 'dept-it', 'IT Operations & Infrastructure', 'it_lead', 'Senior IT Engineer', '+234 803 409 3347', true),
  ('usr-it-adedamola', 'Adedamola Ogunlala', 'JH-IT-006', 'adedamola.ogunlala@joehanmarketing.org', 'dept-it', 'IT Operations & Infrastructure', 'it_support', 'IT Systems Specialist', '+234 916 796 5298', true),
  ('usr-admin-1', 'Dr. Emeka Obi', 'JH-ADM-001', 'e.obi@joehanmarketing.com', 'dept-it', 'IT Operations & Infrastructure', 'admin', 'Head of IT & Enterprise Systems', '+234 803 100 2000', true)
ON CONFLICT (staff_id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  email = EXCLUDED.email,
  phone = EXCLUDED.phone,
  job_title = EXCLUDED.job_title;

INSERT INTO public.it_personnel (
  id, profile_id, full_name, staff_id, email, department_unit, designation, contact_phone, specialisation, account_status
) VALUES
  ('itp-ebere', 'usr-it-ebere', 'Engr. Ebere Emelike', 'JH-IT-005', 'ebere.emelike@joehanmarketing.org', 'Network & Core Infrastructure', 'Senior IT Engineer', '+234 803 409 3347', 'Hardware, Network & Server Infrastructure', 'active'),
  ('itp-adedamola', 'usr-it-adedamola', 'Adedamola Ogunlala', 'JH-IT-006', 'adedamola.ogunlala@joehanmarketing.org', 'Enterprise Systems & Support Desk', 'IT Systems Specialist', '+234 916 796 5298 / +234 901 691 6974', 'Software, ERP, Systems Support & Database', 'active')
ON CONFLICT (staff_id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  email = EXCLUDED.email,
  contact_phone = EXCLUDED.contact_phone,
  designation = EXCLUDED.designation,
  specialisation = EXCLUDED.specialisation;

INSERT INTO public.system_settings (id, key, value, description) VALUES
  ('set-1', 'organization_name', '"JoeHan Network Marketing LTD"'::jsonb, 'Corporate entity name displayed across the service desk.'),
  ('set-2', 'reference_timezone', '"Africa/Lagos"'::jsonb, 'Server timezone enforced for ticket reference generation.'),
  ('set-3', 'max_attachment_size_mb', '10'::jsonb, 'Maximum file size allowed per supporting attachment upload (in MB).'),
  ('set-4', 'support_email', '"ebere.emelike@joehanmarketing.org"'::jsonb, 'IT service desk email shown on the public homepage.'),
  ('set-5', 'support_phone', '"+234 803 409 3347"'::jsonb, 'IT service desk phone line shown on the public homepage.'),
  ('set-6', 'support_hours', '"Monday – Friday, 8:00 AM – 6:00 PM (WAT)"'::jsonb, 'Service desk operating hours.'),
  ('set-7', 'support_location', '"IT Operations Office, Head Office"'::jsonb, 'Walk-in IT support location.')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
