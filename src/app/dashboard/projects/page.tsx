import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { crmRecordNumber } from "@/lib/crm-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/projects");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createSupabaseServerClient();
  let request = supabase
    .from("projects")
    .select("id, name, code, category_id, status, created_at", { count: "exact" })
    .eq("company_id", profile.company_id)
    .order("created_at", { ascending: false });
  if (query) request = request.ilike("name", `%${query.replace(/[%_]/g, "\\$&")}%`);
  const { data: projects, count, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Project list");

  const categoryIds = [...new Set((projects ?? []).map((project) => project.category_id))];
  const { data: categories, error: categoriesError } = categoryIds.length
    ? await supabase.from("project_categories").select("id, name").in("id", categoryIds)
    : { data: [], error: null };
  throwIfSupabaseError(categoriesError, "Project category lookup");
  const categoryNames = new Map((categories ?? []).map((category) => [category.id, category.name]));
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Projects"
        description="Manage the projects that marketing and sales teams can attach to leads."
        action={{ href: "/dashboard/projects/new", label: "Add Project" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/projects">
          <label htmlFor="project-search">Search projects</label>
          <input id="project-search" name="q" defaultValue={query} placeholder="Search by name or code" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Project ID</th><th>Project Name</th><th>Project Code</th><th>Category</th><th>Status</th><th /></tr></thead>
            <tbody>
              {(projects ?? []).map((project) => (
                <tr key={project.id}>
                  <td>{crmRecordNumber("PROJ", project.id)}</td>
                  <td>{project.name}</td>
                  <td>{project.code}</td>
                  <td>{categoryNames.get(project.category_id) ?? "—"}</td>
                  <td><span className={`status-pill${project.status === "Active" ? " is-active" : ""}`}>{project.status}</span></td>
                  <td><Link className="table-action" href={`/dashboard/projects/${project.id}`}>Edit</Link></td>
                </tr>
              ))}
              {!projects?.length && <tr><td className="admin-empty-cell" colSpan={6}>No projects found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query={query} path="/dashboard/projects" />
      </section>
    </div>
  );
}
