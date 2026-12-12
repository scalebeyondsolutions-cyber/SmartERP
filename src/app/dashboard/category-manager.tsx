import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { addCustomerCategory, addProjectCategory, updateCustomerCategory, updateProjectCategory } from "@/app/dashboard/crm-actions";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type CategoryKind = "customer" | "project";

export async function CategoryManagerPage({
  kind,
  error,
  saved,
}: {
  kind: CategoryKind;
  error?: string;
  saved?: string;
}) {
  const route = kind === "customer" ? "/dashboard/customer-categories" : "/dashboard/project-categories";
  const title = kind === "customer" ? "Customer Categories" : "Project Categories";
  const table = kind === "customer" ? "customer_categories" : "project_categories";
  const addAction = kind === "customer" ? addCustomerCategory : addProjectCategory;
  const updateAction = kind === "customer" ? updateCustomerCategory : updateProjectCategory;
  const { profile } = await requireCompanyPageAccess(route, ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const supabase = await createSupabaseServerClient();
  const { data: categories, error: queryError } = await supabase
    .from(table)
    .select("id, name, is_active")
    .eq("company_id", profile.company_id)
    .order("sort_order")
    .order("name");
  throwIfSupabaseError(queryError, `${title} list`);

  return (
    <div className="dashboard-content">
      <PageHeader title={title} description="Maintain the category options available to your company." />
      <FormFeedback error={error} saved={saved} />
      <form className="admin-panel admin-category-form" action={addAction}>
        <label className="admin-field">
          <span>New Category <b aria-hidden="true">*</b></span>
          <input name="name" required maxLength={100} />
        </label>
        <button className="primary-button" type="submit">Add Category</button>
      </form>
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Category</th><th>Status</th><th>Update status</th></tr></thead>
            <tbody>
              {(categories ?? []).map((category) => (
                <tr key={category.id}>
                  <td>{category.name}</td>
                  <td><span className={`status-pill${category.is_active ? " is-active" : ""}`}>{category.is_active ? "Active" : "Inactive"}</span></td>
                  <td>
                    <form action={updateAction}>
                      <input type="hidden" name="id" value={category.id} />
                      <label className="admin-check">
                        <input type="checkbox" name="is_active" defaultChecked={category.is_active} />
                        <span>Active</span>
                      </label>
                      <button className="table-action admin-inline-action" type="submit">Save</button>
                    </form>
                  </td>
                </tr>
              ))}
              {!categories?.length && <tr><td className="admin-empty-cell" colSpan={3}>No categories found.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
