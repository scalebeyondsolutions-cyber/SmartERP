import { pickUnassignedLead, transferLead } from "@/app/dashboard/lead-assignment-actions";
import type { LeadAssignmentCard } from "@/lib/lead-assignment-data";
import Link from "next/link";

type EmployeeOption = { user_id: string; name: string };

export function LeadAssignmentCards({
  leads,
  mode,
  employees = [],
}: {
  leads: LeadAssignmentCard[];
  mode: "mine" | "unassigned" | "transfer";
  employees?: EmployeeOption[];
}) {
  if (!leads.length) {
    return <section className="empty-state"><h2>No leads found</h2><p>There are no leads in this list right now.</p></section>;
  }

  return (
    <div className="lead-assignment-grid">
      {leads.map((lead) => {
        const card = (
        <article className="lead-assignment-card" key={lead.id}>
          <div className="lead-assignment-card-heading">
            <h2>{lead.title}</h2>
            <span className="status-pill">{lead.status}</span>
          </div>
          <dl>
            <div><dt>Customer</dt><dd>{lead.customer}</dd></div>
            <div><dt>Project</dt><dd>{lead.project}</dd></div>
            <div><dt>Priority</dt><dd>{lead.priority}</dd></div>
            <div><dt>Budget</dt><dd>{lead.estimated_budget == null ? "—" : `INR ${Number(lead.estimated_budget).toLocaleString("en-IN")}`}</dd></div>
            <div><dt>Expected Close</dt><dd>{lead.expected_closing_date ?? "—"}</dd></div>
            <div><dt>Created</dt><dd>{new Date(lead.created_at).toLocaleDateString("en-IN")}</dd></div>
          </dl>
          {mode === "unassigned" && (
            <form action={pickUnassignedLead}>
              <input type="hidden" name="lead_id" value={lead.id} />
              <button className="primary-button" type="submit">Pick</button>
            </form>
          )}
          {mode === "transfer" && (
            <form className="lead-transfer-form" action={transferLead}>
              <input type="hidden" name="lead_id" value={lead.id} />
              <label className="admin-field">
                <span>Transfer to</span>
                <select name="assigned_to" defaultValue="">
                  <option value="">Unassigned Leads</option>
                  {employees.map((employee) => (
                    <option key={employee.user_id} value={employee.user_id}>{employee.name}</option>
                  ))}
                </select>
              </label>
              <label className="admin-field lead-transfer-remarks">
                <span>Transfer details</span>
                <input name="transfer_remarks" maxLength={1000} placeholder="Optional" />
              </label>
              <button className="secondary-button" type="submit">Transfer</button>
            </form>
          )}
        </article>
        );
        return mode === "mine"
          ? <Link className="lead-assignment-card-link" href={`/dashboard/my-leads/${lead.id}`} key={lead.id}>{card}</Link>
          : card;
      })}
    </div>
  );
}
