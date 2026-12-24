import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  Department,
  ITPersonnel,
  LoginOtpToken,
  NotificationItem,
  Organization,
  PasswordResetOtp,
  Permission,
  Profile,
  Role,
  SystemSetting,
  Ticket,
  TicketActivityLog,
  TicketAssignment,
  TicketAttachment,
  TicketCategory,
  TicketComment,
} from '@/types';
import { buildTicketReference } from '@/lib/ticket-reference';
import { hashPassword } from '@/lib/security/password';

const CURRENT_SCHEMA_VERSION = 4;

export interface DatabaseSchema {
  schemaVersion?: number;
  nextSerial: number;
  roles: Role[];
  permissions: Permission[];
  organizations: Organization[];
  departments: Department[];
  profiles: (Profile & { password_hash?: string })[];
  it_personnel: ITPersonnel[];
  ticket_categories: TicketCategory[];
  tickets: Ticket[];
  ticket_comments: TicketComment[];
  ticket_attachments: TicketAttachment[];
  ticket_activity_logs: TicketActivityLog[];
  ticket_assignments: TicketAssignment[];
  notifications: NotificationItem[];
  system_settings: SystemSetting[];
  password_reset_tokens?: PasswordResetOtp[];
  login_otp_tokens?: LoginOtpToken[];
}

const DATA_DIR = path.join(process.cwd(), '.data');
const DB_FILE_PATH = path.join(DATA_DIR, 'joehan-service-desk.db.json');

export function createDefaultOrganizations(): Organization[] {
  return [
    {
      id: 'org-joehan',
      name: 'JoeHan Staff',
      code: 'JH-STAFF',
      kind: 'internal',
      description: 'JoeHan Network Marketing LTD internal staff members.',
      is_active: true,
      created_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'org-uba',
      name: 'UBA',
      code: 'UBA',
      kind: 'client',
      description: 'United Bank for Africa (Client).',
      is_active: true,
      created_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'org-feps',
      name: 'Our FEPs',
      code: 'FEPS',
      kind: 'client',
      description: 'Field Executive Partners (FEPs).',
      is_active: true,
      created_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'org-fidelity',
      name: 'Fidelity',
      code: 'FIDELITY',
      kind: 'client',
      description: 'Fidelity Bank (Client).',
      is_active: true,
      created_at: '2026-01-10T08:00:00.000Z',
    },
  ];
}

