import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { crmRecordNumber } from "@/lib/crm-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function SalesOpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/sales-opportunities");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const query = (params.q ?? "").trim().replace(/[^a-zA-Z0-9 @._-]/g, "");
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createSupabaseServerClient();
  let request = supabase.from("sales_opportunities")
    .select("id, lead_id, customer_id, project_id, opportunity_name, sales_person, estimated_deal_value, expected_closing_date, stage, created_at", { count: "exact" })
    .eq("company_id", profile.company_id)
    .order("updated_at", { ascending: false });
  if (query) request = request.ilike("opportunity_name", `%${query}%`);
  const { data: opportunities, count, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Sales opportunity list");

  const customerIds = [...new Set((opportunities ?? []).map((opportunity) => opportunity.customer_id))];
  const projectIds = [...new Set((opportunities ?? []).map((opportunity) => opportunity.project_id))];
  const employeeIds = [...new Set((opportunities ?? []).map((opportunity) => opportunity.sales_person))];
  const [customersResult, projectsResult, employeesResult] = await Promise.all([
    customerIds.length
      ? supabase.from("customers").select("id, customer_name, company_institution_name").in("id", customerIds)
      : Promise.resolve({ data: [], error: null }),
    projectIds.length
      ? supabase.from("projects").select("id, name").in("id", projectIds)
      : Promise.resolve({ data: [], error: null }),
    employeeIds.length
      ? supabase.from("employees").select("user_id, name").in("user_id", employeeIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  throwIfSupabaseError(customersResult.error, "Opportunity customer lookup");
  throwIfSupabaseError(projectsResult.error, "Opportunity project lookup");
  throwIfSupabaseError(employeesResult.error, "Opportunity salesperson lookup");
  const customers = new Map((customersResult.data ?? []).map((customer) => [
    customer.id,
    customer.company_institution_name || customer.customer_name,
  ]));
  const projects = new Map((projectsResult.data ?? []).map((project) => [project.id, project.name]));
  const employees = new Map((employeesResult.data ?? []).map((employee) => [employee.user_id, employee.name]));
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);

  return (
    <div className="dashboard-content">
      <PageHeader title="Sales Opportunities" description="Qualified leads transferred to sales are tracked here as opportunities." />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/sales-opportunities">
          <label htmlFor="opportunity-search">Search opportunities</label>
          <input id="opportunity-search" name="q" defaultValue={params.q ?? ""} placeholder="Search by opportunity name" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Opportunity ID</th><th>Opportunity</th><th>Customer</th><th>Project</th><th>Sales Person</th><th>Deal Value</th><th>Expected Close</th><th>Stage</th><th>Edit</th></tr>
            </thead>
            <tbody>
              {(opportunities ?? []).map((opportunity) => (
                <tr key={opportunity.id}>
                  <td>{crmRecordNumber("OPP", opportunity.id)}</td>
                  <td>{opportunity.opportunity_name}</td>
                  <td>{customers.get(opportunity.customer_id) ?? "—"}</td>
                  <td>{projects.get(opportunity.project_id) ?? "—"}</td>
                  <td>{employees.get(opportunity.sales_person) ?? "—"}</td>
                  <td>{opportunity.estimated_deal_value === null ? "—" : `INR ${Number(opportunity.estimated_deal_value).toFixed(2)}`}</td>
                  <td>{opportunity.expected_closing_date || "—"}</td>
                  <td><span className="status-pill">{opportunity.stage}</span></td>
                  <td><Link className="table-action" href={`/dashboard/sales-opportunities/${opportunity.id}`}>Manage</Link></td>
                </tr>
              ))}
              {!opportunities?.length && <tr><td className="admin-empty-cell" colSpan={9}>No sales opportunities found. Transfer a qualified lead to sales to create one.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query={query} path="/dashboard/sales-opportunities" />
      </section>
    </div>
  );
}
