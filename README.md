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

Server-side employee administration, telecalling saves, and quotation saves require
`SUPABASE_SERVICE_ROLE_KEY` in the local server environment and Vercel project
environment. Keep this key server-only; never use a `NEXT_PUBLIC_` name or add
it to the mobile app.

The profile backfill is safe to run more than once. If the dashboard still reports a profile query error, check the Next.js server terminal for the Supabase error code and details; `42P01`/`PGRST205` indicate that the profiles table is missing or not exposed to the API, while `42501` indicates a database permission/RLS issue.

The login uses Supabase Auth email and password. No default credentials are seeded or embedded in the app. Create company-admin accounts through a trusted server-side provisioning flow when the company-management pages are implemented; never expose a Supabase service-role key in the browser or commit it to source control.

## Deploy to Vercel

Import this repository into Vercel, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as project environment variables, and deploy. Apply database changes to Supabase separately before using the deployed app.

## Database boundaries

Tenant-owned records (profiles, companies, and roles) carry organization/company scope and are protected with PostgreSQL Row Level Security. Shared lookup catalogs such as the module and page registry are global by design; tenant IDs do not apply to those shared definitions. Add the same tenant scope and RLS policies to each future business-data table.

## Mobile client

`mobile/` is the Expo mobile client. Copy `mobile/.env.example` to `mobile/.env.local`, set the same Supabase project URL and publishable key used by the web app, then run `cd mobile` and `npm start`. Mobile sign-in uses the same Supabase Auth identity as web. The Home tab shows only Mobile App pages assigned to the signed-in employee's company role; the company must have the Mobile App module enabled and pages assigned in **Dashboard → Roles**. The 13 listed screens are navigable shells in this release; workflow-specific forms and data actions are not wired up yet.

The Mobile App module and its 13 pages are added by `supabase/migrations/20261212009000_mobile_app_module.sql`. Apply the migration after the existing migrations, enable the module for the organization/company, then assign the required pages to each role.

## Build an Android APK

The APK is built with EAS; Vercel publishes only the mobile web version. The configured Android package ID is `com.smarterp.mobile`. From PowerShell:

```powershell
Set-Location mobile
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest build --platform android --profile preview
```

In the Expo project dashboard, add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the **preview** environment using the same Supabase project values as the web app. Never add a service-role key. On the first build, follow the prompts to link or create the EAS project. When the build completes, open the build URL shown by EAS or go to **Expo dashboard → Builds**, select the Android build, and download the `.apk` file. The APK can then be installed on Android devices; store submissions use a separate production build and require store setup.

For Vercel web deployment and native release notes, see [mobile/DEPLOYMENT.md](./mobile/DEPLOYMENT.md).

