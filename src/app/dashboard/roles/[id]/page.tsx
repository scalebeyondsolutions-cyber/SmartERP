import { notFound } from "next/navigation";
import { FormFeedback, PageHeader, TextField } from "@/components/admin-ui";
import { saveRole } from "@/app/dashboard/admin-actions";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ManageRolePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { profile } = await requireAppProfile(["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const [
    { data: role, error },
    { data: companyModules, error: modulesError },
    { data: system, error: systemError },
    { data: allPages, error: pagesError },
    { data: assigned, error: assignedError },
    feedback,
  ] = await Promise.all([
    supabase.from("roles").select("id, name").eq("id", id).eq("company_id", profile.company_id).maybeSingle(),
    supabase.from("company_modules").select("module_id").eq("company_id", profile.company_id),
    supabase.from("modules").select("id").eq("module_key", "system-settings").single(),
    supabase.from("pages").select("id, name, route, module_id, sort_order, modules(id, name)").eq("is_active", true).order("sort_order"),
    supabase.from("role_pages").select("page_id").eq("role_id", id),
    searchParams,
  ]);
  throwIfSupabaseError(error, "Role lookup");
  throwIfSupabaseError(modulesError, "Company module lookup");
  throwIfSupabaseError(systemError, "System module lookup");
  throwIfSupabaseError(pagesError, "Company page list");
  throwIfSupabaseError(assignedError, "Role page lookup");
  if (!role) notFound();
  if (!system) throw new Error("System Settings module is missing.");

  const allowedModuleIds = new Set([...(companyModules ?? []).map((item) => item.module_id), system.id]);
  const allowedPages = (allPages ?? []).filter((page) => page.module_id && allowedModuleIds.has(page.module_id));
  const selectedIds = new Set((assigned ?? []).map((item) => item.page_id));
  const groupedPages = new Map<string, { id: string; name: string; pages: typeof allowedPages }>();
  for (const page of allowedPages) {
    const module = Array.isArray(page.modules) ? page.modules[0] : page.modules;
    const id = module?.id ?? page.module_id ?? "system";
    const name = module?.name ?? "System";
    const group: { name: string; pages: typeof allowedPages } =
      groupedPages.get(id) ?? { name, pages: [] };
    group.pages.push(page);
    groupedPages.set(id, { ...group, id });
  }

  return (
    <div className="dashboard-content">
      <PageHeader title={`Manage Role · ${role.name}`} description="Select the pages that are available to this company role." />
      <FormFeedback error={feedback.error} saved={feedback.saved} />
      <form className="admin-form" action={saveRole}>
        <input type="hidden" name="id" value={role.id} />
        <TextField label="Role Name" name="name" defaultValue={role.name} required />
        <div className="admin-table-wrap admin-role-pages">
          {[...groupedPages.values()].map((group) => (
            <section key={group.id}>
              <h2>{group.name}</h2>
              <table className="admin-table">
                <thead><tr><th>Allow</th><th>Page</th><th>Route</th></tr></thead>
                <tbody>
                  {group.pages.map((page) => (
                    <tr key={page.id}>
                      <td><input type="checkbox" aria-label={`Allow ${page.name}`} name="page_ids" value={page.id} defaultChecked={selectedIds.has(page.id)} /></td>
                      <td>{page.name}</td>
                      <td><code>{page.route}</code></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
          {!allowedPages.length && <p className="admin-empty-cell">No pages are enabled for this company.</p>}
        </div>
        <div className="admin-form-actions">
          <button className="primary-button" type="submit">Save Role</button>
          <a className="secondary-button" href="/dashboard/roles">Back to roles</a>
        </div>
      </form>
    </div>
  );
}