function createInitialDatabase(): DatabaseSchema {
  const seedPassword = process.env.SEED_STAFF_PASSWORD?.trim();
  const initialPasswordHash = seedPassword ? hashPassword(seedPassword) : undefined;

  const roles: Role[] = [
    {
      id: 'role-it-support',
      name: 'it_support',
      label: 'IT Support Specialist',
      description: 'Receive assigned tickets, investigate issues, reassign, log notes, and resolve support requests.',
    },
    {
      id: 'role-it-lead',
      name: 'it_lead',
      label: 'IT Team Lead',
      description: 'Oversee support queues, assign tickets to specialists, monitor SLA compliance, and handle escalations.',
    },
    {
      id: 'role-admin',
      name: 'admin',
      label: 'System Administrator',
      description: 'Full administrative governance over users, IT personnel directory, departments, categories, and audit logs.',
    },
  ];

  const permissions: Permission[] = [
    { id: 'perm-1', name: 'tickets.create', module: 'Tickets', description: 'Submit new IT tickets and complaints' },
    { id: 'perm-3', name: 'tickets.view_queue', module: 'IT Workspace', description: 'Access general and assigned IT queues' },
    { id: 'perm-4', name: 'tickets.assign', module: 'IT Workspace', description: 'Assign or reassign tickets to IT personnel' },
    { id: 'perm-5', name: 'tickets.internal_notes', module: 'IT Workspace', description: 'Read and write internal IT-only notes' },
    { id: 'perm-6', name: 'tickets.resolve_close', module: 'IT Workspace', description: 'Transition tickets to Resolved or Closed' },
    { id: 'perm-7', name: 'personnel.manage', module: 'Administration', description: 'Register, edit, activate, or deactivate IT personnel' },
    { id: 'perm-8', name: 'users.manage', module: 'Administration', description: 'Manage staff accounts, roles, and access' },
    { id: 'perm-9', name: 'departments.manage', module: 'Administration', description: 'Create and update corporate departments' },
    { id: 'perm-10', name: 'settings.manage', module: 'Administration', description: 'Configure categories, SLAs, and system settings' },
    { id: 'perm-11', name: 'audit.view', module: 'Administration', description: 'Inspect immutable system activity and audit logs' },
  ];

  const departments: Department[] = [
    {
      id: 'dept-nmkt',
      name: 'Network Marketing & Distributor Operations',
      code: 'NMKT',
      description: 'Field distributor onboarding, commission processing, and regional network support.',
      is_active: true,
      created_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'dept-fin',
      name: 'Finance & Accounting',
      code: 'FIN',
      description: 'Corporate treasury, distributor payout reconciliation, payroll, and tax compliance.',
      is_active: true,
      created_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'dept-log',
      name: 'Supply Chain & Logistics',
      code: 'LOG',
      description: 'Central warehouse inventory, stock dispatch, and regional fulfillment centres.',
      is_active: true,
      created_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'dept-hra',
      name: 'Human Resources & Administration',
      code: 'HRA',
      description: 'Employee lifecycle, corporate facilities, and internal administration.',
      is_active: true,
      created_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'dept-cx',
      name: 'Customer Experience & Call Centre',
      code: 'CX',
      description: 'Inbound member support, distributor inquiries, and service resolution.',
      is_active: true,
      created_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'dept-exec',
      name: 'Executive & Corporate Strategy',
      code: 'EXEC',
      description: 'Executive management, corporate governance, and strategic planning.',
      is_active: true,
      created_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'dept-leg',
      name: 'Legal & Regulatory Compliance',
      code: 'LEG',
      description: 'Contracts, regulatory affairs, and data protection compliance.',
      is_active: true,
      created_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'dept-it',
      name: 'IT Operations & Infrastructure',
      code: 'IT',
      description: 'Enterprise applications, network security, infrastructure, and internal service desk.',
      is_active: true,
      created_at: '2026-01-10T08:00:00.000Z',
    },
  ];

  // Real IT Personnel & Administrator Accounts Only
  const profiles: (Profile & { password_hash?: string })[] = [
    {
      id: 'usr-it-ebere',
      full_name: 'Engr. Ebere Emelike',
      staff_id: 'JH-IT-005',
      email: 'ebere.emelike@joehanmarketing.org',
      department_id: 'dept-it',
      department_name: 'IT Operations & Infrastructure',
      role_id: 'role-it-lead',
      role: 'it_lead',
      job_title: 'IT Team Lead',
      phone: '+234 803 409 3347',
      avatar_url: null,
      is_active: true,
      password_hash: initialPasswordHash,
      created_at: '2026-01-15T09:00:00.000Z',
    },
    {
      id: 'd5ab2845-605d-4293-b00a-a0edfa637fec',
      full_name: 'Adedamola Ogunlala',
      staff_id: 'JH-IT-006',
      email: 'adedamola.ogunlala@joehanmarketing.org',
      department_id: 'dept-it',
      department_name: 'IT Operations & Infrastructure',
      role_id: 'role-admin',
      role: 'admin',
      job_title: 'Application Support Engineer',
      phone: '+234 916 796 5298',
      avatar_url: null,
      is_active: true,
      password_hash: initialPasswordHash,
      created_at: '2026-01-15T09:00:00.000Z',
    },
  ];

  // Real IT Personnel Directory
  const it_personnel: ITPersonnel[] = [
    {
      id: 'itp-ebere',
      profile_id: 'usr-it-ebere',
      full_name: 'Engr. Ebere Emelike',
      staff_id: 'JH-IT-005',
      email: 'ebere.emelike@joehanmarketing.org',
      department_unit: 'Network & Core Infrastructure',
      designation: 'IT Team Lead',
      contact_phone: '+234 803 409 3347',
      avatar_url: null,
      specialisation: 'Hardware, Network & Server Infrastructure',
      account_status: 'active',
      created_at: '2026-01-15T09:00:00.000Z',
      updated_at: '2026-01-15T09:00:00.000Z',
    },
    {
      id: 'itp-adedamola',
      profile_id: 'd5ab2845-605d-4293-b00a-a0edfa637fec',
      full_name: 'Adedamola Ogunlala',
      staff_id: 'JH-IT-006',
      email: 'adedamola.ogunlala@joehanmarketing.org',
      department_unit: 'Enterprise Systems & Support Desk',
      designation: 'Application Support Engineer',
      contact_phone: '+234 916 796 5298 / +234 901 691 6974',
      avatar_url: null,
      specialisation: 'Software, ERP, Systems Support & Database',
      account_status: 'active',
      created_at: '2026-01-15T09:00:00.000Z',
      updated_at: '2026-01-15T09:00:00.000Z',
    },
  ];

  const ticket_categories: TicketCategory[] = [
    {
      id: 'cat-hardware',
      name: 'Hardware Issues',
      slug: 'hardware-issues',
      description: 'Laptops, desktops, monitors, power supplies, docking stations, and physical device faults.',
      default_priority: 'medium',
      sla_hours: 24,
      sort_order: 1,
      is_active: true,
    },
    {
      id: 'cat-software',
      name: 'Software / Application Issues',
      slug: 'software-application-issues',
      description: 'Distributor ERP, commission engine, Microsoft 365, accounting software, and CRM errors.',
      default_priority: 'medium',
      sla_hours: 16,
      sort_order: 2,
      is_active: true,
    },
    {
      id: 'cat-network',
      name: 'Network / Internet Issues',
      slug: 'network-internet-issues',
      description: 'Corporate Wi-Fi drops, Ethernet ports, branch VPN tunnels, and internet latency.',
      default_priority: 'high',
      sla_hours: 8,
      sort_order: 3,
      is_active: true,
    },
    {
      id: 'cat-email',
      name: 'Email Issues',
      slug: 'email-issues',
      description: 'Outlook synchronisation, bounced corporate mail, shared mailboxes, and storage quota.',
      default_priority: 'medium',
      sla_hours: 12,
      sort_order: 4,
      is_active: true,
    },
    {
      id: 'cat-access',
      name: 'User Access / Account Issues',
      slug: 'user-access-account-issues',
      description: 'Password resets, MFA token lockouts, role permissions, and directory access requests.',
      default_priority: 'high',
      sla_hours: 8,
      sort_order: 5,
      is_active: true,
    },
    {
      id: 'cat-printer',
      name: 'Printer / Peripheral Issues',
      slug: 'printer-peripheral-issues',
      description: 'Network printers, waybill thermal printers, barcode scanners, and meeting room peripherals.',
      default_priority: 'low',
      sla_hours: 24,
      sort_order: 6,
      is_active: true,
    },
    {
      id: 'cat-downtime',
      name: 'System Downtime',
      slug: 'system-downtime',
      description: 'Unavailability of core JoeHan portals, database timeout, or production server outage.',
      default_priority: 'critical',
      sla_hours: 4,
      sort_order: 7,
      is_active: true,
    },
    {
      id: 'cat-security',
      name: 'Security Incident',
      slug: 'security-incident',
      description: 'Suspected phishing emails, unauthorised login alerts, malware detection, or lost devices.',
      default_priority: 'critical',
      sla_hours: 2,
      sort_order: 8,
      is_active: true,
    },
    {
      id: 'cat-general',
      name: 'General IT Support',
      slug: 'general-it-support',
      description: 'Workstation setup, software installation requests, and general technical assistance.',
      default_priority: 'low',
      sla_hours: 24,
      sort_order: 9,
      is_active: true,
    },
    {
      id: 'cat-other',
      name: 'Other',
      slug: 'other',
      description: 'Service complaints regarding IT personnel conduct, delayed follow-ups, or uncategorised issues.',
      default_priority: 'medium',
      sla_hours: 24,
      sort_order: 10,
      is_active: true,
    },
  ];

  const system_settings: SystemSetting[] = [
    {
      id: 'set-1',
      key: 'organization_name',
      value: 'JoeHan Network Marketing LTD',
      description: 'Corporate entity name displayed across the service desk.',
      updated_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'set-2',
      key: 'reference_timezone',
      value: 'Africa/Lagos',
      description: 'Server timezone enforced for IT reference generation.',
      updated_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'set-3',
      key: 'max_attachment_size_mb',
      value: 10,
      description: 'Maximum file size allowed per supporting attachment upload (in MB).',
      updated_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'set-4',
      key: 'support_email',
      value: 'ebere.emelike@joehanmarketing.org',
      description: 'IT service desk email shown on the public homepage.',
      updated_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'set-5',
      key: 'support_phone',
      value: '+234 803 409 3347',
      description: 'IT service desk phone line shown on the public homepage.',
      updated_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'set-6',
      key: 'support_hours',
      value: 'Monday – Friday, 8:00 AM – 6:00 PM (WAT)',
      description: 'Service desk operating hours.',
      updated_at: '2026-01-10T08:00:00.000Z',
    },
    {
      id: 'set-7',
      key: 'support_location',
      value: 'IT Operations Office, Head Office',
      description: 'Walk-in IT support location.',
      updated_at: '2026-01-10T08:00:00.000Z',
    },
  ];

  // ZERO dummy tickets, zero dummy comments, zero dummy activities, zero dummy assignments
  return {
    nextSerial: 1,
    roles,
    permissions,
    organizations: createDefaultOrganizations(),
    departments,
    profiles,
    it_personnel,
    ticket_categories,
    tickets: [],
    ticket_comments: [],
    ticket_attachments: [],
    ticket_activity_logs: [],
    ticket_assignments: [],
    notifications: [],
    system_settings,
    password_reset_tokens: [],
  };
}

