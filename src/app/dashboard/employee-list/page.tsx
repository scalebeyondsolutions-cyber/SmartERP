import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const PAGE_SIZE = 25;

export default async function EmployeeListPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/employee-list");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const search = (params.q ?? "").trim().replace(/[^a-zA-Z0-9 @._-]/g, "");
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return (
      <div className="dashboard-content">
        <PageHeader title="Employee Directory" description="Browse employees and their company roles." />
        <FormFeedback error="Set SUPABASE_SERVICE_ROLE_KEY on the server to load employee account details." />
      </div>
    );
  }

  const db = createSupabaseAdminClient();
  let request = db
    .from("employees")
    .select("id, user_id, name, emp_id, email, designation, department, joining_date", { count: "exact" })
    .eq("company_id", profile.company_id)
    .order("name");
  if (search) {
    request = request.or(`name.ilike.%${search}%,emp_id.ilike.%${search}%,email.ilike.%${search}%`);
  }
  const { data: employees, count, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Employee list");

  const userIds = [...new Set((employees ?? []).map((employee) => employee.user_id))];
  const { data: profiles, error: profilesError } = userIds.length
    ? await db.from("profiles").select("user_id, business_role_id").in("user_id", userIds)
        .eq("company_id", profile.company_id)
    : { data: [], error: null };
  throwIfSupabaseError(profilesError, "Employee role lookup");
  const roleIds = [...new Set((profiles ?? []).flatMap((employee) => employee.business_role_id ? [employee.business_role_id] : []))];
  const { data: roles, error: rolesError } = roleIds.length
    ? await db.from("roles").select("id, name").eq("company_id", profile.company_id).in("id", roleIds)
    : { data: [], error: null };
  throwIfSupabaseError(rolesError, "Employee role lookup");

  const roleByUser = new Map((profiles ?? []).map((employee) => [employee.user_id, employee.business_role_id]));
  const roleNames = new Map((roles ?? []).map((role) => [role.id, role.name]));
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Employee Directory"
        description="Add, edit, search, and manage employee accounts and education records."
        action={profile.role === "company_admin" ? { href: "/dashboard/employee-list/new", label: "Add Employee" } : undefined}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/employee-list">
          <label htmlFor="employee-search">Search employees</label>
          <input id="employee-search" name="q" defaultValue={params.q ?? ""} placeholder="Name, employee ID, or email" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Employee</th><th>Emp ID</th><th>Role</th><th>Designation</th><th>Department</th><th>Joining Date</th><th>Edit</th></tr>
            </thead>
            <tbody>
              {(employees ?? []).map((employee) => {
                const roleId = roleByUser.get(employee.user_id);
                return (
                  <tr key={employee.id}>
                    <td>{employee.name}</td>
                    <td>{employee.emp_id}</td>
                    <td>{roleNames.get(roleId ?? "") ?? "Unassigned"}</td>
                    <td>{employee.designation || "—"}</td>
                    <td>{employee.department || "—"}</td>
                    <td>{employee.joining_date || "—"}</td>
                    <td>
                      {profile.role === "company_admin"
                        ? <Link className="table-action" href={`/dashboard/employee-list/${employee.id}`}>Edit</Link>
                        : "—"}
                    </td>
                  </tr>
                );
              })}
              {!employees?.length && <tr><td className="admin-empty-cell" colSpan={7}>No employees found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query={search} path="/dashboard/employee-list" />
      </section>
    </div>
  );
}
