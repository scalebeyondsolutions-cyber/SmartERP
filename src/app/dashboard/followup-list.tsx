import Link from "next/link";
import {
  completeTelecallingFollowUp,
  transferQualifiedLeadToSales,
} from "@/app/dashboard/crm-actions";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { getCompanyEmployeeOptions } from "@/lib/crm-data";
import { crmRecordNumber } from "@/lib/crm-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { todayInIndia } from "@/lib/telecalling-options";

type ListMode = "today" | "pending" | "history";
const PAGE_SIZE = 25;

const headings: Record<ListMode, { title: string; description: string; route: string }> = {
  today: {
    title: "Today's Follow-ups",
    description: "Work today's scheduled calls and overdue pending follow-ups.",
    route: "/dashboard/todays-follow-ups",
  },
  pending: {
    title: "Pending Follow-ups",
    description: "Review follow-ups that are still awaiting completion.",
    route: "/dashboard/pending-follow-ups",
  },
  history: {
    title: "Follow-up History",
    description: "Review the recorded contact history for your assigned leads.",
    route: "/dashboard/follow-up-history",
  },
};

function displayDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN");
}

export async function FollowupListPage({
  mode,
  searchParams,
}: {
  mode: ListMode;
  searchParams: Promise<{ page?: string; error?: string; saved?: string }>;
}) {
  const definition = headings[mode];
  const { user, profile } = await requireCompanyPageAccess(definition.route);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const today = todayInIndia();
  const supabase = await createSupabaseServerClient();
  let request = supabase
    .from("telecalling_followups")
    .select(
      "id, lead_id, telecaller_id, follow_up_date, follow_up_time, follow_up_mode, contact_status, customer_response, discussion_notes, next_follow_up_date, next_follow_up_time, follow_up_status, lead_status, remarks, created_at",
      { count: "exact" },
    )
    .eq("company_id", profile.company_id);

  if (mode === "today") {
    request = request.or(
      `follow_up_date.eq.${today},and(follow_up_date.lt.${today},follow_up_status.eq.Pending)`,
    );
  } else if (mode === "pending") {
    request = request.eq("follow_up_status", "Pending");
  }
  request = request.order(mode === "history" ? "created_at" : "follow_up_date", {
    ascending: mode !== "history",
  });
  if (mode !== "history") request = request.order("follow_up_time", { ascending: true });
  const { data: followups, count, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Telecalling follow-up list");

  const { data: transfers, error: transfersError } = mode === "history"
    ? await supabase
        .from("lead_assignment_history")
        .select("id, lead_id, from_user_id, to_user_id, changed_by, remarks, created_at")
        .eq("company_id", profile.company_id)
        .order("created_at", { ascending: false })
        .limit(PAGE_SIZE)
    : { data: [], error: null };
  throwIfSupabaseError(transfersError, "Lead transfer history");

  const leadIds = [...new Set([
    ...(followups ?? []).map((followup) => followup.lead_id),
    ...(transfers ?? []).map((transfer) => transfer.lead_id),
  ])];
  const [{ data: leads, error: leadsError }, employees] = await Promise.all([
    leadIds.length
      ? supabase
          .from("leads")
          .select("id, title, customer_id, project_id, assigned_to, status")
          .in("id", leadIds)
      : Promise.resolve({ data: [], error: null }),
    mode === "today" ? getCompanyEmployeeOptions(profile.company_id) : Promise.resolve([]),
  ]);
  throwIfSupabaseError(leadsError, "Telecalling lead lookup");
  const customerIds = [...new Set((leads ?? []).map((lead) => lead.customer_id))];
  const projectIds = [...new Set((leads ?? []).map((lead) => lead.project_id))];
  const telecallerIds = [...new Set([
    ...(followups ?? []).map((followup) => followup.telecaller_id),
    ...(transfers ?? []).flatMap((transfer) => [transfer.from_user_id, transfer.to_user_id, transfer.changed_by]),
  ])];
  const [customersResult, projectsResult, telecallersResult] = await Promise.all([
    customerIds.length
      ? supabase.from("customers").select("id, customer_name").in("id", customerIds)
      : Promise.resolve({ data: [], error: null }),
    projectIds.length
      ? supabase.from("projects").select("id, name").in("id", projectIds)
      : Promise.resolve({ data: [], error: null }),
    telecallerIds.length
      ? supabase.from("employees").select("user_id, name").in("user_id", telecallerIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  throwIfSupabaseError(customersResult.error, "Telecalling customer lookup");
  throwIfSupabaseError(projectsResult.error, "Telecalling project lookup");
  throwIfSupabaseError(telecallersResult.error, "Telecaller lookup");
  const leadById = new Map((leads ?? []).map((lead) => [lead.id, lead]));
  const customerNames = new Map((customersResult.data ?? []).map((customer) => [customer.id, customer.customer_name]));
  const projectNames = new Map((projectsResult.data ?? []).map((project) => [project.id, project.name]));
  const telecallerNames = new Map((telecallersResult.data ?? []).map((person) => [
    person.user_id,
    person.name,
  ]));
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);

  return (
    <div className="dashboard-content">
      <PageHeader
        title={definition.title}
        description={definition.description}
        action={mode === "today" ? { href: "/dashboard/todays-follow-ups/new", label: "Add Follow-up" } : undefined}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table className="admin-table telecalling-table">
            <thead>
              <tr>
                <th>Follow-up ID</th><th>Due</th><th>Lead</th><th>Customer</th><th>Project</th>
                <th>Telecaller</th><th>Mode / Contact</th><th>Response</th><th>Next Follow-up</th><th>Follow-up</th><th>Lead Status</th><th>Discussion Notes</th><th>Remarks</th>
                {mode === "today" && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {(followups ?? []).map((followup) => {
                const lead = leadById.get(followup.lead_id);
                const overdue = followup.follow_up_status === "Pending" && followup.follow_up_date < today;
                const canTransfer = mode === "today"
                  && lead?.status === "Qualified"
                  && (profile.role === "company_admin" || lead.assigned_to === user.id);
                const transferOptions = employees.filter((employee) => employee.id !== lead?.assigned_to);
                return (
                  <tr key={followup.id}>
                    <td>{crmRecordNumber("FUP", followup.id)}</td>
                    <td>
                      <span className={overdue ? "telecalling-overdue" : ""}>{displayDate(followup.follow_up_date)}</span>
                      <small className="admin-cell-subtitle">{followup.follow_up_time.slice(0, 5)}{overdue ? " · Overdue" : ""}</small>
                    </td>
                    <td>{lead ? `${crmRecordNumber("LEAD", lead.id)} · ${lead.title}` : crmRecordNumber("LEAD", followup.lead_id)}</td>
                    <td>{lead ? customerNames.get(lead.customer_id) ?? "—" : "—"}</td>
                    <td>{lead ? projectNames.get(lead.project_id) ?? "—" : "—"}</td>
                    <td>{telecallerNames.get(followup.telecaller_id) ?? "—"}</td>
                    <td>{followup.follow_up_mode}<small className="admin-cell-subtitle">{followup.contact_status}</small></td>
                    <td>{followup.customer_response}</td>
                    <td>{followup.next_follow_up_date ? displayDate(followup.next_follow_up_date) : "—"}
                      {followup.next_follow_up_time && <small className="admin-cell-subtitle">{followup.next_follow_up_time.slice(0, 5)}</small>}
                    </td>
                    <td><span className={`status-pill${followup.follow_up_status === "Completed" ? " is-active" : ""}`}>{followup.follow_up_status}</span></td>
                    <td>{lead?.status ?? followup.lead_status}</td>
                    <td className="telecalling-notes">{followup.discussion_notes || "—"}</td>
                    <td className="telecalling-notes">{followup.remarks || "—"}</td>
                    {mode === "today" && (
                      <td className="telecalling-actions">
                        {followup.follow_up_status === "Pending" && (
                          <form action={completeTelecallingFollowUp}>
                            <input type="hidden" name="follow_up_id" value={followup.id} />
                            <button className="table-action admin-inline-action" type="submit">Mark completed</button>
                          </form>
                        )}
                        {canTransfer && transferOptions.length > 0 && (
                          <details className="transfer-details">
                            <summary>Transfer to sales</summary>
                            <form action={transferQualifiedLeadToSales}>
                              <input type="hidden" name="lead_id" value={lead.id} />
                              <select name="sales_user_id" required defaultValue="">
                                <option value="" disabled>Select sales person</option>
                                {transferOptions.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                              </select>
                              <input name="transfer_remarks" placeholder="Transfer notes (optional)" maxLength={1000} />
                              <button className="secondary-button" type="submit">Confirm transfer</button>
                            </form>
                          </details>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              {!followups?.length && (
                <tr><td className="admin-empty-cell" colSpan={mode === "today" ? 14 : 13}>
                  {mode === "today" ? "No follow-ups are due today or overdue." : mode === "pending" ? "No pending follow-ups." : "No follow-up history found."}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query="" path={definition.route} />
      </section>
      {mode === "history" && (
        <section className="admin-panel crm-transfer-history">
          <div className="section-heading">
            <div>
              <h2>Qualified lead transfers</h2>
              <p className="muted">Audit trail of leads transferred to sales.</p>
            </div>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Lead</th><th>From</th><th>To</th><th>Transferred By</th><th>Date</th><th>Remarks</th></tr></thead>
              <tbody>
                {(transfers ?? []).map((transfer) => {
                  const lead = leadById.get(transfer.lead_id);
                  return (
                    <tr key={transfer.id}>
                      <td>{lead ? `${crmRecordNumber("LEAD", lead.id)} · ${lead.title}` : crmRecordNumber("LEAD", transfer.lead_id)}</td>
                      <td>{telecallerNames.get(transfer.from_user_id) ?? "—"}</td>
                      <td>{telecallerNames.get(transfer.to_user_id) ?? "—"}</td>
                      <td>{telecallerNames.get(transfer.changed_by) ?? "—"}</td>
                      <td>{new Date(transfer.created_at).toLocaleString("en-IN")}</td>
                      <td>{transfer.remarks ?? "—"}</td>
                    </tr>
                  );
                })}
                {!transfers?.length && <tr><td className="admin-empty-cell" colSpan={6}>No qualified lead transfers found.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