export function readDatabase(): DatabaseSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE_PATH)) {
      const initial = migrateDatabase(createInitialDatabase());
      writeDatabase(initial);
      return initial;
    }
    const raw = fs.readFileSync(DB_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as DatabaseSchema;
    if (parsed.schemaVersion !== CURRENT_SCHEMA_VERSION) {
      const migrated = migrateDatabase(parsed);
      writeDatabase(migrated);
      return migrated;
    }
    // Non-destructive backfill: ensure default Clients & Organizations exist on upgraded stores
    if (!Array.isArray(parsed.organizations)) {
      parsed.organizations = createDefaultOrganizations();
      writeDatabase(parsed);
    }
    return parsed;
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new Error(`Datastore file is corrupted: ${DB_FILE_PATH}`);
    }
    throw err;
  }
}

/**
 * Migration v4:
 *  - Clears all mock/dummy tickets, dummy comments, dummy activities, dummy assignments.
 *  - Retains only real IT personnel (Engr. Ebere Emelike and Adedamola Ogunlala, plus admin Dr. Emeka Obi).
 *  - Enforces distinct reference generation and Lagos timezone settings.
 */
function migrateDatabase(db: DatabaseSchema): DatabaseSchema {
  const seedPassword = process.env.SEED_STAFF_PASSWORD?.trim();
  const initialPasswordHash = seedPassword ? hashPassword(seedPassword) : undefined;

  // Real staff emails
  const realStaffEmails = new Set([
    'ebere.emelike@joehanmarketing.org',
    'adedamola.ogunlala@joehanmarketing.org',
  ]);

  // Purge dummy tickets (e.g. tkt-1 through tkt-5 legacy seed tickets)
  const isDummyTicket = (t: Ticket) =>
    ['tkt-1', 'tkt-2', 'tkt-3', 'tkt-4', 'tkt-5'].includes(t.id) ||
    t.reference?.startsWith('IT20261101') ||
    t.reference?.startsWith('IT20261030') ||
    t.requester_name === 'Adaeze Nwosu' ||
    t.requester_name === 'Olumide Bakare' ||
    t.requester_name === 'Funke Akintola';

  const dummyTicketIds = new Set(db.tickets.filter(isDummyTicket).map((t) => t.id));

  // Purge dummy tickets & their associated records
  db.tickets = db.tickets.filter((t) => !dummyTicketIds.has(t.id));
  db.ticket_comments = db.ticket_comments.filter((c) => !dummyTicketIds.has(c.ticket_id));
  db.ticket_attachments = db.ticket_attachments.filter((a) => !dummyTicketIds.has(a.ticket_id));
  db.ticket_activity_logs = db.ticket_activity_logs.filter((l) => !dummyTicketIds.has(l.ticket_id));
  db.ticket_assignments = db.ticket_assignments.filter((asg) => !dummyTicketIds.has(asg.ticket_id));
  db.notifications = db.notifications.filter((n) => !n.ticket_id || !dummyTicketIds.has(n.ticket_id));

  // Retain only real IT personnel in directory
  db.it_personnel = [
    {
      id: 'itp-ebere',
      profile_id: 'usr-it-ebere',
      full_name: 'Engr. Ebere Emelike',
      staff_id: 'JH-IT-005',
      email: 'ebere.emelike@joehanmarketing.org',
      department_unit: 'Network & Core Infrastructure',
      designation: 'IT Team Lead',
      contact_phone: '+234 803 409 3347',
      avatar_url: null,
      specialisation: 'Hardware, Network & Server Infrastructure',
      account_status: 'active',
      created_at: '2026-01-15T09:00:00.000Z',
      updated_at: '2026-01-15T09:00:00.000Z',
    },
    {
      id: 'itp-adedamola',
      profile_id: 'd5ab2845-605d-4293-b00a-a0edfa637fec',
      full_name: 'Adedamola Ogunlala',
      staff_id: 'JH-IT-006',
      email: 'adedamola.ogunlala@joehanmarketing.org',
      department_unit: 'Enterprise Systems & Support Desk',
      designation: 'Application Support Engineer',
      contact_phone: '+234 916 796 5298 / +234 901 691 6974',
      avatar_url: null,
      specialisation: 'Software, ERP, Systems Support & Database',
      account_status: 'active',
      created_at: '2026-01-15T09:00:00.000Z',
      updated_at: '2026-01-15T09:00:00.000Z',
    },
  ];

  // Retain only real staff profiles
  db.profiles = [
    {
      id: 'usr-it-ebere',
      full_name: 'Engr. Ebere Emelike',
      staff_id: 'JH-IT-005',
      email: 'ebere.emelike@joehanmarketing.org',
      department_id: 'dept-it',
      department_name: 'IT Operations & Infrastructure',
      role_id: 'role-it-lead',
      role: 'it_lead',
      job_title: 'IT Team Lead',
      phone: '+234 803 409 3347',
      avatar_url: null,
      is_active: true,
      password_hash: initialPasswordHash,
      created_at: '2026-01-15T09:00:00.000Z',
    },
    {
      id: 'd5ab2845-605d-4293-b00a-a0edfa637fec',
      full_name: 'Adedamola Ogunlala',
      staff_id: 'JH-IT-006',
      email: 'adedamola.ogunlala@joehanmarketing.org',
      department_id: 'dept-it',
      department_name: 'IT Operations & Infrastructure',
      role_id: 'role-admin',
      role: 'admin',
      job_title: 'Application Support Engineer',
      phone: '+234 916 796 5298',
      avatar_url: null,
      is_active: true,
      password_hash: initialPasswordHash,
      created_at: '2026-01-15T09:00:00.000Z',
    },
  ];

  // Purge notifications for removed accounts
  db.notifications = db.notifications.filter((n) => realStaffEmails.has(n.user_id) || db.profiles.some((p) => p.id === n.user_id));

  // Category clean names
  const categoryRenames: Record<string, string> = {
    Hardware: 'Hardware Issues',
    'Software / Application': 'Software / Application Issues',
    'Network / Internet': 'Network / Internet Issues',
    'User Access / Account': 'User Access / Account Issues',
    'Printer / Peripheral': 'Printer / Peripheral Issues',
  };
  for (const cat of db.ticket_categories) {
    if (categoryRenames[cat.name]) cat.name = categoryRenames[cat.name];
  }

  // Support details update
  const nowIso = new Date().toISOString();
  const setOrUpdate = (key: string, value: string | number | boolean, description: string) => {
    const existing = db.system_settings.find((s) => s.key === key);
    if (existing) {
      existing.value = value;
      existing.updated_at = nowIso;
    } else {
      db.system_settings.push({ id: generateUuid('set'), key, value, description, updated_at: nowIso });
    }
  };
  setOrUpdate('support_email', 'ebere.emelike@joehanmarketing.org', 'IT service desk email shown on the public homepage.');
  setOrUpdate('support_phone', '+234 803 409 3347', 'IT service desk phone line shown on the public homepage.');
  setOrUpdate('support_hours', 'Monday – Friday, 8:00 AM – 6:00 PM (WAT)', 'Service desk operating hours.');
  setOrUpdate('support_location', 'IT Operations Office, Head Office', 'Walk-in IT support location.');

  if (!db.password_reset_tokens) {
    db.password_reset_tokens = [];
  }
  if (!db.login_otp_tokens) {
    db.login_otp_tokens = [];
  }

  db.schemaVersion = CURRENT_SCHEMA_VERSION;
  return db;
}

export function writeDatabase(db: DatabaseSchema): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tempPath = `${DB_FILE_PATH}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tempPath, DB_FILE_PATH);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EROFS' || code === 'EACCES') {
      console.warn('[Server DB] Local filesystem is read-only; relying on remote database persistence.');
      return;
    }
    throw err;
  }
}

export function mutateDatabase<T>(mutator: (db: DatabaseSchema) => T): T {
  const db = readDatabase();
  const result = mutator(db);
  writeDatabase(db);
  return result;
}

/**
 * Generates an atomic, unique ticket reference on the server in Africa/Lagos timezone:
 * Format: IT-YYYY-XXXXX
 */
export function allocateNextTicketReference(db: DatabaseSchema, now: Date = new Date()): string {
  const existingRefs = new Set(db.tickets.map((t) => t.reference));
  const { reference, nextSerial } = buildTicketReference(db.nextSerial || 1, existingRefs, now);
  db.nextSerial = nextSerial;
  return reference;
}

export function generateUuid(prefix?: string): string {
  const uuid = crypto.randomUUID();
  return prefix ? `${prefix}-${uuid.slice(0, 8)}` : uuid;
}
