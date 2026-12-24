'use server';

import { getCurrentUser } from '@/lib/auth';
import { generateUuid, mutateDatabase, readDatabase } from '@/lib/store/server-db';
import {
  departmentSchema,
  helpDeskConfigSchema,
  itPersonnelSchema,
  organizationSchema,
} from '@/lib/validations';
import { HELP_DESK_SETTING_KEY } from '@/lib/help-desk';
import {
  syncPersonnelToSupabase,
  syncProfileToSupabase,
  deletePersonnelFromSupabase,
  syncOrganizationToSupabase,
  deleteOrganizationFromSupabase,
  syncDepartmentToSupabase,
  deleteDepartmentFromSupabase,
  syncCategoryToSupabase,
  deleteCategoryFromSupabase,
  syncSettingToSupabase,
  syncActivityLogInsertToSupabase,
  clearAllActivityLogsInSupabase,
} from '@/lib/supabase/db';
import type {
  Department,
  HelpDeskConfig,
  ITPersonnel,
  Organization,
  OrganizationKind,
  PersonnelAccountStatus,
  Profile,
  SystemSetting,
  TicketActivityLog,
  TicketCategory,
  TicketPriority,
  UserRole,
} from '@/types';

async function requireAdminSession() {
  const session = await getCurrentUser();
  const isAuthorized = session && ['admin', 'it_lead'].includes(session.profile.role);
  if (!isAuthorized) {
    return { allowed: false as const, error: 'Only IT Team Leads or System Administrators can perform this action.' };
  }
  return { allowed: true as const, profile: session.profile };
}

async function requireStrictAdminSession() {
  const session = await getCurrentUser();
  if (!session || session.profile.role !== 'admin') {
    return { allowed: false as const, error: 'Only a System Administrator can perform this action.' };
  }
  return { allowed: true as const, profile: session.profile };
}

export async function registerITPersonnelAction(rawInput: {
  full_name: string;
  staff_id: string;
  email: string;
  department_unit: string;
  designation: string;
  contact_phone: string;
  specialisation: string;
  account_status: PersonnelAccountStatus;
  role: 'it_support' | 'it_lead';
}): Promise<{ ok: boolean; error?: string; personnel?: ITPersonnel }> {
  const auth = await requireAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const parsed = itPersonnelSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid IT personnel fields.' };
  }

  const data = parsed.data;
  const staffId = data.staff_id.trim().toUpperCase();
  const email = data.email.trim().toLowerCase();
  const assignedRole = rawInput.role === 'it_lead' ? 'it_lead' : 'it_support';

  const res = mutateDatabase((db) => {
    if (db.it_personnel.some((p) => p.staff_id.toUpperCase() === staffId || p.email.toLowerCase() === email)) {
      return { ok: false, error: 'An IT personnel record with this Staff ID or email already exists.' };
    }

    const nowIso = new Date().toISOString();
    let existingProfile = db.profiles.find(
      (p) => p.staff_id.toUpperCase() === staffId || p.email.toLowerCase() === email
    );

    if (!existingProfile) {
      existingProfile = {
        id: generateUuid('usr'),
        full_name: data.full_name.trim(),
        staff_id: staffId,
        email,
        department_id: 'dept-it',
        department_name: data.department_unit.trim(),
        role_id: assignedRole === 'it_lead' ? 'role-it-lead' : 'role-it-support',
        role: assignedRole,
        job_title: data.designation.trim(),
        phone: data.contact_phone.trim(),
        avatar_url: null,
        is_active: data.account_status === 'active',
        created_at: nowIso,
      };
      db.profiles.push(existingProfile);
    } else {
      existingProfile.role = assignedRole;
      existingProfile.role_id = assignedRole === 'it_lead' ? 'role-it-lead' : 'role-it-support';
      existingProfile.job_title = data.designation.trim();
      existingProfile.phone = data.contact_phone.trim();
    }

    const newPersonnel: ITPersonnel = {
      id: generateUuid('itp'),
      profile_id: existingProfile.id,
      full_name: data.full_name.trim(),
      staff_id: staffId,
      email,
      department_unit: data.department_unit.trim(),
      designation: data.designation.trim(),
      contact_phone: data.contact_phone.trim(),
      avatar_url: null,
      specialisation: data.specialisation.trim(),
      account_status: data.account_status,
      created_at: nowIso,
      updated_at: nowIso,
    };

    db.it_personnel.push(newPersonnel);

    db.ticket_activity_logs.unshift({
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'personnel_registered',
      old_value: null,
      new_value: `${newPersonnel.full_name} (${newPersonnel.staff_id})`,
      description: `Registered IT personnel ${newPersonnel.full_name} (${newPersonnel.staff_id}) under ${newPersonnel.department_unit}.`,
      created_at: nowIso,
    });

    return { ok: true, personnel: newPersonnel };
  });

  if (res.ok && res.personnel) {
    try {
      await syncPersonnelToSupabase(res.personnel);
      if (res.personnel.profile_id) {
        const db = readDatabase();
        const p = db.profiles.find((x) => x.id === res.personnel!.profile_id);
        if (p) {
          await syncProfileToSupabase(p);
        }
      }
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in registerITPersonnelAction:', err);
    }
  }

  return res;
}

