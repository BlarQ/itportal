import crypto from 'node:crypto';
import { getSupabaseAdmin } from './admin';

export interface DefaultStaffSeed {
  email: string;
  fullName: string;
  staffId: string;
  role: 'it_lead' | 'it_support' | 'admin';
  jobTitle: string;
  phone: string;
  departmentName: string;
  defaultPassword?: string;
}

export const DEFAULT_STAFF_SEEDS: DefaultStaffSeed[] = [
  {
    email: 'ebere.emelike@joehanmarketing.org',
    fullName: 'Engr. Ebere Emelike',
    staffId: 'JH-IT-005',
    role: 'it_lead',
    jobTitle: 'IT Team Lead',
    phone: '+234 803 409 3347',
    departmentName: 'IT Operations & Infrastructure',
  },
  {
    email: 'adedamola.ogunlala@joehanmarketing.org',
    fullName: 'Adedamola Ogunlala',
    staffId: 'JH-IT-006',
    role: 'admin',
    jobTitle: 'Application Support Engineer',
    phone: '+234 916 796 5298',
    departmentName: 'IT Operations & Infrastructure',
  },
];

/**
 * Ensures that the primary JoeHan IT staff exist in Supabase auth.users.
 * If they do not exist, creates them via Supabase Admin API with email confirmed.
 */
export async function ensureStaffAuthUsersExist(): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin) return;

  try {
    const { data: usersData, error: listError } = await admin.auth.admin.listUsers();
    if (listError) {
      console.warn('[Supabase Auth Admin] Could not list auth users:', listError.message);
      return;
    }

    const existingEmails = new Set((usersData?.users || []).map((u) => u.email?.toLowerCase()));

    for (const seed of DEFAULT_STAFF_SEEDS) {
      if (!existingEmails.has(seed.email.toLowerCase())) {
        const initialPassword =
          seed.defaultPassword ||
          process.env.SEED_STAFF_PASSWORD ||
          crypto.randomBytes(18).toString('base64url');
        const { data: created, error: createError } = await admin.auth.admin.createUser({
          email: seed.email,
          password: initialPassword,
          email_confirm: true,
          user_metadata: {
            full_name: seed.fullName,
            staff_id: seed.staffId,
            role: seed.role,
            job_title: seed.jobTitle,
            phone: seed.phone,
            department_name: seed.departmentName,
          },
        });

        if (createError) {
          console.warn(`[Supabase Auth Admin] Could not seed user ${seed.email}:`, createError.message);
        } else if (created.user) {
          // Upsert matching profile in public.profiles
          await admin.from('profiles').upsert([
            {
              id: created.user.id,
              email: seed.email,
              full_name: seed.fullName,
              staff_id: seed.staffId,
              role: seed.role,
              job_title: seed.jobTitle,
              phone: seed.phone,
              department_name: seed.departmentName,
              is_active: true,
              updated_at: new Date().toISOString(),
            },
          ]);
        }
      }
    }
  } catch (err) {
    console.warn('[Supabase Auth Admin] Exception in ensureStaffAuthUsersExist:', err);
  }
}

