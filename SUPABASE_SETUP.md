# JoeHan IT Service Desk — Supabase Database Setup Guide

This guide walks you through connecting your Supabase database to the JoeHan IT Service Desk software.

---

## 1. Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) and log in.
2. Click **New Project**.
3. Choose your organization, project name (e.g. `joehan-itdesk`), and a strong database password.
4. Select your preferred AWS Region (e.g., `eu-west-1` or `af-south-1`).
5. Click **Create new project**.

---

## 2. Execute the Database Migration

1. In your Supabase Dashboard, open the **SQL Editor** from the left navigation.
2. Click **New Query**.
3. Copy the entire contents of [`supabase/schema.sql`](./supabase/schema.sql) in this repository.
4. Paste it into the SQL Editor and click **Run**.
5. You should see `Success. No rows returned`.

This creates:
- **Tables**: `departments`, `roles`, `permissions`, `profiles`, `it_personnel`, `ticket_categories`, `tickets`, `ticket_comments`, `ticket_attachments`, `ticket_activity_logs`, `ticket_assignments`, `notifications`, `system_settings`, `password_reset_tokens`.
- **Reference Generator**: Automatic atomic generator for high-contrast distinct references (`IT-YYYY-NNNNN`).
- **Row Level Security (RLS)**: Public forms can submit and track tickets; authenticated IT staff have full access.
- **Storage Bucket**: `ticket-attachments` bucket with public read access.
- **Real Seed Data**:
  - Registered IT Personnel: **Engr. Ebere Emelike** (`ebere.emelike@joehanmarketing.org`) and **Adedamola Ogunlala** (`adedamola.ogunlala@joehanmarketing.org`).
  - System Admin: **Dr. Emeka Obi** (`e.obi@joehanmarketing.com`).
  - JoeHan Corporate Departments and Issue Categories.
  - **Zero dummy or mock tickets** (starts 100% clean).

---

## 3. Set Up Environment Variables

In your Supabase project:
1. Navigate to **Project Settings** -> **API**.
2. Copy:
   - **Project URL**
   - **anon / public** API Key
   - **service_role** API Key (Click *Reveal* under service_role)

Open `.env.local` in this project directory and fill in your Supabase keys:

```env
# Supabase Database & Auth Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Open-Source Mailing Platform Configuration (Nodemailer)
# Compatible with Mailpit, MailHog, Postal, Stalwart, Mailcow, or standard SMTP
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_USER=
SMTP_PASS=
SMTP_SECURE=false
SMTP_FROM="JoeHan IT Service Desk" <itdesk@joehanmarketing.org>
```

> [!NOTE]
> **Zero Custom Auth / Session Secrets**:
> Authentication is 100% handled natively by Supabase Auth (`auth.users`).
> Neither `SESSION_SECRET` nor `SEED_STAFF_PASSWORD` is needed in `.env.local`. Passwords, sessions, JWTs, and email recovery are entirely managed by your Supabase database.

---

## 4. Managing Staff Logins in Supabase

You can invite or create IT staff accounts directly in the Supabase Dashboard:
1. Go to **Authentication** -> **Users** -> click **Add user**.
2. Create the user with their official email (e.g. `adedamola.ogunlala@joehanmarketing.org`) and their password.
3. The database trigger automatically creates their matching profile in `public.profiles`.

Alternatively, when using the `service_role` key, the app can automatically provision initial staff accounts upon first login attempt.

---

## 5. Verifying Your Setup

1. Start or restart your development server:
   ```bash
   npm run dev
   ```
2. Open `http://localhost:3000` to submit a test log via the public form.
3. Check your Supabase Dashboard under **Table Editor** -> `tickets` to verify the new ticket was inserted directly into PostgreSQL!

