# SmartERP

SmartERP is a multi-tenant ERP starter with a Next.js web app, Supabase authentication and PostgreSQL schema, and an Expo/React Native client scaffold in `mobile/`.

## Web app setup

1. Install Node.js 20.9 or later and npm.
2. Copy `.env.example` to `.env.local` and set the Supabase project URL and publishable key.
3. In Supabase, run **all** SQL migrations in `supabase/migrations/` in filename order. The migrations grant the authenticated role table privileges required by the app; Row Level Security policies continue to restrict which rows each user can access. If the initial schema was already applied, run the profile backfill and table-grants migrations so existing Auth users receive profile rows and the app can query them.
4. Create the first user in **Supabase Dashboard → Authentication → Users**. Use that user's UUID to grant the initial superadmin role in the SQL editor:

   ```sql
   update public.profiles
   set role = 'superadmin'
   where user_id = 'AUTH_USER_UUID';
   ```

5. Run `npm run dev`, then open `http://localhost:3000`.

The profile backfill is safe to run more than once. If the dashboard still reports a profile query error, check the Next.js server terminal for the Supabase error code and details; `42P01`/`PGRST205` indicate that the profiles table is missing or not exposed to the API, while `42501` indicates a database permission/RLS issue.

The login uses Supabase Auth email and password. No default credentials are seeded or embedded in the app. Create company-admin accounts through a trusted server-side provisioning flow when the company-management pages are implemented; never expose a Supabase service-role key in the browser or commit it to source control.

## Deploy to Vercel

Import this repository into Vercel, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as project environment variables, and deploy. Apply database changes to Supabase separately before using the deployed app.

## Database boundaries

Tenant-owned records (profiles, companies, and roles) carry organization/company scope and are protected with PostgreSQL Row Level Security. Shared lookup catalogs such as the module and page registry are global by design; tenant IDs do not apply to those shared definitions. Add the same tenant scope and RLS policies to each future business-data table.

## Mobile client

`mobile/` is an Expo-managed React Native starter for the mobile client. Copy `mobile/.env.example` to `mobile/.env.local`, set the same Supabase project URL and publishable key, then run `cd mobile` and `npm start`. The sign-in screen uses Supabase Auth; business screens and role-aware mobile navigation remain follow-up work.

