import Link from "next/link";
import { saveEmployee } from "@/app/actions";
import { FlashMessage } from "@/app/components/FlashMessage";
import { requireManager } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/dates";

const pageSize = 25;

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    page?: string;
    edit?: string;
    error?: string;
    success?: string;
  }>;
}) {
  const actor = await requireManager();
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const requestedPage = Math.max(1, Number(params.page) || 1);
  const roleFilter = actor.role === "ADMIN" ? {} : { applicationRole: { name: "EMPLOYEE" } };
  const where = query
    ? {
        ...roleFilter,
        OR: [
          { name: { contains: query, mode: "insensitive" as const } },
          { employeeNumber: { contains: query, mode: "insensitive" as const } },
          { department: { contains: query, mode: "insensitive" as const } },
          { email: { contains: query, mode: "insensitive" as const } },
        ],
      }
    : roleFilter;
  const [total, roles, editing] = await Promise.all([
    prisma.employee.count({ where }),
    prisma.role.findMany({
      where: actor.role === "ADMIN" ? {} : { name: "EMPLOYEE" },
      orderBy: { name: "asc" },
    }),
    params.edit
      ? prisma.employee.findFirst({
          where: {
            id: params.edit,
            ...(actor.role === "ADMIN" ? {} : { applicationRole: { name: "EMPLOYEE" } }),
          },
        })
      : Promise.resolve(null),
  ]);
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / pageSize)));
  const employees = await prisma.employee.findMany({
    where,
    include: { applicationRole: true },
    orderBy: [{ employmentStatus: "asc" }, { name: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PEOPLE</p>
          <h1>Employee directory</h1>
          <p className="muted">One clear view of the people behind your work.</p>
        </div>
        <a className="button primary-button" href="#employee-form">＋ Add employee</a>
      </div>
      <FlashMessage error={params.error} success={params.success} />
      {params.edit && !editing && <p className="notice error-notice">That employee could not be found.</p>}

      <section className="panel employee-form-panel" id="employee-form">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">{editing ? "UPDATE PROFILE" : "NEW PROFILE"}</p>
            <h2>{editing ? `Edit ${editing.name}` : "Add an employee"}</h2>
          </div>
          {editing && <Link className="text-link" href="/employees">Cancel edit</Link>}
        </div>
        <form action={saveEmployee}>
          {editing && <input name="employeeId" type="hidden" value={editing.id} />}
          <div className="form-grid">
            <label>
              Full name <span className="required">*</span>
              <input defaultValue={editing?.name} name="name" required />
            </label>
            <label>
              Employee ID <span className="required">*</span>
              <input defaultValue={editing?.employeeNumber} name="emp_id" required />
            </label>
            <label>
              Work email <span className="required">*</span>
              <input defaultValue={editing?.email} name="email" required type="email" />
            </label>
            <label>
              Mobile
              <input defaultValue={editing?.mobile ?? ""} name="mobile" type="tel" />
            </label>
            <label>
              Application role <span className="required">*</span>
              <select defaultValue={editing?.applicationRoleId ?? ""} name="applicationRoleId" required>
                <option disabled value="">Choose a role</option>
                {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
              </select>
            </label>
            <label>
              Designation
              <input defaultValue={editing?.designation ?? ""} name="designation" />
            </label>
            <label>
              Department
              <input defaultValue={editing?.department ?? ""} name="department" />
            </label>
            <label>
              Date of birth
              <input defaultValue={inputDate(editing?.dateOfBirth)} name="dob" type="date" />
            </label>
            <label>
              Joining date <span className="required">*</span>
              <input defaultValue={inputDate(editing?.joiningDate)} name="joining_date" required type="date" />
            </label>
            <label>
              Employment type
              <select defaultValue={editing?.employmentType ?? "FULL_TIME"} name="employment_type">
                <option value="FULL_TIME">Full Time</option>
                <option value="PROBATION">Probation</option>
                <option value="PART_TIME">Part-time</option>
                <option value="INTERN">Intern</option>
              </select>
            </label>
            <label>
              Employment status
              <select defaultValue={editing?.employmentStatus ?? "JOINED"} name="employment_status">
                <option value="JOINED">Joined</option>
                <option value="RELIEVED">Relieved</option>
              </select>
            </label>
            <label className="full-span">
              Address
              <textarea defaultValue={editing?.address ?? ""} name="address" rows={2} />
            </label>
            <label>
              {editing ? "New password (optional)" : "Temporary password"}
              {!editing && <span className="required"> *</span>}
              <input
                autoComplete="new-password"
                minLength={8}
                name="password"
                required={!editing}
                type="password"
              />
              {editing && <span className="field-hint">Leave blank to keep the current Supabase password.</span>}
            </label>
          </div>
          <div className="form-actions">
            <button className="button primary-button" type="submit">{editing ? "Save changes" : "Add employee"}</button>
            {editing && <Link className="button secondary-button" href="/employees">Cancel</Link>}
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-heading directory-heading">
          <div>
            <p className="eyebrow">YOUR TEAM</p>
            <h2>All employees <span className="count-badge">{total}</span></h2>
          </div>
          <form action="/employees" className="search-form">
            <span aria-hidden="true">⌕</span>
            <input aria-label="Search employees" defaultValue={query} name="q" placeholder="Search people..." />
            <button className="button secondary-button compact-button" type="submit">Search</button>
          </form>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr><th>EMPLOYEE</th><th>EMP ID</th><th>ROLE</th><th>DESIGNATION</th><th>DEPARTMENT</th><th>JOINING DATE</th><th>STATUS</th><th></th></tr>
            </thead>
            <tbody>
              {employees.map((employee) => (
                <tr key={employee.id}>
                  <td>
                    <div className="person-cell">
                      <span className="avatar person-avatar">{employee.name.slice(0, 1).toUpperCase()}</span>
                      <span><strong>{employee.name}</strong><small>{employee.email}</small></span>
                    </div>
                  </td>
                  <td>{employee.employeeNumber}</td>
                  <td><span className="role-chip">{employee.applicationRole.name.toLowerCase()}</span></td>
                  <td>{employee.designation || "—"}</td>
                  <td>{employee.department || "—"}</td>
                  <td>{formatDate(employee.joiningDate)}</td>
                  <td><span className={`status-pill ${employee.employmentStatus === "JOINED" ? "status-active" : "status-neutral"}`}>{employee.employmentStatus === "JOINED" ? "Joined" : "Relieved"}</span></td>
                  <td><Link className="text-link" href={`/employees?edit=${employee.id}#employee-form`}>Edit</Link></td>
                </tr>
              ))}
              {employees.length === 0 && <tr><td className="empty-cell" colSpan={8}>No employees found. Add your first employee above.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span>Showing {total === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>
          <div>
            {page > 1 && <Link className="button secondary-button compact-button" href={`/employees?q=${encodeURIComponent(query)}&page=${page - 1}`}>Previous</Link>}
            {page * pageSize < total && <Link className="button secondary-button compact-button" href={`/employees?q=${encodeURIComponent(query)}&page=${page + 1}`}>Next</Link>}
          </div>
        </div>
      </section>
    </>
  );
}

function inputDate(date?: Date | null) {
  return date ? date.toISOString().slice(0, 10) : "";
}
