import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import Link from "next/link";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { crmRecordNumber } from "@/lib/crm-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function LeadListPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/lead-list");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createSupabaseServerClient();
  let request = supabase
    .from("leads")
    .select("id, customer_id, project_id, title, assigned_to, created_by, created_at, status, priority", { count: "exact" })
    .eq("company_id", profile.company_id)
    .order("created_at", { ascending: false });
  if (query) request = request.ilike("title", `%${query}%`);
  const { data: leads, count, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Lead list");

  const customerIds = [...new Set((leads ?? []).map((lead) => lead.customer_id))];
  const projectIds = [...new Set((leads ?? []).map((lead) => lead.project_id))];
  const employeeIds = [...new Set((leads ?? []).flatMap((lead) => [lead.assigned_to, lead.created_by]).filter((id): id is string => Boolean(id)))];
  const [customersResult, projectsResult, employeesResult] = await Promise.all([
    customerIds.length
      ? supabase.from("customers").select("id, customer_name").in("id", customerIds)
      : Promise.resolve({ data: [], error: null }),
    projectIds.length
      ? supabase.from("projects").select("id, name").in("id", projectIds)
      : Promise.resolve({ data: [], error: null }),
    employeeIds.length
      ? supabase.from("employees").select("user_id, name").in("user_id", employeeIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  throwIfSupabaseError(customersResult.error, "Lead customer lookup");
  throwIfSupabaseError(projectsResult.error, "Lead project lookup");
  throwIfSupabaseError(employeesResult.error, "Lead employee lookup");
  const customerNames = new Map((customersResult.data ?? []).map((customer) => [customer.id, customer.customer_name]));
  const projectNames = new Map((projectsResult.data ?? []).map((project) => [project.id, project.name]));
  const employeeNames = new Map((employeesResult.data ?? []).map((employee) => [
    employee.user_id,
    employee.name,
  ]));
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Lead List"
        description="Track customer requirements, lead status, and telecaller assignments."
        action={{ href: "/dashboard/add-new-lead", label: "Add New Lead" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/lead-list">
          <label htmlFor="lead-search">Search leads</label>
          <input id="lead-search" name="q" defaultValue={query} placeholder="Search by lead title" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Lead ID</th><th>Lead Title</th><th>Customer</th><th>Project</th><th>Assigned To</th><th>Created By</th><th>Priority</th><th>Status</th><th>Created</th><th>Edit</th></tr></thead>
            <tbody>
              {(leads ?? []).map((lead) => (
                <tr key={lead.id}>
                  <td>{crmRecordNumber("LEAD", lead.id)}</td>
                  <td>{lead.title}</td>
                  <td>{customerNames.get(lead.customer_id) ?? "—"}</td>
                  <td>{projectNames.get(lead.project_id) ?? "—"}</td>
                  <td>{lead.assigned_to ? employeeNames.get(lead.assigned_to) ?? "—" : "Unassigned"}</td>
                  <td>{employeeNames.get(lead.created_by) ?? "—"}</td>
                  <td>{lead.priority}</td>
                  <td>{lead.status}</td>
                  <td>{new Date(lead.created_at).toLocaleDateString("en-IN")}</td>
                  <td><Link className="table-action" href={`/dashboard/lead-list/${lead.id}`}>Edit</Link></td>
                </tr>
              ))}
              {!leads?.length && <tr><td className="admin-empty-cell" colSpan={10}>No leads found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query={query} path="/dashboard/lead-list" />
      </section>
    </div>
  );
}
