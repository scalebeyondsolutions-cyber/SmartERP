# SmartERP Mobile Deployment

The Expo client can be deployed to Vercel as a responsive web app. This publishes the mobile UI in a browser; it does not create Android or iOS store binaries. Native store builds still require a service such as EAS.

## Deploy the mobile web app to Vercel

1. Import the repository into Vercel as a separate project, or create a new Vercel project for it.
2. Set **Root Directory** to `mobile`.
3. Use the `Other` framework preset if Vercel does not detect Expo. The project is configured to run `npm run build` and serve the generated `dist/` directory.
4. Add these environment variables for the Vercel environments you plan to deploy:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

   Set them to the same Supabase project URL and publishable key used by the web app's `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. This connects both clients to the same Supabase Auth and database; do not create a second database or apply the migrations a second time. For preview deployments, use a separate Supabase project if you do not want test activity to reach production data.

   These `EXPO_PUBLIC_` values are compiled into the browser bundle and are public. Use only the Supabase publishable key; never set a service-role key or other server secret in the mobile project.
5. Deploy. Vercel builds the static site from `mobile/` using `npm run build`. Verify the deployed page loads and test sign-in, session persistence, and sign-out using an account in the configured Supabase project.

To build locally from the repository root:

```powershell
Set-Location mobile
npm ci
npm run build
```

The exported site is written to `mobile/dist/`. Configure the local `mobile/.env.local` with the same `EXPO_PUBLIC_` variables for local builds.

## Configure mobile pages and access

Apply `supabase/migrations/20261212009000_mobile_app_module.sql` after the existing migrations. Enable the **Mobile App** module for the organization and company, then assign the required Mobile App pages to each employee role in **Dashboard → Roles**. The Home tab displays only pages assigned to the signed-in user's role.

Employees sign in with the same work email or supported username and password as the web app. Employee accounts are created from the web employee form; use its work email and temporary password.

## Build an Android APK

The repository includes an EAS `preview` profile that produces an installable APK. Before the first build, link the app to an Expo project and configure `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in its **preview** environment, using the same Supabase project values as the web client. The package ID is `com.smarterp.mobile`; change it before publishing if your organization requires a different permanent identifier.

Run these commands from `mobile/`:

```powershell
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest build --platform android --profile preview
```

Download the `.apk` from the build URL printed by EAS or from **Expo dashboard → Builds** after the build completes. EAS creates the APK remotely; it is not the Vercel `dist/` web export. Never put a Supabase service-role key in the Expo environment.

The mobile app currently provides sign-in, role-filtered page navigation, and screen shells for the listed pages. Business workflow forms and actions are not included in this navigation release. Attendance, leave, and salary-slip data are not yet represented by tables in the current Supabase schema.

## References

- [Expo web deployment](https://docs.expo.dev/deploy/web/)
- [Expo environment variables](https://docs.expo.dev/guides/environment-variables/)
- [Vercel project configuration](https://vercel.com/docs/projects/project-configuration)
- [EAS Build](https://docs.expo.dev/build/introduction/)
