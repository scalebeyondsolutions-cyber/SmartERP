import { saveAttendance } from "@/app/actions";
import { FlashMessage } from "@/app/components/FlashMessage";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDate, parseDate, utcToday } from "@/lib/dates";

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; error?: string; success?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const today = utcToday();
  const dateValue = params.date && parseDate(params.date) ? params.date : today;
  const date = parseDate(dateValue);
  if (!date) throw new Error("Could not determine the selected attendance date.");
  const isManager = ["ADMIN", "MANAGER"].includes(user.role);

  const employees = await prisma.employee.findMany({
    where: isManager
      ? { employmentStatus: "JOINED" }
      : user.employeeId
        ? { id: user.employeeId }
        : { id: "__no_employee__" },
    include: {
      attendance: { where: { date }, take: 1 },
      applicationRole: { select: { name: true } },
    },
    orderBy: { name: "asc" },
  });

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PEOPLE OPERATIONS</p>
          <h1>Attendance</h1>
          <p className="muted">{isManager ? "Review and record the team's daily attendance." : "Your attendance record for the selected date."}</p>
        </div>
        <span className="date-chip">◷ &nbsp;{formatDate(date)}</span>
      </div>
      <FlashMessage error={params.error} success={params.success} />
      <section className="panel">
        <div className="panel-heading attendance-toolbar">
          <div>
            <p className="eyebrow">DAILY REGISTER</p>
            <h2>{isManager ? "Team attendance" : "My attendance"}</h2>
          </div>
          <form action="/attendance" className="filter-form">
            <label htmlFor="attendance-date">Date</label>
            <input id="attendance-date" max={today} name="date" type="date" value={dateValue} />
            <button className="button secondary-button compact-button" type="submit">View day</button>
          </form>
        </div>

        {isManager ? (
          <form action={saveAttendance}>
            <input name="attendance_date" type="hidden" value={dateValue} />
            <div className="table-scroll">
              <table className="attendance-table">
                <thead><tr><th>EMPLOYEE</th><th>DEPARTMENT</th><th>STATUS</th><th>IN TIME</th><th>OUT TIME</th></tr></thead>
                <tbody>
                  {employees.map((employee) => {
                    const record = employee.attendance[0];
                    return (
                      <tr key={employee.id}>
                        <td><div className="person-cell"><span className="avatar person-avatar">{employee.name.slice(0, 1).toUpperCase()}</span><span><strong>{employee.name}</strong><small>{employee.employeeNumber}</small></span></div></td>
                        <td>{employee.department || "—"}</td>
                        <td>
                          <select aria-label={`${employee.name} status`} defaultValue={record?.status ?? "PRESENT"} name={`attendance[${employee.id}][status]`}>
                            <option value="PRESENT">Present</option>
                            <option value="ABSENT">Absent</option>
                          </select>
                        </td>
                        <td><input aria-label={`${employee.name} in time`} defaultValue={record?.inTime ?? "09:30"} name={`attendance[${employee.id}][in_time]`} type="time" /></td>
                        <td><input aria-label={`${employee.name} out time`} defaultValue={record?.outTime ?? "19:30"} name={`attendance[${employee.id}][out_time]`} type="time" /></td>
                      </tr>
                    );
                  })}
                  {employees.length === 0 && <tr><td className="empty-cell" colSpan={5}>No active employees to mark.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="panel-footer">
              <span className="field-hint">New records default to Present, 09:30–19:30.</span>
              <button className="button primary-button" disabled={employees.length === 0} type="submit">Save attendance</button>
            </div>
          </form>
        ) : (
          <div className="personal-attendance">
            {employees[0]?.attendance[0] ? (
              <>
                <span className={`metric-icon ${employees[0].attendance[0].status === "PRESENT" ? "green" : "amber"}`}>
                  {employees[0].attendance[0].status === "PRESENT" ? "✓" : "−"}
                </span>
                <div>
                  <h3>{employees[0].attendance[0].status === "PRESENT" ? "Present" : "Absent"}</h3>
                  <p>{employees[0].attendance[0].status === "PRESENT" ? `${employees[0].attendance[0].inTime ?? "—"} to ${employees[0].attendance[0].outTime ?? "—"}` : "No attendance times recorded."}</p>
                </div>
              </>
            ) : <p className="muted">No attendance has been recorded for this date.</p>}
          </div>
        )}
      </section>
    </>
  );
}
