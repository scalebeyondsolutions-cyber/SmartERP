import Link from "next/link";
import { PageHeader, Pagination, FormFeedback } from "@/components/admin-ui";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function OrganizationsPage({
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
    .from("organizations")
    .select("id, code, name, email, is_active", { count: "exact" })
    .order("name");
  if (query) request = request.ilike("name", `%${query.replace(/[%_]/g, "\\$&")}%`);
  const { count, data, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Organization list");
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Organizations"
        description="Create and manage organizations and their enabled modules."
        action={{ href: "/dashboard/organizations/new", label: "Add Organization" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/organizations">
          <label htmlFor="organization-search">Search by organization name</label>
          <input id="organization-search" name="q" defaultValue={query} placeholder="Search organizations" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Code</th><th>Name</th><th>Organisation</th><th>Email Id</th><th /></tr>
            </thead>
            <tbody>
              {(data ?? []).map((organization) => (
                <tr key={organization.id}>
                  <td>{organization.code}</td>
                  <td>{organization.name}</td>
                  <td>{organization.name}</td>
                  <td>{organization.email ?? "—"}</td>
                  <td><Link className="table-action" href={`/dashboard/organizations/${organization.id}`}>Edit</Link></td>
                </tr>
              ))}
              {!data?.length && <tr><td className="admin-empty-cell" colSpan={5}>No organizations found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query={query} path="/dashboard/organizations" />
      </section>
    </div>
  );
}
