import Link from "next/link";
import { notFound } from "next/navigation";
import { saveFinancialYear } from "@/app/dashboard/financial-year-actions";
import { FormFeedback, PageHeader, TextField } from "@/components/admin-ui";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function EditFinancialYearPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { profile } = await requireAppProfile(["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await createSupabaseServerClient();
  const { data: year, error } = await supabase.from("financial_years")
    .select("id, financial_year, from_date, to_date")
    .eq("id", id)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(error, "Financial year lookup");
  if (!year) notFound();

  return (
    <div className="dashboard-content">
      <PageHeader title="Edit Financial Year" description="Update the financial period details." />
      <FormFeedback error={query.error} />
      <form className="admin-form" action={saveFinancialYear}>
        <input type="hidden" name="id" value={year.id} />
        <TextField label="Financial Year" name="financial_year" defaultValue={year.financial_year} required />
        <TextField label="From Date" name="from_date" type="date" defaultValue={year.from_date} required />
        <TextField label="To Date" name="to_date" type="date" defaultValue={year.to_date} required />
        <div className="admin-form-actions">
          <button className="primary-button" type="submit">Save Changes</button>
          <Link className="secondary-button" href="/dashboard/financial-year">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
