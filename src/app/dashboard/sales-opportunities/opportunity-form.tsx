import Link from "next/link";
import { saveSalesOpportunity } from "@/app/dashboard/sales-actions";
import { OPPORTUNITY_STAGES } from "@/lib/sales-options";
import { FormFeedback, PageHeader } from "@/components/admin-ui";

type SalesPerson = { id: string; name: string };

export type OpportunityRecord = {
  id: string;
  lead_id: string;
  opportunity_name: string;
  requirement_summary: string | null;
  estimated_deal_value: number | null;
  sales_person: string;
  assigned_date: string;
  expected_closing_date: string | null;
  stage: string;
  competitor_details: string | null;
  remarks: string | null;
  customer_name: string;
  project_name: string;
};

export function OpportunityForm({
  opportunity,
  salesPeople,
  error,
  saved,
}: {
  opportunity: OpportunityRecord;
  salesPeople: SalesPerson[];
  error?: string;
  saved?: string;
}) {
  return (
    <div className="dashboard-content">
      <PageHeader title="Manage Sales Opportunity" description="Update deal ownership, stage, value, and sales notes." />
      <FormFeedback error={error} saved={saved} />
      <section className="admin-panel opportunity-summary">
        <p><strong>Opportunity ID</strong><span>OPP-{opportunity.id.replace(/-/g, "").slice(0, 8).toUpperCase()}</span></p>
        <p><strong>Lead ID</strong><span>LEAD-{opportunity.lead_id.replace(/-/g, "").slice(0, 8).toUpperCase()}</span></p>
        <p><strong>Customer</strong><span>{opportunity.customer_name}</span></p>
        <p><strong>Project</strong><span>{opportunity.project_name}</span></p>
      </section>
      <form className="admin-form" action={saveSalesOpportunity}>
        <input type="hidden" name="id" value={opportunity.id} />
        <div className="admin-form-grid">
          <label className="admin-field">
            <span>Opportunity Name <b aria-hidden="true">*</b></span>
            <input name="opportunity_name" required maxLength={200} defaultValue={opportunity.opportunity_name} />
          </label>
          <label className="admin-field">
            <span>Sales Person <b aria-hidden="true">*</b></span>
            <select name="sales_person" required defaultValue={opportunity.sales_person}>
              {salesPeople.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Estimated Deal Value (INR)</span>
            <input name="estimated_deal_value" type="number" min={0} step="0.01" defaultValue={opportunity.estimated_deal_value ?? ""} />
          </label>
          <label className="admin-field">
            <span>Assigned Date <b aria-hidden="true">*</b></span>
            <input name="assigned_date" type="date" required defaultValue={opportunity.assigned_date} />
          </label>
          <label className="admin-field">
            <span>Expected Closing Date</span>
            <input name="expected_closing_date" type="date" defaultValue={opportunity.expected_closing_date ?? ""} />
          </label>
          <label className="admin-field">
            <span>Opportunity Stage</span>
            <select name="stage" defaultValue={opportunity.stage}>
              {OPPORTUNITY_STAGES.map((stage) => <option key={stage}>{stage}</option>)}
            </select>
          </label>
        </div>
        <label className="admin-field">
          <span>Requirement Summary</span>
          <textarea className="admin-textarea" name="requirement_summary" rows={3} maxLength={5000} defaultValue={opportunity.requirement_summary ?? ""} />
        </label>
        <label className="admin-field">
          <span>Competitor Details</span>
          <textarea className="admin-textarea" name="competitor_details" rows={2} maxLength={3000} defaultValue={opportunity.competitor_details ?? ""} />
        </label>
        <label className="admin-field">
          <span>Remarks</span>
          <textarea className="admin-textarea" name="remarks" rows={3} maxLength={3000} defaultValue={opportunity.remarks ?? ""} />
        </label>
        <div className="admin-form-actions">
          <button className="primary-button" type="submit">Save Opportunity</button>
          <Link className="secondary-button" href="/dashboard/sales-opportunities">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