export async function updateITPersonnelAction(
  id: string,
  rawInput: {
    full_name: string;
    staff_id: string;
    email: string;
    department_unit: string;
    designation: string;
    contact_phone: string;
    specialisation: string;
    account_status: PersonnelAccountStatus;
  }
): Promise<{ ok: boolean; error?: string; personnel?: ITPersonnel }> {
  const auth = await requireAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const parsed = itPersonnelSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid IT personnel fields.' };
  }

  const data = parsed.data;

  const res = mutateDatabase((db) => {
    const record = db.it_personnel.find((p) => p.id === id || p.email.toLowerCase() === data.email.toLowerCase());
    if (!record) {
      return { ok: false, error: 'IT personnel record not found.' };
    }

    const nowIso = new Date().toISOString();
    record.full_name = data.full_name.trim();
    record.staff_id = data.staff_id.trim().toUpperCase();
    record.email = data.email.trim().toLowerCase();
    record.department_unit = data.department_unit.trim();
    record.designation = data.designation.trim();
    record.contact_phone = data.contact_phone.trim();
    record.specialisation = data.specialisation.trim();
    record.account_status = data.account_status;
    record.updated_at = nowIso;

    const linkedProfile = db.profiles.find(
      (p) => (record.profile_id && p.id === record.profile_id) || p.email.toLowerCase() === record.email.toLowerCase()
    );
    if (linkedProfile) {
      linkedProfile.full_name = record.full_name;
      linkedProfile.staff_id = record.staff_id;
      linkedProfile.email = record.email;
      linkedProfile.job_title = record.designation;
      linkedProfile.phone = record.contact_phone;
    }

    db.ticket_activity_logs.unshift({
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'personnel_updated',
      old_value: null,
      new_value: `${record.full_name} (${record.account_status})`,
      description: `Updated IT personnel profile for ${record.full_name} (${record.staff_id}).`,
      created_at: nowIso,
    });

    return { ok: true, personnel: record };
  });

  if (res.ok && res.personnel) {
    try {
      const db = readDatabase();
      const p = db.profiles.find(
        (x) => (res.personnel!.profile_id && x.id === res.personnel!.profile_id) || x.email.toLowerCase() === res.personnel!.email.toLowerCase()
      );
      if (p) {
        await syncProfileToSupabase(p);
      }
      await syncPersonnelToSupabase(res.personnel);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in updateITPersonnelAction:', err);
    }
  }

  return res;
}

