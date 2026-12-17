# JoeHan IT Service Desk

Enterprise IT Service Desk, Incident Reporting, Ticket Tracking, and Registered IT Personnel Portal built for the internal operations of **JoeHan Network Marketing LTD**.

---

## Authorship & Intellectual Property Notice

> **Designed and built by Adedamola Ogunlala ([collinsogunlala@gmail.com](mailto:collinsogunlala@gmail.com)) to support the IT team at JoeHan Network Marketing LTD.**  
> **Copyright © 2026 Adedamola Ogunlala. All rights reserved.**

- **Exclusive Ownership:** All software source code, system architecture, database schema design, user interface (UI/UX), workflows, and documentation are the exclusive intellectual property of **Adedamola Ogunlala** ([collinsogunlala@gmail.com](mailto:collinsogunlala@gmail.com)).
- **Not Transferable to JoeHan — Permitted for Internal Use:** This product is **not transferable to JoeHan Network Marketing LTD ("JoeHan")**, but **may be used by JoeHan** solely for its internal IT service desk and team operations under a limited, non-exclusive, non-transferable permission of use. Building and deploying this product to support the team does **not** transfer ownership, assign copyright, or constitute a work-made-for-hire transfer to JoeHan.
- **Attribution & Restrictions:** Removing or altering copyright/attribution notices, claiming authorship or ownership, or redistributing, reselling, sublicensing, or white-labeling this software without prior written consent from Adedamola Ogunlala is strictly prohibited.
- **Trademarks & Data:** The "JoeHan" name, corporate logo, and all operational ticket/staff data remain the sole property of **JoeHan Network Marketing LTD**.

See [LICENSE](./LICENSE) and [NOTICE](./NOTICE) for full terms, or view `/legal` in the running application.

---

## Key Capabilities

- **Public Issue Reporting & Tracking (`/`, `/report`, `/track`):** Account-free issue logging with file attachments, specialist routing, anti-bot verification, and reference-based status lookup.
- **IT Operations Workspace (`/it/*`):** Real-time ticket queues, specialist assignment, SLA tracking, internal/public updates, and operational reports.
- **Administrative Governance (`/admin/*`):** User & role management, registered IT personnel directory, departments, categories & priorities, audit logs, and system settings.
- **Automated Email Notifications:** Branded transactional alerts powered by Nodemailer (SMTP) with optional Resend fallback.

---

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables in `.env.local` (see [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) for Supabase setup).
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000` in your browser.
