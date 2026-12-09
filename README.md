# MyOffice

MyOffice is a mobile-responsive Next.js workspace using Supabase Auth and PostgreSQL, with Prisma for application data. This first release implements secure sign-in, a role-aware dashboard, the employee directory, daily attendance, and leave requests/reviews. The supplied `AppFlow.txt` describes the broader SmartERP roadmap; the other business modules are not implemented yet.

## Stack

- Next.js App Router, React, and TypeScript
- Supabase Auth with `@supabase/ssr` for browser/server clients and refreshed sessions
- Supabase-hosted PostgreSQL with Prisma 7 for application data
- Supabase service-role access is server-only and used only to provision employee accounts
- Mobile-responsive web UI (no separate native app)

## Run locally

1. Install Node.js 22 or later.
2. Create a Supabase project. Copy the project URL and publishable key into `.env`. The publishable key may be exposed in the browser; never put the secret key in a `NEXT_PUBLIC_` variable.
3. Copy the PostgreSQL connection string from **Project Settings → Database → Connection string** into `.env` as `DATABASE_URL`, using `sslmode=verify-full`. Add the private `SUPABASE_SECRET_KEY`, `ADMIN_EMAIL`, and a unique `ADMIN_PASSWORD` of at least 12 characters to the same file. Copy `.env.example` to `.env`; `.env` is ignored by Git.
4. Install and initialize:

   ```sh
   npm install
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

5. Open `http://localhost:3000` and sign in with the seeded administrator credentials.

The seed creates the `ADMIN`, `MANAGER`, and `EMPLOYEE` roles, provisions or updates the administrator in Supabase Auth, and links that account to the application role. The employee form provisions accounts through Supabase Auth. The Supabase secret key bypasses Row Level Security and must remain server-side.

### Fix a database TLS certificate error

If `npm run db:seed` fails with `self-signed certificate in certificate chain`, download the database CA certificate from **Supabase → Project Settings → Database → SSL Configuration**. Keep SSL verification enabled and add the certificate path to `DATABASE_URL` as `sslrootcert`, URL-encoding the path. For example, on Windows:

```dotenv
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=verify-full&sslrootcert=C%3A%5CUsers%5Cyou%5CDownloads%5Cprod-ca-2021.crt"
```

Use the actual host, database, password, and downloaded certificate path. If the copied connection string already has query parameters, add `&sslrootcert=...` rather than a second `?`. Do not work around certificate errors by disabling certificate verification.

## Deploy to Vercel

1. Import this repository in Vercel and leave **Root Directory** set to the repository root (`.`); `package.json` and `prisma.config.ts` are at the repository root.
2. Add `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` to the required Vercel environments. `DATABASE_URL` is required for runtime database access and migrations, even though client generation during the build no longer requires it. Keep the secret key private and use separate credentials for Production and Preview.
3. Deploy. The build runs `prisma generate` before `next build` without connecting to PostgreSQL.
4. Apply migrations and seed the first administrator from a trusted shell configured with the target environment variables:

   ```sh
   npm run db:migrate
   npm run db:seed
   ```

   Do not expose the database or service-role credentials in client code. Configure database backup/restore and review Supabase Auth email/password policies before production use. Vercel serverless deployments must not rely on local filesystem uploads; profile photo storage is not included in this release.

`src/proxy.ts` refreshes Supabase Auth sessions on matched requests. Protected pages and Server Actions independently validate the user and application role before accessing or mutating Prisma data. Server Actions also use Next.js origin checks.

### Deploy the schema through Supabase SQL Editor

For a fresh database, open **Supabase → SQL Editor**, paste and run [`supabase/schema.sql`](./supabase/schema.sql), then run `npm run db:seed` from a trusted shell with `DATABASE_URL`, `SUPABASE_SECRET_KEY`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` configured. The SQL enables RLS without client policies because application tables are accessed through the server-side Prisma connection.

If you will use Prisma migrations after installing the schema manually, mark the matching migrations as applied before running `npm run db:migrate`:

```sh
npx prisma migrate resolve --applied 20261208000000_init
npx prisma migrate resolve --applied 20261208000001_supabase_auth
```

Do not run the SQL file against a database where these tables already exist; use `npm run db:migrate` there instead.

## Implemented routes

- `/login` — Supabase Auth sign in / sign out
- `/dashboard` — role-aware summary
- `/employees` — employee profiles and Supabase Auth accounts (manager/admin)
- `/attendance` — daily marking (manager/admin) or personal view
- `/leaves` — apply for leave (all linked users) and review (manager/admin)

Lists use 25-record pagination where applicable. Attendance dates are stored as PostgreSQL dates, future dates are rejected, and new attendance rows default to Present with 09:30–19:30 times.

### Existing local database

The Supabase Auth migration removes the old password-hash column and adds a Supabase Auth user ID link. The seed provisions the administrator. Existing employee accounts must also be created in Supabase Auth and linked before their users can sign in; do not assume old password hashes migrate to Supabase.
