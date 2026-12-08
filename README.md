# PropPilot — Institutional Prop Firm Risk & Trading Command Center

PropPilot is a Next.js (App Router, TypeScript) SaaS application built for forex and proprietary trading firm participants, backed by **Supabase** (Auth, PostgreSQL, Storage, RLS), **Google Gemini** (`/api/ai/assistant`), **Direct UPI Billing** (`maathesh10022008@okaxis`), and **Vercel** deployment.

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your credentials:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`

3. **Run Supabase Migration:**
   Execute `supabase/schema.sql` in your Supabase SQL Editor. This provisions all 7 tables, triggers (`on_auth_user_created`, tier limits, role-escalation protection), Row Level Security policies, the `journal-screenshots` storage bucket, and 5 verified prop firm configs.

4. **Promote an Admin User (for Prop Firm Editor & UPI UTR Approval):**
   ```sql
   update public.profiles set role = 'admin' where email = 'your-admin@email.com';
   ```

5. **Run Tests & Build:**
   ```bash
   npm test
   npm run build
   ```
