import { LoginForm } from "./login-form";

export default function LoginPage() {
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

  return (
    <main className="login-page">
      <section className="login-intro">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">
            S
          </span>
          <span>SmartERP</span>
        </div>
        <div className="intro-copy">
          <p className="eyebrow">One workspace. Every operation.</p>
          <h1>Run your business with clarity.</h1>
          <p>
            Bring your teams, operations, and company data together in one
            secure workspace.
          </p>
        </div>
        <p className="intro-footer">A smarter way to work, together.</p>
      </section>

      <section className="login-panel">
        <div className="login-content">
          <div className="mobile-brand brand-lockup">
            <span className="brand-mark" aria-hidden="true">
              S
            </span>
            <span>SmartERP</span>
          </div>
          <p className="eyebrow">Welcome back</p>
          <h2>Sign in to your account</h2>
          <p className="muted">Enter your work email or username and password to continue.</p>
          <LoginForm isConfigured={isConfigured} />
          {!isConfigured && (
            <div className="setup-notice" role="status">
              Supabase is not configured yet. Copy <code>.env.example</code> to{" "}
              <code>.env.local</code>, add your project credentials, and restart
              the app.
            </div>
          )}
          <p className="login-help">Need help signing in? Contact your admin.</p>
        </div>
        <div className="login-legal">Secure access for your organization</div>
      </section>
    </main>
  );
}
