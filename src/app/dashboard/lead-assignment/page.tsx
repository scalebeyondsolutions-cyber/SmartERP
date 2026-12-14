import Link from "next/link";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireCompanyPageAccess } from "@/lib/admin-auth";
import { getLeadAssignmentEmployees } from "@/lib/employee-lead-assignment-data";

export default async function LeadAssignmentPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/lead-assignment");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [employees, query] = await Promise.all([
    getLeadAssignmentEmployees(profile.company_id),
    searchParams,
  ]);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Lead Assignment"
        description="Choose an employee to review and assign open leads."
      />
      <FormFeedback error={query.error} saved={query.saved} />
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Employee ID</th><th>Employee Name</th><th>Manage Leads</th></tr>
            </thead>
            <tbody>
              {employees.map((employee) => (
                <tr key={employee.user_id}>
                  <td>{employee.emp_id}</td>
                  <td>
                    {employee.name}
                    {employee.employment_status !== "Joined" && (
                      <small className="admin-help">{employee.employment_status} · not eligible for lead assignment</small>
                    )}
                  </td>
                  <td>
                    {employee.employment_status === "Joined"
                      ? <Link className="table-action" href={`/dashboard/lead-assignment/${employee.user_id}`}>Manage Leads</Link>
                      : "—"}
                  </td>
                </tr>
              ))}
              {!employees.length && (
                <tr><td className="admin-empty-cell" colSpan={3}>No employees found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
