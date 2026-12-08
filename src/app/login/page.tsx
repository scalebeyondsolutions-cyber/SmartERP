import { redirect } from "next/navigation";
import { signIn } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await getCurrentUser()) redirect("/dashboard");
  const { error } = await searchParams;

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="brand-mark">M</div>
        <p className="eyebrow">MYOFFICE WORKSPACE</p>
        <h1>Welcome back</h1>
        <p className="muted">Sign in to continue to your team workspace.</p>
        {error && <p className="notice error-notice" role="alert">{error}</p>}
        <form action={signIn} className="form-stack">
          <label>
            Work email
            <input
              autoComplete="username"
              name="username"
              placeholder="you@company.com"
              required
              type="email"
            />
          </label>
          <label>
            Password
            <input
              autoComplete="current-password"
              name="password"
              placeholder="Enter your password"
              required
              type="password"
            />
          </label>
          <button className="button primary-button full-button" type="submit">
            Sign in <span aria-hidden="true">→</span>
          </button>
        </form>
        <p className="login-footnote">Secure access for your organization</p>
      </section>
    </main>
  );
}
