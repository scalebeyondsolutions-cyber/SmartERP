import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function QuotationHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/quotation-history");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const query = (params.q ?? "").trim().replace(/[^a-zA-Z0-9._-]/g, "");
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createSupabaseServerClient();
  let quotationIds: string[] | null = null;
  if (query) {
    const { data: matchingQuotations, error } = await supabase.from("quotations")
      .select("id")
      .eq("company_id", profile.company_id)
      .ilike("quotation_number", `%${query}%`);
    throwIfSupabaseError(error, "Quotation history search");
    quotationIds = (matchingQuotations ?? []).map((quotation) => quotation.id);
  }
  let request = supabase.from("quotation_versions")
    .select("id, quotation_id, version_number, customer_id, project_id, quotation_date, valid_until, status, grand_total, created_at", { count: "exact" })
    .eq("company_id", profile.company_id)
    .order("created_at", { ascending: false });
  if (quotationIds) request = request.in("quotation_id", quotationIds);
  const { data: versions, count, error } = quotationIds?.length === 0
    ? { data: [], count: 0, error: null }
    : await request.range(
      (requestedPage - 1) * PAGE_SIZE,
      requestedPage * PAGE_SIZE - 1,
    );
  throwIfSupabaseError(error, "Quotation history");

  const quotationKeys = [...new Set((versions ?? []).map((version) => version.quotation_id))];
  const customerIds = [...new Set((versions ?? []).map((version) => version.customer_id))];
  const projectIds = [...new Set((versions ?? []).map((version) => version.project_id))];
  const [quotationsResult, customersResult, projectsResult] = await Promise.all([
    quotationKeys.length
      ? supabase.from("quotations").select("id, quotation_number").in("id", quotationKeys)
      : Promise.resolve({ data: [], error: null }),
    customerIds.length
      ? supabase.from("customers").select("id, customer_name, company_institution_name").in("id", customerIds)
      : Promise.resolve({ data: [], error: null }),
    projectIds.length
      ? supabase.from("projects").select("id, name").in("id", projectIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  throwIfSupabaseError(quotationsResult.error, "Quotation number lookup");
  throwIfSupabaseError(customersResult.error, "Quotation history customer lookup");
  throwIfSupabaseError(projectsResult.error, "Quotation history project lookup");
  const quotationNumbers = new Map((quotationsResult.data ?? []).map((quotation) => [quotation.id, quotation.quotation_number]));
  const customers = new Map((customersResult.data ?? []).map((customer) => [
    customer.id,
    customer.company_institution_name || customer.customer_name,
  ]));
  const projects = new Map((projectsResult.data ?? []).map((project) => [project.id, project.name]));
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Quotation History"
        description="Review every saved quotation revision."
        action={{ href: "/dashboard/quotation", label: "Quotations" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/quotation-history">
          <label htmlFor="quotation-history-search">Search by quotation number</label>
          <input id="quotation-history-search" name="q" defaultValue={params.q ?? ""} placeholder="Quotation number" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Quotation No.</th><th>Version</th><th>Customer</th><th>Project</th><th>Date</th><th>Valid Until</th><th>Status</th><th>Total</th><th>Saved</th><th>View</th></tr></thead>
            <tbody>
              {(versions ?? []).map((version) => (
                <tr key={version.id}>
                  <td>{quotationNumbers.get(version.quotation_id) ?? "—"}</td>
                  <td>Version {version.version_number}</td>
                  <td>{customers.get(version.customer_id) ?? "—"}</td>
                  <td>{projects.get(version.project_id) ?? "—"}</td>
                  <td>{version.quotation_date}</td>
                  <td>{version.valid_until}</td>
                  <td><span className="status-pill">{version.status}</span></td>
                  <td>INR {Number(version.grand_total).toFixed(2)}</td>
                  <td>{new Date(version.created_at).toLocaleString()}</td>
                  <td><Link className="table-action" href={`/dashboard/quotation/${version.quotation_id}?version=${version.id}`}>View</Link></td>
                </tr>
              ))}
              {!versions?.length && <tr><td className="admin-empty-cell" colSpan={10}>No quotation revisions found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query={query} path="/dashboard/quotation-history" />
      </section>
    </div>
  );
}
