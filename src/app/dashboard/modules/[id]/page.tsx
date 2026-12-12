import { notFound } from "next/navigation";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { saveModulePages } from "@/app/dashboard/admin-actions";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ManageModulePages({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requireAppProfile(["superadmin"]);
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const [{ data: module, error }, { data: pages, error: pagesError }, feedback] = await Promise.all([
    supabase.from("modules").select("id, name").eq("id", id).maybeSingle(),
    supabase.from("pages").select("id, name, route, module_id").order("name"),
    searchParams,
  ]);
  throwIfSupabaseError(error, "Module lookup");
  throwIfSupabaseError(pagesError, "Page list");
  if (!module) notFound();

  return (
    <div className="dashboard-content">
      <PageHeader title={`Manage pages · ${module.name}`} description="Select the pages that belong to this module." />
      <FormFeedback error={feedback.error} saved={feedback.saved} />
      <form className="admin-panel" action={saveModulePages}>
        <input type="hidden" name="module_id" value={module.id} />
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Assign</th><th>Page name</th><th>Route</th><th>Currently assigned module</th></tr></thead>
            <tbody>
              {(pages ?? []).map((page) => (
                <tr key={page.id}>
                  <td><input aria-label={`Assign ${page.name} to ${module.name}`} type="checkbox" name="page_ids" value={page.id} defaultChecked={page.module_id === module.id} /></td>
                  <td>{page.name}</td>
                  <td><code>{page.route}</code></td>
                  <td>{page.module_id === module.id ? module.name : page.module_id ? "Another module" : "Unassigned"}</td>
                </tr>
              ))}
              {!pages?.length && <tr><td className="admin-empty-cell" colSpan={4}>No pages found.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="admin-form-actions">
          <button className="primary-button" type="submit">Save page assignments</button>
          <a className="secondary-button" href="/dashboard/modules">Back to modules</a>
        </div>
      </form>
    </div>
  );
}