export async function toggleITPersonnelStatusAction(
  id: string
): Promise<{ ok: boolean; error?: string; personnel?: ITPersonnel }> {
  const auth = await requireAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const res = mutateDatabase((db) => {
    const record = db.it_personnel.find((p) => p.id === id);
    if (!record) {
      return { ok: false, error: 'IT personnel record not found.' };
    }

    const oldStatus = record.account_status;
    const newStatus: PersonnelAccountStatus = oldStatus === 'active' ? 'inactive' : 'active';
    const nowIso = new Date().toISOString();

    record.account_status = newStatus;
    record.updated_at = nowIso;

    // Keep linked profile is_active in sync
    const linkedProfile = db.profiles.find(
      (p) => p.id === record.profile_id || p.email.toLowerCase() === record.email.toLowerCase()
    );
    if (linkedProfile) {
      linkedProfile.is_active = newStatus === 'active';
    }

    db.ticket_activity_logs.unshift({
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'personnel_status_changed',
      old_value: oldStatus,
      new_value: newStatus,
      description: `Changed IT personnel status for ${record.full_name} (${record.staff_id}) to ${newStatus.toUpperCase()}.`,
      created_at: nowIso,
    });

    return { ok: true, personnel: record };
  });

  if (res.ok && res.personnel) {
    try {
      const db = readDatabase();
      const p = db.profiles.find(
        (x) => (res.personnel!.profile_id && x.id === res.personnel!.profile_id) || x.email.toLowerCase() === res.personnel!.email.toLowerCase()
      );
      if (p) {
        await syncProfileToSupabase(p);
      }
      await syncPersonnelToSupabase(res.personnel);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in toggleITPersonnelStatusAction:', err);
    }
  }

  return res;
}

export async function deleteITPersonnelAction(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const res = mutateDatabase((db) => {
    const idx = db.it_personnel.findIndex((p) => p.id === id);
    if (idx === -1) {
      return { ok: false, error: 'IT personnel record not found.' };
    }

    const [removed] = db.it_personnel.splice(idx, 1);

    // Unlink open tickets assigned to removed personnel
    for (const tkt of db.tickets) {
      if (tkt.assigned_personnel_id === removed.id && !['resolved', 'closed'].includes(tkt.status)) {
        tkt.assigned_personnel_id = null;
        tkt.assigned_personnel_name = null;
        tkt.assigned_personnel_staff_id = null;
        tkt.assigned_personnel_designation = null;
        tkt.status = 'open';
      }
    }

    db.ticket_activity_logs.unshift({
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'personnel_removed',
      old_value: `${removed.full_name} (${removed.staff_id})`,
      new_value: 'Removed',
      description: `Removed ${removed.full_name} (${removed.staff_id}) from the Registered IT Personnel Directory.`,
      created_at: new Date().toISOString(),
    });

    return { ok: true };
  });

  if (res.ok) {
    try {
      await deletePersonnelFromSupabase(id);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in deleteITPersonnelAction:', err);
    }
  }

  return res;
}

export async function createDepartmentAction(rawInput: {
  name: string;
  code: string;
  description?: string;
}): Promise<{ ok: boolean; error?: string; department?: Department }> {
  const auth = await requireAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const parsed = departmentSchema.safeParse({ ...rawInput, is_active: true });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid department details.' };
  }

  const data = parsed.data;
  const code = data.code.trim().toUpperCase();

  const res = mutateDatabase((db) => {
    if (db.departments.some((d) => d.code.toUpperCase() === code || d.name.toLowerCase() === data.name.trim().toLowerCase())) {
      return { ok: false, error: 'A department with this name or code already exists.' };
    }

    const nowIso = new Date().toISOString();
    const dept: Department = {
      id: generateUuid('dept'),
      name: data.name.trim(),
      code,
      description: data.description?.trim() || null,
      is_active: true,
      created_at: nowIso,
    };

    db.departments.push(dept);

    db.ticket_activity_logs.unshift({
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'department_created',
      old_value: null,
      new_value: `${dept.name} (${dept.code})`,
      description: `Created corporate department "${dept.name}" [${dept.code}].`,
      created_at: nowIso,
    });

    return { ok: true, department: dept };
  });

  if (res.ok && res.department) {
    try {
      await syncDepartmentToSupabase(res.department);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in createDepartmentAction:', err);
    }
  }

  return res;
}

export async function toggleDepartmentStatusAction(
  departmentId: string
): Promise<{ ok: boolean; error?: string; department?: Department }> {
  const auth = await requireAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const res = mutateDatabase((db) => {
    const dept = db.departments.find((d) => d.id === departmentId);
    if (!dept) {
      return { ok: false, error: 'Department not found.' };
    }
    dept.is_active = !dept.is_active;
    return { ok: true, department: dept };
  });

  if (res.ok && res.department) {
    try {
      await syncDepartmentToSupabase(res.department);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in toggleDepartmentStatusAction:', err);
    }
  }

  return res;
}

