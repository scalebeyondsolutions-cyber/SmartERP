import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { crmRecordNumber } from "@/lib/crm-options";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function QuotationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/quotation");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const query = (params.q ?? "").trim().replace(/[^a-zA-Z0-9._-]/g, "");
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createSupabaseServerClient();
  let request = supabase.from("quotations")
    .select("id, quotation_number, quotation_date, valid_until, customer_id, project_id, sales_person, grand_total, status, latest_version, updated_at", { count: "exact" })
    .eq("company_id", profile.company_id)
    .order("updated_at", { ascending: false });
  if (query) request = request.or(`quotation_number.ilike.%${query}%,status.ilike.%${query}%`);
  const { data: quotations, count, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Quotation list");

  const customerIds = [...new Set((quotations ?? []).map((quotation) => quotation.customer_id))];
  const projectIds = [...new Set((quotations ?? []).map((quotation) => quotation.project_id))];
  const salesPersonIds = [...new Set((quotations ?? []).map((quotation) => quotation.sales_person))];
  const [customersResult, projectsResult, employeesResult] = await Promise.all([
    customerIds.length
      ? supabase.from("customers").select("id, customer_name, company_institution_name").in("id", customerIds)
      : Promise.resolve({ data: [], error: null }),
    projectIds.length
      ? supabase.from("projects").select("id, name").in("id", projectIds)
      : Promise.resolve({ data: [], error: null }),
    salesPersonIds.length
      ? supabase.from("employees").select("user_id, name").in("user_id", salesPersonIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  throwIfSupabaseError(customersResult.error, "Quotation customer lookup");
  throwIfSupabaseError(projectsResult.error, "Quotation project lookup");
  throwIfSupabaseError(employeesResult.error, "Quotation salesperson lookup");
  const customers = new Map((customersResult.data ?? []).map((customer) => [
    customer.id,
    customer.company_institution_name || customer.customer_name,
  ]));
  const projects = new Map((projectsResult.data ?? []).map((project) => [project.id, project.name]));
  const salesPeople = new Map((employeesResult.data ?? []).map((employee) => [employee.user_id, employee.name]));
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Quotations"
        description="Create, revise, and track customer quotations."
        action={{ href: "/dashboard/quotation/new", label: "Create Quotation" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/quotation">
          <label htmlFor="quotation-search">Search quotations</label>
          <input id="quotation-search" name="q" defaultValue={params.q ?? ""} placeholder="Quotation number or status" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Quotation ID</th><th>Quotation No.</th><th>Customer</th><th>Project</th><th>Sales Person</th><th>Date</th><th>Valid Until</th><th>Total</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {(quotations ?? []).map((quotation) => (
                <tr key={quotation.id}>
                  <td>{crmRecordNumber("QUOT", quotation.id)}</td>
                  <td>{quotation.quotation_number}<small className="admin-cell-subtitle">Version {quotation.latest_version}</small></td>
                  <td>{customers.get(quotation.customer_id) ?? "—"}</td>
                  <td>{projects.get(quotation.project_id) ?? "—"}</td>
                  <td>{salesPeople.get(quotation.sales_person) ?? "—"}</td>
                  <td>{quotation.quotation_date}</td>
                  <td>{quotation.valid_until}</td>
                  <td>INR {Number(quotation.grand_total).toFixed(2)}</td>
                  <td><span className="status-pill">{quotation.status}</span></td>
                  <td className="admin-table-actions">
                    <Link className="table-action" href={`/dashboard/quotation/${quotation.id}`}>Manage</Link>
                    <Link className="table-action" href={`/dashboard/generate-invoice?quotation_id=${quotation.id}`}>Generate as Invoice</Link>
                    <Link className="table-action" href={`/dashboard/quotation/${quotation.id}/print?print=1`}>Print</Link>
                  </td>
                </tr>
              ))}
              {!quotations?.length && <tr><td className="admin-empty-cell" colSpan={10}>No quotations found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query={query} path="/dashboard/quotation" />
      </section>
    </div>
  );
}
