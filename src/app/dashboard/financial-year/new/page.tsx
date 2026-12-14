import Link from "next/link";
import { saveFinancialYear } from "@/app/dashboard/financial-year-actions";
import { FormFeedback, PageHeader, TextField } from "@/components/admin-ui";
import { requireAppProfile } from "@/lib/admin-auth";

export default async function NewFinancialYearPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireAppProfile(["company_admin"]);
  const params = await searchParams;

  return (
    <div className="dashboard-content">
      <PageHeader title="Add Financial Year" description="Enter the financial year name and its date range." />
      <FormFeedback error={params.error} />
      <form className="admin-form" action={saveFinancialYear}>
        <TextField label="Financial Year" name="financial_year" required />
        <TextField label="From Date" name="from_date" type="date" required />
        <TextField label="To Date" name="to_date" type="date" required />
        <div className="admin-form-actions">
          <button className="primary-button" type="submit">Add Financial Year</button>
          <Link className="secondary-button" href="/dashboard/financial-year">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
