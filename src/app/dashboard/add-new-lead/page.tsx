import Link from "next/link";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { createLead } from "@/app/dashboard/crm-actions";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { getCompanyEmployeeOptions } from "@/lib/crm-data";
import { CUSTOMER_SOURCES, LEAD_PRIORITIES, LEAD_STATUSES } from "@/lib/crm-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function NewLeadPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; customerId?: string }>;
}) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/add-new-lead");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const supabase = await createSupabaseServerClient();
  const [{ data: customers, error: customerError }, { data: projects, error: projectError }, employees, params] =
    await Promise.all([
      supabase
        .from("customers")
        .select("id, customer_name, company_institution_name")
        .eq("company_id", profile.company_id)
        .eq("status", "Active")
        .order("customer_name"),
      supabase
        .from("projects")
        .select("id, name, code")
        .eq("company_id", profile.company_id)
        .eq("status", "Active")
        .order("name"),
      getCompanyEmployeeOptions(profile.company_id),
      searchParams,
    ]);
  throwIfSupabaseError(customerError, "Lead customer list");
  throwIfSupabaseError(projectError, "Lead project list");
  const hasChoices = Boolean(customers?.length && projects?.length && employees.length);
  const creatorName = employees.find((employee) => employee.id === user.id)?.name
    ?? profile.username
    ?? `Employee ${user.id.slice(0, 8)}`;

  return (
    <div className="dashboard-content">
      <PageHeader title="Add New Lead" description="Select a registered customer and project, capture requirements, and assign the lead to a telecaller." />
      <FormFeedback error={params.error} />
      {!customers?.length && (
        <p className="admin-feedback admin-feedback-error">
          Register a customer before creating a lead. <Link href="/dashboard/add-customer">Add Customer</Link>.
        </p>
      )}
      {!projects?.length && (
        <p className="admin-feedback admin-feedback-error">
          Add an active project before creating a lead. <Link href="/dashboard/projects/new">Add Project</Link>.
        </p>
      )}
      <form className="admin-form" action={createLead}>
        <div className="admin-form-grid">
          <label className="admin-field">
            <span>Customer <b aria-hidden="true">*</b></span>
            <select name="customer_id" required defaultValue={params.customerId ?? ""}>
              <option value="" disabled>Select customer</option>
              {(customers ?? []).map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.customer_name}{customer.company_institution_name ? ` · ${customer.company_institution_name}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-field">
            <span>Project <b aria-hidden="true">*</b></span>
            <select name="project_id" required defaultValue="">
              <option value="" disabled>Select project</option>
              {(projects ?? []).map((project) => <option key={project.id} value={project.id}>{project.name} · {project.code}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Lead Title <b aria-hidden="true">*</b></span>
            <input name="title" required maxLength={200} />
          </label>
          <label className="admin-field">
            <span>Estimated Budget</span>
            <input name="estimated_budget" type="number" min="0" step="0.01" />
          </label>
          <label className="admin-field">
            <span>Expected Closing Date</span>
            <input name="expected_closing_date" type="date" />
          </label>
          <label className="admin-field">
            <span>Lead Priority <b aria-hidden="true">*</b></span>
            <select name="priority" defaultValue="Medium">
              {LEAD_PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Lead Source <b aria-hidden="true">*</b></span>
            <select name="source" required defaultValue="Field Visit">
              {CUSTOMER_SOURCES.map((source) => <option key={source}>{source}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Created By</span>
            <input value={creatorName} readOnly />
          </label>
          <label className="admin-field">
            <span>Assigned To · Telecaller <b aria-hidden="true">*</b></span>
            <select name="assigned_to" required defaultValue="">
              <option value="" disabled>Select telecaller</option>
              {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Lead Status <b aria-hidden="true">*</b></span>
            <select name="status" defaultValue="Assigned">
              {LEAD_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
        </div>
        <label className="admin-field">
          <span>Lead Description</span>
          <textarea className="admin-textarea" name="description" rows={3} maxLength={4000} />
        </label>
        <label className="admin-field">
          <span>Requirement Details</span>
          <textarea className="admin-textarea" name="requirement_details" rows={4} maxLength={8000} />
        </label>
        <p className="admin-help">Lead ID and Created Date are generated automatically. Customer registration remains separate; a customer can have multiple leads.</p>
        <div className="admin-form-actions">
          <button className="primary-button" type="submit" disabled={!hasChoices}>Create and Assign Lead</button>
          <Link className="secondary-button" href="/dashboard/lead-list">View Leads</Link>
        </div>
      </form>
    </div>
  );
}
