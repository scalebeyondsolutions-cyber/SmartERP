import Link from "next/link";
import { notFound } from "next/navigation";
import { assignSelectedLeads } from "@/app/dashboard/employee-lead-assignment-actions";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireCompanyPageAccess } from "@/lib/admin-auth";
import { getEmployeeLeadAssignmentData } from "@/lib/employee-lead-assignment-data";

export default async function ManageEmployeeLeadsPage({
  params,
  searchParams,
}: {
  params: Promise<{ employeeId: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/lead-assignment");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [{ employeeId }, query] = await Promise.all([params, searchParams]);
  const { employee, leads, customers, employees } = await getEmployeeLeadAssignmentData(
    profile.company_id,
    employeeId,
  );
  if (!employee || employee.employment_status !== "Joined") notFound();

  const customerNames = new Map(
    customers.map((customer) => [
      customer.id,
      customer.company_institution_name || customer.customer_name,
    ]),
  );
  const employeeNames = new Map(employees.map((item) => [item.user_id, item.name]));
  const groups = new Map<string, typeof leads>();
  for (const lead of leads) {
    const group = groups.get(lead.customer_id) ?? [];
    group.push(lead);
    groups.set(lead.customer_id, group);
  }
  const customerGroups = [...groups.entries()].sort((left, right) =>
    (customerNames.get(left[0]) ?? "").localeCompare(customerNames.get(right[0]) ?? ""),
  );

  return (
    <div className="dashboard-content">
      <PageHeader
        title={`Manage Leads · ${employee.name}`}
        description={`Employee ID: ${employee.emp_id}. Select open leads grouped by customer. Saving adds or reassigns checked leads; unchecked leads are unchanged.`}
      />
      <FormFeedback error={query.error} saved={query.saved} />
      {!leads.length ? (
        <section className="empty-state">
          <h2>No open leads found</h2>
          <p>There are no open leads available for assignment in this company.</p>
        </section>
      ) : (
        <form className="admin-form" action={assignSelectedLeads}>
          <input type="hidden" name="employee_user_id" value={employee.user_id} />
          {customerGroups.map(([customerId, customerLeads]) => (
            <fieldset className="admin-fieldset" key={customerId}>
              <legend>{customerNames.get(customerId) ?? "Customer"}</legend>
              <div className="admin-check-grid">
                {customerLeads.map((lead) => (
                  <label className="admin-check" key={lead.id}>
                    <input
                      type="checkbox"
                      name="lead_ids"
                      value={lead.id}
                      defaultChecked={lead.assigned_to === employee.user_id}
                    />
                    <span>
                      {lead.title}
                      <small>
                        {lead.status} · Currently assigned to {lead.assigned_to
                          ? employeeNames.get(lead.assigned_to) ?? "another employee"
                          : "Unassigned"}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="admin-form-actions">
            <button className="primary-button" type="submit">Assign Selected Leads</button>
            <Link className="secondary-button" href="/dashboard/lead-assignment">Back to Employees</Link>
          </div>
        </form>
      )}
    </div>
  );
}
