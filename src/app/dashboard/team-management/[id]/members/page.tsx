import Link from "next/link";
import { notFound } from "next/navigation";
import { saveTeamMembers } from "@/app/dashboard/team-actions";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function TeamMembersPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/team-management", ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await createSupabaseServerClient();
  const [
    { data: team, error: teamError },
    { data: employees, error: employeesError },
    { data: assignments, error: assignmentsError },
  ] = await Promise.all([
    supabase.from("teams").select("id, name").eq("id", id).eq("company_id", profile.company_id).maybeSingle(),
    supabase.from("employees").select("id, name, emp_id, email")
      .eq("company_id", profile.company_id)
      .order("name"),
    supabase.from("team_members").select("employee_id").eq("team_id", id),
  ]);
  throwIfSupabaseError(teamError, "Team lookup");
  throwIfSupabaseError(employeesError, "Team employee list");
  throwIfSupabaseError(assignmentsError, "Team member assignments");
  if (!team) notFound();
  const selectedIds = new Set((assignments ?? []).map((assignment) => assignment.employee_id));

  return (
    <div className="dashboard-content">
      <PageHeader title={`Manage Members · ${team.name}`} description="Select the employees who belong to this team." />
      <FormFeedback error={query.error} saved={query.saved} />
      <form className="admin-form" action={saveTeamMembers}>
        <input type="hidden" name="team_id" value={team.id} />
        <fieldset className="admin-fieldset">
          <legend>Employees</legend>
          <div className="admin-check-grid">
            {(employees ?? []).map((employee) => (
              <label className="admin-check" key={employee.id}>
                <input type="checkbox" name="employee_ids" value={employee.id} defaultChecked={selectedIds.has(employee.id)} />
                <span>{employee.name} · {employee.emp_id}<small>{employee.email}</small></span>
              </label>
            ))}
            {!employees?.length && <p className="admin-empty-cell">No employees found.</p>}
          </div>
        </fieldset>
        <div className="admin-form-actions">
          <button className="primary-button" type="submit">Save Members</button>
          <Link className="secondary-button" href="/dashboard/team-management">Back to Teams</Link>
        </div>
      </form>
    </div>
  );
}