export async function updateDepartmentAction(
  id: string,
  rawInput: {
    name: string;
    code: string;
    description?: string;
    is_active?: boolean;
  }
): Promise<{ ok: boolean; error?: string; department?: Department }> {
  const auth = await requireAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const parsed = departmentSchema.safeParse({
    name: rawInput.name,
    code: rawInput.code,
    description: rawInput.description,
    is_active: rawInput.is_active ?? true,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid department details.' };
  }

  const data = parsed.data;
  const code = data.code.trim().toUpperCase();

  const res = mutateDatabase((db) => {
    const dept = db.departments.find((d) => d.id === id);
    if (!dept) {
      return { ok: false, error: 'Department not found.' };
    }

    if (
      db.departments.some(
        (d) =>
          d.id !== id &&
          (d.code.toUpperCase() === code || d.name.toLowerCase() === data.name.trim().toLowerCase())
      )
    ) {
      return { ok: false, error: 'Another department with this name or code already exists.' };
    }

    const oldName = dept.name;
    dept.name = data.name.trim();
    dept.code = code;
    dept.description = data.description?.trim() || null;
    if (typeof rawInput.is_active === 'boolean') {
      dept.is_active = rawInput.is_active;
    }

    // Keep department_name in sync across profiles & tickets
    for (const p of db.profiles) {
      if (p.department_id === dept.id) {
        p.department_name = dept.name;
      }
    }
    for (const t of db.tickets) {
      if (t.department_id === dept.id) {
        t.department_name = dept.name;
      }
    }

    db.ticket_activity_logs.unshift({
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'department_updated',
      old_value: oldName,
      new_value: `${dept.name} (${dept.code})`,
      description: `Updated corporate department "${dept.name}" [${dept.code}].`,
      created_at: new Date().toISOString(),
    });

    return { ok: true, department: dept };
  });

  if (res.ok && res.department) {
    try {
      await syncDepartmentToSupabase(res.department);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in updateDepartmentAction:', err);
    }
  }

  return res;
}

export async function deleteDepartmentAction(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  let deletedDept: Department | undefined;

  const res = mutateDatabase((db) => {
    const idx = db.departments.findIndex((d) => d.id === id);
    if (idx === -1) {
      return { ok: false, error: 'Department not found.' };
    }

    const [dept] = db.departments.splice(idx, 1);
    deletedDept = dept;

    // Unlink from profiles and tickets
    for (const p of db.profiles) {
      if (p.department_id === id) {
        p.department_id = null;
      }
    }
    for (const t of db.tickets) {
      if (t.department_id === id) {
        t.department_id = null;
      }
    }

    db.ticket_activity_logs.unshift({
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'department_deleted',
      old_value: `${dept.name} (${dept.code})`,
      new_value: 'Deleted',
      description: `Deleted corporate department "${dept.name}" [${dept.code}].`,
      created_at: new Date().toISOString(),
    });

    return { ok: true };
  });

  if (res.ok && deletedDept) {
    try {
      await deleteDepartmentFromSupabase(id);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in deleteDepartmentAction:', err);
    }
  }

  return res;
}

export async function createTicketCategoryAction(input: {
  name: string;
  description: string;
  default_priority: TicketPriority;
  sla_hours: number;
}): Promise<{ ok: boolean; error?: string; category?: TicketCategory }> {
  const auth = await requireAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const trimmedName = input.name.trim();
  if (trimmedName.length < 2) {
    return { ok: false, error: 'Category name is required.' };
  }

  const res = mutateDatabase((db) => {
    const slug = trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (db.ticket_categories.some((c) => c.slug === slug)) {
      return { ok: false, error: 'A category with this name already exists.' };
    }

    const cat: TicketCategory = {
      id: generateUuid('cat'),
      name: trimmedName,
      slug,
      description: input.description.trim() || null,
      default_priority: input.default_priority,
      sla_hours: Math.max(1, Number(input.sla_hours) || 24),
      sort_order: db.ticket_categories.length + 1,
      is_active: true,
    };

    db.ticket_categories.push(cat);
    return { ok: true, category: cat };
  });

  if (res.ok && res.category) {
    try {
      await syncCategoryToSupabase(res.category);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in createTicketCategoryAction:', err);
    }
  }

  return res;
}

export async function toggleCategoryStatusAction(
  categoryId: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  let toggledCat: TicketCategory | undefined;

  const res = mutateDatabase((db) => {
    const cat = db.ticket_categories.find((c) => c.id === categoryId);
    if (!cat) {
      return { ok: false, error: 'Category not found.' };
    }
    cat.is_active = !cat.is_active;
    toggledCat = cat;
    return { ok: true };
  });

  if (res.ok && toggledCat) {
    try {
      await syncCategoryToSupabase(toggledCat);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in toggleCategoryStatusAction:', err);
    }
  }

  return res;
}

export async function updateTicketCategoryAction(
  id: string,
  input: {
    name: string;
    description: string;
    default_priority: TicketPriority;
    sla_hours: number;
    is_active?: boolean;
  }
): Promise<{ ok: boolean; error?: string; category?: TicketCategory }> {
  const auth = await requireAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const trimmedName = input.name.trim();
  if (trimmedName.length < 2) {
    return { ok: false, error: 'Category name is required.' };
  }

  const res = mutateDatabase((db) => {
    const cat = db.ticket_categories.find((c) => c.id === id);
    if (!cat) {
      return { ok: false, error: 'Category not found.' };
    }

    const slug = trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (db.ticket_categories.some((c) => c.id !== id && c.slug === slug)) {
      return { ok: false, error: 'Another category with this name already exists.' };
    }

    const oldName = cat.name;
    cat.name = trimmedName;
    cat.slug = slug;
    cat.description = input.description.trim() || null;
    cat.default_priority = input.default_priority;
    cat.sla_hours = Math.max(1, Number(input.sla_hours) || 24);
    if (typeof input.is_active === 'boolean') {
      cat.is_active = input.is_active;
    }

    // Keep ticket category_name in sync
    for (const t of db.tickets) {
      if (t.category_id === cat.id) {
        t.category_name = cat.name;
      }
    }

    db.ticket_activity_logs.unshift({
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'category_updated',
      old_value: oldName,
      new_value: cat.name,
      description: `Updated issue category "${cat.name}".`,
      created_at: new Date().toISOString(),
    });

    return { ok: true, category: cat };
  });

  if (res.ok && res.category) {
    try {
      await syncCategoryToSupabase(res.category);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in updateTicketCategoryAction:', err);
    }
  }

  return res;
}

export async function deleteTicketCategoryAction(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  let deletedCat: TicketCategory | undefined;

  const res = mutateDatabase((db) => {
    const idx = db.ticket_categories.findIndex((c) => c.id === id);
    if (idx === -1) {
      return { ok: false, error: 'Category not found.' };
    }

    const cat = db.ticket_categories[idx];
    const linkedTickets = db.tickets.filter((t) => t.category_id === id).length;
    if (linkedTickets > 0) {
      return {
        ok: false,
        error: `Cannot delete "${cat.name}" because ${linkedTickets} ticket(s) are logged under this category. Deactivate it instead to preserve audit history.`,
      };
    }

    db.ticket_categories.splice(idx, 1);
    deletedCat = cat;

    db.ticket_activity_logs.unshift({
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'category_deleted',
      old_value: cat.name,
      new_value: 'Deleted',
      description: `Deleted issue category "${cat.name}".`,
      created_at: new Date().toISOString(),
    });

    return { ok: true };
  });

  if (res.ok && deletedCat) {
    try {
      await deleteCategoryFromSupabase(id);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in deleteTicketCategoryAction:', err);
    }
  }

  return res;
}

export async function updateUserRoleAndStatusAction(input: {
  userId: string;
  role: UserRole;
  departmentId?: string;
  isActive: boolean;
}): Promise<{ ok: boolean; error?: string; user?: Profile }> {
  const auth = await requireStrictAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  let updatedItp: ITPersonnel | undefined;

  const res = mutateDatabase((db) => {
    const user = db.profiles.find((p) => p.id === input.userId);
    if (!user) {
      return { ok: false, error: 'User profile not found.' };
    }

    // Prevent demoting or deactivating the last active System Administrator
    const losingAdminAccess = user.role === 'admin' && (input.role !== 'admin' || !input.isActive);
    if (losingAdminAccess) {
      const otherActiveAdmins = db.profiles.filter(
        (p) => p.id !== user.id && p.role === 'admin' && p.is_active
      );
      if (otherActiveAdmins.length === 0) {
        return {
          ok: false,
          error: 'Cannot remove or deactivate the last active System Administrator account.',
        };
      }
    }

    const oldRole = user.role;
    const dept = input.departmentId ? db.departments.find((d) => d.id === input.departmentId) : undefined;

    user.role = input.role;
    user.role_id = `role-${input.role.replace('_', '-')}`;
    user.is_active = input.isActive;
    if (dept) {
      user.department_id = dept.id;
      user.department_name = dept.name;
    } else if (!user.department_name) {
      user.department_name = 'IT Support';
    }

    // Keep linked IT personnel account_status in sync
    const linkedItp = db.it_personnel.find(
      (p) => p.profile_id === user.id || p.email.toLowerCase() === user.email.toLowerCase()
    );
    if (linkedItp) {
      linkedItp.account_status = input.isActive ? 'active' : 'inactive';
      linkedItp.updated_at = new Date().toISOString();
      updatedItp = linkedItp;
    }

    db.ticket_activity_logs.unshift({
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'user_role_updated',
      old_value: oldRole,
      new_value: `${input.role} (${input.isActive ? 'Active' : 'Suspended'})`,
      description: `Updated ${user.full_name} (${user.staff_id}) role to ${input.role} and status to ${input.isActive ? 'Active' : 'Inactive'
        }.`,
      created_at: new Date().toISOString(),
    });

    const { password_hash: _unused, ...cleanUser } = user;
    return { ok: true, user: cleanUser };
  });

  if (res.ok && res.user) {
    try {
      await syncProfileToSupabase(res.user);
      if (updatedItp) {
        await syncPersonnelToSupabase(updatedItp);
      }
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in updateUserRoleAndStatusAction:', err);
    }
  }

  return res;
}

export async function updateSystemSettingAction(input: {
  key: string;
  value: string | number | boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireStrictAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  let updatedSetting: import('@/types').SystemSetting | undefined;

  const res = mutateDatabase((db) => {
    const setting = db.system_settings.find((s) => s.key === input.key);
    if (!setting) {
      return { ok: false, error: 'Setting key not found.' };
    }
    setting.value = input.value;
    setting.updated_at = new Date().toISOString();
    updatedSetting = setting;
    return { ok: true };
  });

  if (res.ok && updatedSetting) {
    try {
      await syncSettingToSupabase(updatedSetting);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in updateSystemSettingAction:', err);
    }
  }

  return res;
}

export async function updateHelpDeskConfigAction(
  rawInput: HelpDeskConfig
): Promise<{ ok: boolean; error?: string; config?: HelpDeskConfig }> {
  const auth = await requireStrictAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const parsed = helpDeskConfigSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Invalid Help Desk contact details.',
    };
  }

  const cleanConfig: HelpDeskConfig = {
    title: parsed.data.title.trim(),
    subtitle: parsed.data.subtitle.trim(),
    contacts: parsed.data.contacts.map((c, idx) => ({
      id: c.id.trim() || `hd-${idx + 1}`,
      name: c.name.trim(),
      position: c.position.trim(),
      hotline: c.hotline.trim(),
      email: c.email.trim().toLowerCase(),
    })),
  };

  let savedSetting: SystemSetting | undefined;
  let createdLog: TicketActivityLog | undefined;

  const res = mutateDatabase((db) => {
    const nowIso = new Date().toISOString();
    const serialized = JSON.stringify(cleanConfig);
    let setting = db.system_settings.find((s) => s.key === HELP_DESK_SETTING_KEY);

    if (setting) {
      setting.value = serialized;
      setting.updated_at = nowIso;
    } else {
      setting = {
        id: generateUuid('set'),
        key: HELP_DESK_SETTING_KEY,
        value: serialized,
        description: 'Public IT Support Help Desk emergency contact cards displayed on the Help tab.',
        updated_at: nowIso,
      };
      db.system_settings.push(setting);
    }
    savedSetting = { ...setting };

    createdLog = {
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'help_desk_updated',
      old_value: null,
      new_value: `${cleanConfig.contacts.length} contact(s)`,
      description: `Updated public IT Support Help Desk contact details (${cleanConfig.contacts.map((c) => c.name).join(', ')}).`,
      created_at: nowIso,
    };
    db.ticket_activity_logs.unshift(createdLog);

    return { ok: true, config: cleanConfig };
  });

  if (res.ok && savedSetting) {
    try {
      await syncSettingToSupabase(savedSetting);
      if (createdLog) await syncActivityLogInsertToSupabase(createdLog);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in updateHelpDeskConfigAction:', err);
    }
  }

  return res;
}

