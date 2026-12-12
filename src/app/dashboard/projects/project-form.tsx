import Link from "next/link";
import { saveProject } from "@/app/dashboard/crm-actions";
import { getProjectCategories } from "@/lib/crm-data";
import { requireCompanyPageAccess } from "@/lib/admin-auth";
import { CUSTOMER_STATUSES } from "@/lib/crm-options";
import { FormFeedback, PageHeader } from "@/components/admin-ui";

type Project = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  category_id: string;
  estimated_value: number | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
};

export async function ProjectFormPage({
  project,
  error,
  saved,
}: {
  project?: Project;
  error?: string;
  saved?: string;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/projects");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const categories = await getProjectCategories(profile.company_id);
  const route = project ? `/dashboard/projects/${project.id}` : "/dashboard/projects/new";

  return (
    <div className="dashboard-content">
      <PageHeader
        title={project ? "Edit Project" : "Add Project"}
        description={project ? "Update project information and availability." : "Create a project that can be selected when registering leads."}
      />
      <FormFeedback error={error} saved={saved} />
      {!categories.length && (
        <p className="admin-feedback admin-feedback-error">
          Add an active project category first. <Link href="/dashboard/project-categories">Manage project categories</Link>.
        </p>
      )}
      <form className="admin-form" action={saveProject}>
        {project && <input type="hidden" name="id" value={project.id} />}
        <div className="admin-form-grid">
          <label className="admin-field">
            <span>Project Name <b aria-hidden="true">*</b></span>
            <input name="name" required maxLength={200} defaultValue={project?.name ?? ""} />
          </label>
          <label className="admin-field">
            <span>Project Code <b aria-hidden="true">*</b></span>
            <input name="code" required maxLength={60} defaultValue={project?.code ?? ""} />
          </label>
          <label className="admin-field">
            <span>Project Category <b aria-hidden="true">*</b></span>
            <select name="category_id" required defaultValue={project?.category_id ?? ""}>
              <option value="" disabled>Select category</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Estimated Project Value</span>
            <input name="estimated_value" type="number" min="0" step="0.01" defaultValue={project?.estimated_value ?? ""} />
          </label>
          <label className="admin-field">
            <span>Project Start Date</span>
            <input name="start_date" type="date" defaultValue={project?.start_date ?? ""} />
          </label>
          <label className="admin-field">
            <span>Project End Date</span>
            <input name="end_date" type="date" defaultValue={project?.end_date ?? ""} />
          </label>
          <label className="admin-field">
            <span>Project Status</span>
            <select name="status" defaultValue={project?.status ?? "Active"}>
              {CUSTOMER_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
        </div>
        <label className="admin-field">
          <span>Project Description</span>
          <textarea className="admin-textarea" name="description" rows={4} maxLength={4000} defaultValue={project?.description ?? ""} />
        </label>
        <div className="admin-form-actions">
          <button className="primary-button" type="submit" disabled={!categories.length}>Save Project</button>
          <Link className="secondary-button" href="/dashboard/projects">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
