import Link from "next/link";
import { notFound } from "next/navigation";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { saveLeadDetails } from "@/app/dashboard/lead-detail-actions";
import { CUSTOMER_SOURCES, LEAD_PRIORITIES, LEAD_STATUSES, crmRecordNumber } from "@/lib/crm-options";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type LeadTab = "details" | "track" | "followups" | "quotes" | "history";

const TABS: { id: LeadTab; label: string }[] = [
  { id: "details", label: "Detail" },
  { id: "track", label: "Call Tracking" },
  { id: "followups", label: "Follow-ups" },
  { id: "quotes", label: "Quotations" },
  { id: "history", label: "History" },
];

function tabHref(route: string, id: string, tab: LeadTab) {
  return `${route}/${id}?tab=${tab}`;
}

function dateTime(value: string) {
  return new Date(value).toLocaleString("en-IN");
}

export async function LeadDetailsPage({
  id,
  route,
  searchParams,
}: {
  id: string;
  route: "/dashboard/lead-list" | "/dashboard/my-leads";
  searchParams: Promise<{ tab?: string; error?: string; saved?: string }>;
}) {
  const { user, profile } = await requireCompanyPageAccess(route);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const activeTab = TABS.some((tab) => tab.id === params.tab)
    ? params.tab as LeadTab
    : "details";
  const supabase = await createSupabaseServerClient();
  let leadQuery = supabase.from("leads")
    .select("id, customer_id, project_id, title, description, requirement_details, estimated_budget, expected_closing_date, priority, source, status, assigned_to, created_by, created_at, updated_at")
    .eq("id", id)
    .eq("company_id", profile.company_id);
  if (route === "/dashboard/my-leads") {
    leadQuery = leadQuery.eq("assigned_to", user.id);
  }
  const { data: lead, error: leadError } = await leadQuery.maybeSingle();
  throwIfSupabaseError(leadError, "Lead details");
  if (!lead) notFound();

  const [
    { data: customers, error: customersError },
    { data: projects, error: projectsError },
    { data: employees, error: employeesError },
    { data: followups, error: followupsError },
    { data: assignmentHistory, error: historyError },
    { data: quotations, error: quotationsError },
  ] = await Promise.all([
    supabase.from("customers").select("id, customer_name, company_institution_name")
      .eq("company_id", profile.company_id)
      .order("customer_name"),
    supabase.from("projects").select("id, name, code, status")
      .eq("company_id", profile.company_id)
      .order("name"),
    supabase.from("employees").select("user_id, name, emp_id, employment_status")
      .eq("company_id", profile.company_id)
      .order("name"),
    supabase.from("telecalling_followups")
      .select("id, telecaller_id, follow_up_date, follow_up_time, follow_up_mode, contact_status, customer_response, discussion_notes, next_follow_up_date, next_follow_up_time, follow_up_status, lead_status, remarks, created_at")
      .eq("company_id", profile.company_id)
      .eq("lead_id", id)
      .order("follow_up_date", { ascending: false })
      .order("follow_up_time", { ascending: false }),
    supabase.from("lead_assignment_history")
      .select("id, from_user_id, to_user_id, changed_by, remarks, created_at")
      .eq("company_id", profile.company_id)
      .eq("lead_id", id)
      .order("created_at", { ascending: false }),
    supabase.from("quotations")
      .select("id, quotation_number, quotation_date, valid_until, grand_total, status, latest_version")
      .eq("company_id", profile.company_id)
      .eq("lead_id", id)
      .order("updated_at", { ascending: false }),
  ]);
  throwIfSupabaseError(customersError, "Lead customer options");
  throwIfSupabaseError(projectsError, "Lead project options");
  throwIfSupabaseError(employeesError, "Lead employee options");
  throwIfSupabaseError(followupsError, "Lead call and follow-up history");
  throwIfSupabaseError(historyError, "Lead assignment history");
  throwIfSupabaseError(quotationsError, "Lead quotations");

  const customerNames = new Map((customers ?? []).map((customer) => [
    customer.id,
    customer.company_institution_name
      ? `${customer.customer_name} · ${customer.company_institution_name}`
      : customer.customer_name,
  ]));
  const projectNames = new Map((projects ?? []).map((project) => [project.id, `${project.name} · ${project.code}`]));
  const employeesById = new Map((employees ?? []).map((employee) => [employee.user_id, employee]));
  const currentCustomer = customerNames.get(lead.customer_id) ?? "Customer";
  const employeeName = (employeeId: string | null) => employeeId
    ? employeesById.get(employeeId)?.name ?? "Former employee"
    : "Unassigned";

  return (
    <div className="dashboard-content">
      <PageHeader
        title={`${crmRecordNumber("LEAD", lead.id)} · ${lead.title}`}
        description={`${currentCustomer} · ${projectNames.get(lead.project_id) ?? "Project"}`}
      />
      <nav className="employee-tabs lead-detail-tabs" aria-label="Lead details">
        {TABS.map((tab) => (
          <Link
            className={activeTab === tab.id ? "is-selected" : ""}
            href={tabHref(route, id, tab.id)}
            key={tab.id}
          >
            {tab.label}
            {tab.id === "track" && ` (${(followups ?? []).filter((item) => item.follow_up_mode === "Phone").length})`}
            {tab.id === "followups" && ` (${followups?.length ?? 0})`}
            {tab.id === "quotes" && ` (${quotations?.length ?? 0})`}
            {tab.id === "history" && ` (${assignmentHistory?.length ?? 0})`}
          </Link>
        ))}
      </nav>
      <FormFeedback error={params.error} saved={params.saved} />

      {activeTab === "details" && (
        <form className="admin-form" action={saveLeadDetails}>
          <input type="hidden" name="lead_id" value={lead.id} />
          <input type="hidden" name="return_route" value={route} />
          <div className="admin-form-grid">
            <label className="admin-field">
              <span>Lead Title <b aria-hidden="true">*</b></span>
              <input name="title" required maxLength={200} defaultValue={lead.title} />
            </label>
            <label className="admin-field">
              <span>Customer <b aria-hidden="true">*</b></span>
              <select name="customer_id" required defaultValue={lead.customer_id}>
                {(customers ?? []).map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customerNames.get(customer.id)}
                  </option>
                ))}
              </select>
            </label>
            <label className="admin-field">
              <span>Project <b aria-hidden="true">*</b></span>
              <select name="project_id" required defaultValue={lead.project_id}>
                {(projects ?? []).map((project) => (
                  <option key={project.id} value={project.id}>
                    {projectNames.get(project.id)}
                  </option>
                ))}
              </select>
            </label>
            <label className="admin-field">
              <span>Estimated Budget</span>
              <input name="estimated_budget" type="number" min={0} step="0.01" defaultValue={lead.estimated_budget ?? ""} />
            </label>
            <label className="admin-field">
              <span>Expected Closing Date</span>
              <input name="expected_closing_date" type="date" defaultValue={lead.expected_closing_date ?? ""} />
            </label>
            <label className="admin-field">
              <span>Priority <b aria-hidden="true">*</b></span>
              <select name="priority" defaultValue={lead.priority}>
                {LEAD_PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
              </select>
            </label>
            <label className="admin-field">
              <span>Lead Source <b aria-hidden="true">*</b></span>
              <select name="source" defaultValue={lead.source}>
                {CUSTOMER_SOURCES.map((source) => <option key={source}>{source}</option>)}
              </select>
            </label>
            <label className="admin-field">
              <span>Status <b aria-hidden="true">*</b></span>
              <select name="status" defaultValue={lead.status}>
                {LEAD_STATUSES.map((status) => <option key={status}>{status}</option>)}
              </select>
            </label>
            <label className="admin-field">
              <span>Assigned To</span>
              <select name="assigned_to" defaultValue={lead.assigned_to ?? ""}>
                <option value="">Unassigned</option>
                {(employees ?? []).map((employee) => (
                  <option key={employee.user_id} value={employee.user_id}>
                    {employee.name}{employee.employment_status !== "Joined" ? " · Relieved" : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="admin-field">
            <span>Description</span>
            <textarea className="admin-textarea" name="description" rows={3} maxLength={4000} defaultValue={lead.description ?? ""} />
          </label>
          <label className="admin-field">
            <span>Requirement Details</span>
            <textarea className="admin-textarea" name="requirement_details" rows={4} maxLength={8000} defaultValue={lead.requirement_details ?? ""} />
          </label>
          <div className="lead-detail-metadata">
            <span>Created by: {employeeName(lead.created_by)}</span>
            <span>Created: {dateTime(lead.created_at)}</span>
            <span>Last updated: {dateTime(lead.updated_at)}</span>
          </div>
          <div className="admin-form-actions">
            <button className="primary-button" type="submit">Save Lead</button>
            <Link className="secondary-button" href={route}>Back to Leads</Link>
          </div>
        </form>
      )}

      {activeTab === "track" && (
        <section className="admin-panel">
          <h2>Call Tracking</h2>
          <p className="muted">Phone interaction records logged for this lead. Audio recordings are not stored by the current system.</p>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Date / Time</th><th>Recorded By</th><th>Contact</th><th>Response</th><th>Discussion Notes</th><th>Next Follow-up</th><th>Remarks</th></tr></thead>
              <tbody>
                {(followups ?? []).filter((item) => item.follow_up_mode === "Phone").map((item) => (
                  <tr key={item.id}>
                    <td>{item.follow_up_date}<small className="admin-cell-subtitle">{item.follow_up_time.slice(0, 5)}</small></td>
                    <td>{employeeName(item.telecaller_id)}</td>
                    <td><span className="status-pill">{item.contact_status}</span></td>
                    <td>{item.customer_response}</td>
                    <td className="telecalling-notes">{item.discussion_notes || "—"}</td>
                    <td>{item.next_follow_up_date ?? "—"}{item.next_follow_up_time && <small className="admin-cell-subtitle">{item.next_follow_up_time.slice(0, 5)}</small>}</td>
                    <td className="telecalling-notes">{item.remarks || "—"}</td>
                  </tr>
                ))}
                {!(followups ?? []).some((item) => item.follow_up_mode === "Phone") && (
                  <tr><td className="admin-empty-cell" colSpan={7}>No phone tracking records found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === "followups" && (
        <section className="admin-panel">
          <h2>Follow-up History</h2>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Date / Time</th><th>Mode</th><th>Recorded By</th><th>Contact</th><th>Response</th><th>Status</th><th>Lead Status</th><th>Discussion Notes</th><th>Remarks</th></tr></thead>
              <tbody>
                {(followups ?? []).map((item) => (
                  <tr key={item.id}>
                    <td>{item.follow_up_date}<small className="admin-cell-subtitle">{item.follow_up_time.slice(0, 5)}</small></td>
                    <td>{item.follow_up_mode}</td>
                    <td>{employeeName(item.telecaller_id)}</td>
                    <td>{item.contact_status}</td>
                    <td>{item.customer_response}</td>
                    <td><span className={`status-pill${item.follow_up_status === "Completed" ? " is-active" : ""}`}>{item.follow_up_status}</span></td>
                    <td>{item.lead_status}</td>
                    <td className="telecalling-notes">{item.discussion_notes || "—"}</td>
                    <td className="telecalling-notes">{item.remarks || "—"}</td>
                  </tr>
                ))}
                {!followups?.length && <tr><td className="admin-empty-cell" colSpan={9}>No follow-ups found for this lead.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === "quotes" && (
        <section className="admin-panel">
          <h2>Quotations</h2>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Quotation No.</th><th>Date</th><th>Valid Until</th><th>Version</th><th>Total</th><th>Status</th></tr></thead>
              <tbody>
                {(quotations ?? []).map((quotation) => (
                  <tr key={quotation.id}>
                    <td>{quotation.quotation_number}</td>
                    <td>{quotation.quotation_date}</td>
                    <td>{quotation.valid_until}</td>
                    <td>{quotation.latest_version}</td>
                    <td>INR {Number(quotation.grand_total).toFixed(2)}</td>
                    <td><span className="status-pill">{quotation.status}</span></td>
                  </tr>
                ))}
                {!quotations?.length && <tr><td className="admin-empty-cell" colSpan={6}>No quotations are linked to this lead.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === "history" && (
        <section className="admin-panel">
          <h2>Assignment History</h2>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>From</th><th>To</th><th>Changed By</th><th>Date</th><th>Details</th></tr></thead>
              <tbody>
                {(assignmentHistory ?? []).map((entry) => (
                  <tr key={entry.id}>
                    <td>{employeeName(entry.from_user_id)}</td>
                    <td>{employeeName(entry.to_user_id)}</td>
                    <td>{employeeName(entry.changed_by)}</td>
                    <td>{dateTime(entry.created_at)}</td>
                    <td>{entry.remarks || "—"}</td>
                  </tr>
                ))}
                {!assignmentHistory?.length && <tr><td className="admin-empty-cell" colSpan={5}>No assignment history found for this lead.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