export async function clearAllAuditLogsAction(): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireStrictAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  // Clear in local JSON store
  mutateDatabase((db) => {
    db.ticket_activity_logs = [];
    return { ok: true };
  });

  // Clear in Supabase
  try {
    await clearAllActivityLogsInSupabase();
  } catch (err) {
    console.error('[Admin Action] Failed to clear activity logs in Supabase:', err);
  }

  return { ok: true };
}

export async function createOrganizationAction(rawInput: {
  name: string;
  code: string;
  kind?: OrganizationKind;
  description?: string;
}): Promise<{ ok: boolean; error?: string; organization?: Organization }> {
  const auth = await requireStrictAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const parsed = organizationSchema.safeParse({
    ...rawInput,
    kind: rawInput.kind || 'client',
    is_active: true,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid organization details.' };
  }

  let createdLog: TicketActivityLog | undefined;

  const res = mutateDatabase((db) => {
    if (!Array.isArray(db.organizations)) db.organizations = [];

    const cleanName = parsed.data.name.trim();
    const cleanCode = parsed.data.code.trim().toUpperCase();

    if (
      db.organizations.some(
        (o) =>
          o.name.toLowerCase() === cleanName.toLowerCase() ||
          o.code.toUpperCase() === cleanCode
      )
    ) {
      return {
        ok: false,
        error: 'An organization or client with that name or code already exists.',
      };
    }

    const nowIso = new Date().toISOString();
    const org: Organization = {
      id: generateUuid('org'),
      name: cleanName,
      code: cleanCode,
      kind: parsed.data.kind,
      description: parsed.data.description?.trim() || null,
      is_active: true,
      created_at: nowIso,
    };

    db.organizations.push(org);

    createdLog = {
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'organization_created',
      old_value: null,
      new_value: `${org.name} (${org.code})`,
      description: `Added ${org.kind === 'internal' ? 'internal staff group' : 'client organization'} "${org.name}" (${org.code}).`,
      created_at: nowIso,
    };
    db.ticket_activity_logs.unshift(createdLog);

    return { ok: true, organization: org };
  });

  if (res.ok && res.organization) {
    try {
      await syncOrganizationToSupabase(res.organization);
      if (createdLog) await syncActivityLogInsertToSupabase(createdLog);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in createOrganizationAction:', err);
    }
  }

  return res;
}

export async function updateOrganizationAction(
  id: string,
  rawInput: {
    name: string;
    code: string;
    kind: OrganizationKind;
    description?: string;
    is_active: boolean;
  }
): Promise<{ ok: boolean; error?: string; organization?: Organization }> {
  const auth = await requireStrictAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  const parsed = organizationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Invalid organization details.' };
  }

  let createdLog: TicketActivityLog | undefined;

  const res = mutateDatabase((db) => {
    if (!Array.isArray(db.organizations)) db.organizations = [];
    const org = db.organizations.find((o) => o.id === id);
    if (!org) return { ok: false, error: 'Organization / client not found.' };

    const cleanName = parsed.data.name.trim();
    const cleanCode = parsed.data.code.trim().toUpperCase();

    if (
      db.organizations.some(
        (o) =>
          o.id !== id &&
          (o.name.toLowerCase() === cleanName.toLowerCase() ||
            o.code.toUpperCase() === cleanCode)
      )
    ) {
      return {
        ok: false,
        error: 'Another organization or client already uses that name or code.',
      };
    }

    if (!parsed.data.is_active) {
      const otherActive = db.organizations.filter((o) => o.id !== id && o.is_active).length;
      if (otherActive === 0) {
        return {
          ok: false,
          error: 'At least one active organization or client option must remain enabled.',
        };
      }
    }

    const oldName = org.name;
    org.name = cleanName;
    org.code = cleanCode;
    org.kind = parsed.data.kind;
    org.description = parsed.data.description?.trim() || null;
    org.is_active = parsed.data.is_active;

    // Keep linked tickets' displayed organization_name in sync when renamed
    if (oldName !== cleanName) {
      for (const t of db.tickets) {
        if (t.organization_id === org.id) {
          t.organization_name = cleanName;
        }
      }
    }

    createdLog = {
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'organization_updated',
      old_value: oldName,
      new_value: `${org.name} (${org.is_active ? 'Active' : 'Inactive'})`,
      description: `Updated organization / client "${org.name}" (${org.code}).`,
      created_at: new Date().toISOString(),
    };
    db.ticket_activity_logs.unshift(createdLog);

    return { ok: true, organization: { ...org } };
  });

  if (res.ok && res.organization) {
    try {
      await syncOrganizationToSupabase(res.organization);
      if (createdLog) await syncActivityLogInsertToSupabase(createdLog);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in updateOrganizationAction:', err);
    }
  }

  return res;
}

