import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; saved?: string; error?: string }>;
}) {
  await requireAppProfile(["superadmin"]);
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createSupabaseServerClient();
  let request = supabase
    .from("companies")
    .select("id, code, name, organization_id, email, is_active", { count: "exact" })
    .order("name");
  if (query) request = request.ilike("name", `%${query.replace(/[%_]/g, "\\$&")}%`);
  const { count, data, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Company list");
  const organizationIds = [...new Set((data ?? []).map((company) => company.organization_id))];
  const { data: organizations, error: organizationsError } = organizationIds.length
    ? await supabase.from("organizations").select("id, name").in("id", organizationIds)
    : { data: [], error: null };
  throwIfSupabaseError(organizationsError, "Company organization lookup");
  const organizationNames = new Map((organizations ?? []).map((organization) => [organization.id, organization.name]));
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Companies"
        description="Manage companies, enabled modules, and their administrator access."
        action={{ href: "/dashboard/companies/new", label: "Add Company" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/companies">
          <label htmlFor="company-search">Search by company name</label>
          <input id="company-search" name="q" defaultValue={query} placeholder="Search companies" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Code</th><th>Name</th><th>Company</th><th>Organisation</th><th>Email Id</th><th /></tr>
            </thead>
            <tbody>
              {(data ?? []).map((company) => (
                <tr key={company.id}>
                  <td>{company.code}</td>
                  <td>{company.name}</td>
                  <td>{company.name}</td>
                  <td>{organizationNames.get(company.organization_id) ?? "—"}</td>
                  <td>{company.email ?? "—"}</td>
                  <td><Link className="table-action" href={`/dashboard/companies/${company.id}`}>Edit</Link></td>
                </tr>
              ))}
              {!data?.length && <tr><td className="admin-empty-cell" colSpan={6}>No companies found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query={query} path="/dashboard/companies" />
      </section>
    </div>
  );
}
