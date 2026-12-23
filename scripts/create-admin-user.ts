import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';

// Parse .env.local manually without external dependencies
const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx !== -1) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

async function main() {
  const email = process.env.ADMIN_SEED_EMAIL || 'adedamola.ogunlala@joehanmarketing.org';
  const password = process.env.ADMIN_SEED_PASSWORD || process.env.SEED_STAFF_PASSWORD;
  if (!password || password.length < 10) {
    console.error('Set ADMIN_SEED_PASSWORD (or SEED_STAFF_PASSWORD) in your environment (min 10 chars) before running this script.');
    process.exit(1);
  }
  const fullName = 'Adedamola Ogunlala';
  const staffId = 'JH-IT-006';
  const role = 'admin';
  const jobTitle = 'Application Support Engineer';
  const departmentName = 'IT Operations & Infrastructure';
  const phone = '+234 916 796 5298';

  console.log(`Checking existing Supabase auth user for ${email}...`);

  const { data: listData, error: listError } = await supabaseAdmin.auth.admin.listUsers();
  if (listError) {
    console.error('Error listing users from Supabase Auth:', listError.message);
    process.exit(1);
  }

  let user = listData.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());

  if (user) {
    console.log(`User found (ID: ${user.id}). Updating password and metadata...`);
    const { data: updated, error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
      user.id,
      {
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          staff_id: staffId,
          role,
          job_title: jobTitle,
          department_name: departmentName,
          phone,
        },
      }
    );
    if (updateError) {
      console.error('Error updating auth user:', updateError.message);
      process.exit(1);
    }
    user = updated.user;
    console.log('Auth user password & metadata updated successfully!');
  } else {
    console.log('User does not exist in Supabase Auth. Creating new user...');
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        staff_id: staffId,
        role,
        job_title: jobTitle,
        department_name: departmentName,
        phone,
      },
    });
    if (createError) {
      console.error('Error creating auth user:', createError.message);
      process.exit(1);
    }
    user = created.user;
    console.log(`Auth user created successfully! (ID: ${user.id})`);
  }

  // Upsert Profile in public.profiles
  console.log('Upserting public.profiles record...');
  const { error: profileError } = await supabaseAdmin.from('profiles').upsert([
    {
      id: user.id,
      email,
      full_name: fullName,
      staff_id: staffId,
      role,
      role_id: 'role-admin',
      job_title: jobTitle,
      department_name: departmentName,
      phone,
      is_active: true,
      updated_at: new Date().toISOString(),
    },
  ]);

  if (profileError) {
    console.warn('Note on public.profiles upsert:', profileError.message);
  } else {
    console.log('Profile upserted successfully in public.profiles.');
  }

  // Upsert IT Personnel in public.it_personnel
  console.log('Upserting public.it_personnel record...');
  const { error: itpError } = await supabaseAdmin.from('it_personnel').upsert([
    {
      id: 'itp-adedamola',
      profile_id: user.id,
      full_name: fullName,
      staff_id: staffId,
      email,
      department_unit: 'Enterprise Systems & Support Desk',
      designation: 'Application Support Engineer',
      contact_phone: '+234 916 796 5298 / +234 901 691 6974',
      specialisation: 'Systems Administration, Infrastructure, ERP & Database Management',
      account_status: 'active',
      updated_at: new Date().toISOString(),
    },
  ]);

  if (itpError) {
    console.warn('Note on public.it_personnel upsert:', itpError.message);
  } else {
    console.log('IT personnel record upserted successfully in public.it_personnel.');
  }

  console.log('\n=============================================');
  console.log('SUCCESS: User successfully configured in Supabase!');
  console.log(`Email:    ${email}`);
  console.log(`Role:     ${role} (System Administrator + IT Personnel)`);
  console.log(`User ID:  ${user.id}`);
  console.log('=============================================\n');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
