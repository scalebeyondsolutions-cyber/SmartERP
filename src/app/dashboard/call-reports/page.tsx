import Link from "next/link";
import { PageHeader } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function CallReportsPage() {
  const { profile } = await requireCompanyPageAccess("/dashboard/call-reports");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const supabase = await createSupabaseServerClient();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const [total, connected, notConnected, completed, pending, interested] = await Promise.all([
    supabase.from("telecalling_followups").select("id", { count: "exact", head: true }).eq("company_id", profile.company_id).gte("created_at", since),
    supabase.from("telecalling_followups").select("id", { count: "exact", head: true }).eq("company_id", profile.company_id).gte("created_at", since).eq("contact_status", "Connected"),
    supabase.from("telecalling_followups").select("id", { count: "exact", head: true }).eq("company_id", profile.company_id).gte("created_at", since).eq("contact_status", "Not Connected"),
    supabase.from("telecalling_followups").select("id", { count: "exact", head: true }).eq("company_id", profile.company_id).gte("created_at", since).eq("follow_up_status", "Completed"),
    supabase.from("telecalling_followups").select("id", { count: "exact", head: true }).eq("company_id", profile.company_id).gte("created_at", since).eq("follow_up_status", "Pending"),
    supabase.from("telecalling_followups").select("id", { count: "exact", head: true }).eq("company_id", profile.company_id).gte("created_at", since).eq("customer_response", "Interested"),
  ]);
  throwIfSupabaseError(total.error, "Call report total");
  throwIfSupabaseError(connected.error, "Call report connected count");
  throwIfSupabaseError(notConnected.error, "Call report missed count");
  throwIfSupabaseError(completed.error, "Call report completed count");
  throwIfSupabaseError(pending.error, "Call report pending count");
  throwIfSupabaseError(interested.error, "Call report interested count");

  const metrics = [
    { label: "Total follow-ups", value: total.count ?? 0 },
    { label: "Connected", value: connected.count ?? 0 },
    { label: "Not connected", value: notConnected.count ?? 0 },
    { label: "Completed", value: completed.count ?? 0 },
    { label: "Pending", value: pending.count ?? 0 },
    { label: "Interested responses", value: interested.count ?? 0 },
  ];

  return (
    <div className="dashboard-content">
      <PageHeader title="Call Reports" description="Telecalling activity summary for the last 30 days." />
      <section className="crm-metrics-grid" aria-label="Call report summary">
        {metrics.map((metric) => (
          <article className="crm-metric-card" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
          </article>
        ))}
      </section>
      <div className="crm-report-links">
        <Link className="secondary-button" href="/dashboard/follow-up-history">View follow-up history</Link>
        <Link className="secondary-button" href="/dashboard/pending-follow-ups">View pending follow-ups</Link>
      </div>
    </div>
  );
}
