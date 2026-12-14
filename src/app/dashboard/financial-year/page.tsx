import Link from "next/link";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function FinancialYearsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { profile } = await requireAppProfile(["company_admin", "member"]);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const supabase = await createSupabaseServerClient();
  const [{ data: years, error }, params] = await Promise.all([
    supabase.from("financial_years")
      .select("id, financial_year, from_date, to_date")
      .eq("company_id", profile.company_id)
      .order("from_date", { ascending: false }),
    searchParams,
  ]);
  throwIfSupabaseError(error, "Financial year list");

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Financial Year"
        description="Manage the financial periods used by your company."
        action={profile.role === "company_admin" ? { href: "/dashboard/financial-year/new", label: "Add Financial Year" } : undefined}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Financial Year</th><th>From Date</th><th>To Date</th><th>Edit</th></tr></thead>
            <tbody>
              {(years ?? []).map((year) => (
                <tr key={year.id}>
                  <td>{year.financial_year}</td>
                  <td>{year.from_date}</td>
                  <td>{year.to_date}</td>
                  <td>
                    {profile.role === "company_admin"
                      ? <Link className="table-action" href={`/dashboard/financial-year/${year.id}`}>Edit</Link>
                      : "—"}
                  </td>
                </tr>
              ))}
              {!years?.length && <tr><td className="admin-empty-cell" colSpan={4}>No financial years found.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