export async function toggleOrganizationStatusAction(
  id: string
): Promise<{ ok: boolean; error?: string; organization?: Organization }> {
  const auth = await requireStrictAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  let updatedOrg: Organization | undefined;

  const res = mutateDatabase((db) => {
    if (!Array.isArray(db.organizations)) db.organizations = [];
    const org = db.organizations.find((o) => o.id === id);
    if (!org) return { ok: false, error: 'Organization / client not found.' };

    if (org.is_active) {
      const otherActive = db.organizations.filter((o) => o.id !== id && o.is_active).length;
      if (otherActive === 0) {
        return {
          ok: false,
          error: 'At least one active organization or client option must remain enabled.',
        };
      }
    }

    org.is_active = !org.is_active;
    updatedOrg = { ...org };
    return { ok: true, organization: updatedOrg };
  });

  if (res.ok && updatedOrg) {
    try {
      await syncOrganizationToSupabase(updatedOrg);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in toggleOrganizationStatusAction:', err);
    }
  }

  return res;
}

export async function deleteOrganizationAction(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireStrictAdminSession();
  if (!auth.allowed) {
    return { ok: false, error: auth.error };
  }

  let deletedOrg: Organization | undefined;
  let createdLog: TicketActivityLog | undefined;

  const res = mutateDatabase((db) => {
    if (!Array.isArray(db.organizations)) db.organizations = [];
    const idx = db.organizations.findIndex((o) => o.id === id);
    if (idx === -1) return { ok: false, error: 'Organization / client not found.' };

    const org = db.organizations[idx];
    const remainingActive = db.organizations.filter((o) => o.id !== id && o.is_active).length;
    if (remainingActive === 0) {
      return {
        ok: false,
        error:
          'Cannot remove the last active organization / client option. Add or activate another option first.',
      };
    }

    db.organizations.splice(idx, 1);
    deletedOrg = org;

    // Preserve organization_name text on historical tickets while unlinking the deleted ID
    for (const t of db.tickets) {
      if (t.organization_id === id) {
        t.organization_id = null;
        if (!t.organization_name) t.organization_name = org.name;
      }
    }

    createdLog = {
      id: generateUuid('act'),
      ticket_id: 'system-audit',
      actor_id: auth.profile.id,
      actor_name: auth.profile.full_name,
      actor_role: auth.profile.role,
      action: 'organization_deleted',
      old_value: `${org.name} (${org.code})`,
      new_value: 'Removed',
      description: `Removed organization / client option "${org.name}" (${org.code}).`,
      created_at: new Date().toISOString(),
    };
    db.ticket_activity_logs.unshift(createdLog);

    return { ok: true };
  });

  if (res.ok && deletedOrg) {
    try {
      await deleteOrganizationFromSupabase(id);
      if (createdLog) await syncActivityLogInsertToSupabase(createdLog);
    } catch (err) {
      console.error('[Admin Action] Supabase sync error in deleteOrganizationAction:', err);
    }
  }

  return res;
}
