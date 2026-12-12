import Link from "next/link";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { recordTelecallingFollowUp } from "@/app/dashboard/crm-actions";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { getCompanyEmployeeOptions } from "@/lib/crm-data";
import { LEAD_STATUSES } from "@/lib/crm-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  CONTACT_STATUSES,
  CUSTOMER_RESPONSES,
  FOLLOW_UP_MODES,
  FOLLOW_UP_STATUSES,
  todayInIndia,
} from "@/lib/telecalling-options";

export default async function RecordFollowUpPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; leadId?: string }>;
}) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/todays-follow-ups");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const supabase = await createSupabaseServerClient();
  const statuses = LEAD_STATUSES.filter((status) => !["Converted", "Lost", "Not Interested"].includes(status));
  let leadQuery = supabase
    .from("leads")
    .select("id, title, customer_id, project_id, assigned_to")
    .eq("company_id", profile.company_id)
    .in("status", statuses)
    .order("created_at", { ascending: false });
  if (profile.role !== "company_admin") {
    leadQuery = leadQuery.eq("assigned_to", user.id);
  }
  const [{ data: leads, error: leadsError }, employees, params] = await Promise.all([
    leadQuery,
    getCompanyEmployeeOptions(profile.company_id),
    searchParams,
  ]);
  throwIfSupabaseError(leadsError, "Telecalling lead list");
  const customerIds = [...new Set((leads ?? []).map((lead) => lead.customer_id))];
  const projectIds = [...new Set((leads ?? []).map((lead) => lead.project_id))];
  const [customersResult, projectsResult] = await Promise.all([
    customerIds.length
      ? supabase.from("customers").select("id, customer_name").in("id", customerIds)
      : Promise.resolve({ data: [], error: null }),
    projectIds.length
      ? supabase.from("projects").select("id, name").in("id", projectIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  throwIfSupabaseError(customersResult.error, "Telecalling customer lookup");
  throwIfSupabaseError(projectsResult.error, "Telecalling project lookup");
  const customers = new Map((customersResult.data ?? []).map((customer) => [customer.id, customer.customer_name]));
  const projects = new Map((projectsResult.data ?? []).map((project) => [project.id, project.name]));

  return (
    <div className="dashboard-content">
      <PageHeader title="Record Follow-up" description="Log a customer contact and update the lead status in the same save." />
      <FormFeedback error={params.error} />
      {!leads?.length && (
        <p className="admin-feedback admin-feedback-error">
          No active leads are assigned to you. <Link href="/dashboard/lead-list">View lead list</Link>.
        </p>
      )}
      <form className="admin-form" action={recordTelecallingFollowUp}>
        <div className="admin-form-grid">
          <label className="admin-field">
            <span>Lead <b aria-hidden="true">*</b></span>
            <select name="lead_id" required defaultValue={params.leadId ?? ""}>
              <option value="" disabled>Select lead</option>
              {(leads ?? []).map((lead) => (
                <option key={lead.id} value={lead.id}>
                  {lead.title} · {customers.get(lead.customer_id) ?? "Customer"} · {projects.get(lead.project_id) ?? "Project"}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-field">
            <span>Telecaller Name <b aria-hidden="true">*</b></span>
            <select name="telecaller_id" required defaultValue={user.id}>
              {employees
                .filter((employee) => profile.role === "company_admin" || employee.id === user.id)
                .map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Follow-up Date <b aria-hidden="true">*</b></span>
            <input name="follow_up_date" type="date" required defaultValue={todayInIndia()} />
          </label>
          <label className="admin-field">
            <span>Follow-up Time <b aria-hidden="true">*</b></span>
            <input name="follow_up_time" type="time" required />
          </label>
          <label className="admin-field">
            <span>Follow-up Mode <b aria-hidden="true">*</b></span>
            <select name="follow_up_mode" required defaultValue="Phone">
              {FOLLOW_UP_MODES.map((mode) => <option key={mode}>{mode}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Contact Status <b aria-hidden="true">*</b></span>
            <select name="contact_status" required defaultValue="Connected">
              {CONTACT_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Customer Response <b aria-hidden="true">*</b></span>
            <select name="customer_response" required defaultValue="Need Time">
              {CUSTOMER_RESPONSES.map((response) => <option key={response}>{response}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Next Follow-up Date</span>
            <input name="next_follow_up_date" type="date" />
          </label>
          <label className="admin-field">
            <span>Next Follow-up Time</span>
            <input name="next_follow_up_time" type="time" />
          </label>
          <label className="admin-field">
            <span>Follow-up Status <b aria-hidden="true">*</b></span>
            <select name="follow_up_status" required defaultValue="Completed">
              {FOLLOW_UP_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Lead Status <b aria-hidden="true">*</b></span>
            <select name="lead_status" required defaultValue="Contacted">
              {LEAD_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
        </div>
        <label className="admin-field">
          <span>Discussion Notes</span>
          <textarea className="admin-textarea" name="discussion_notes" rows={4} maxLength={8000} />
        </label>
        <label className="admin-field">
          <span>Remarks</span>
          <textarea className="admin-textarea" name="remarks" rows={3} maxLength={4000} />
        </label>
        <div className="admin-form-actions">
          <button className="primary-button" type="submit" disabled={!leads?.length}>Save Follow-up</button>
          <Link className="secondary-button" href="/dashboard/todays-follow-ups">Back to today's follow-ups</Link>
        </div>
      </form>
    </div>
  );
}
