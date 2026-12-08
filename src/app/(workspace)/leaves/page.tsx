import Link from "next/link";
import { reviewLeave, submitLeave } from "@/app/actions";
import { FlashMessage } from "@/app/components/FlashMessage";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/dates";

const pageSize = 25;

export default async function LeavesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; error?: string; success?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const isManager = ["ADMIN", "MANAGER"].includes(user.role);
  const total = await prisma.leaveRequest.count({
    where: isManager ? {} : { employeeId: user.employeeId ?? "__no_employee__" },
  });
  const requestedPage = Math.max(1, Number(params.page) || 1);
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / pageSize)));
  const requests = await prisma.leaveRequest.findMany({
    where: isManager ? {} : { employeeId: user.employeeId ?? "__no_employee__" },
    include: { employee: { select: { name: true, employeeNumber: true, department: true } } },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
  });

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PEOPLE OPERATIONS</p>
          <h1>Leave management</h1>
          <p className="muted">{isManager ? "Review team requests and keep everyone in the loop." : "Request time off and follow your application."}</p>
        </div>
      </div>
      <FlashMessage error={params.error} success={params.success} />
      {!isManager && (
        <section className="panel leave-form-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">TIME OFF</p><h2>Apply for leave</h2></div>
          </div>
          <form action={submitLeave}>
            <div className="form-grid leave-form-grid">
              <label>Start date <span className="required">*</span><input name="start_date" required type="date" /></label>
              <label>End date <span className="required">*</span><input name="end_date" required type="date" /></label>
              <label className="full-span">Reason <span className="required">*</span><textarea maxLength={2000} name="reason" required rows={3} /></label>
            </div>
            <div className="form-actions"><button className="button primary-button" type="submit">Submit request</button></div>
          </form>
        </section>
      )}
      <section className="panel">
        <div className="panel-heading">
          <div><p className="eyebrow">{isManager ? "TEAM INBOX" : "MY REQUESTS"}</p><h2>{isManager ? "Leave requests" : "Request history"} <span className="count-badge">{total}</span></h2></div>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr>{isManager && <th>EMPLOYEE</th>}<th>DATES</th><th>REASON</th><th>STATUS</th><th>MANAGER NOTE</th>{isManager && <th>REVIEW</th>}</tr></thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request.id}>
                  {isManager && <td><div className="person-cell"><span className="avatar person-avatar">{request.employee.name.slice(0, 1).toUpperCase()}</span><span><strong>{request.employee.name}</strong><small>{request.employee.employeeNumber} · {request.employee.department || "No department"}</small></span></div></td>}
                  <td className="date-range">{formatDate(request.startDate)}<span>to {formatDate(request.endDate)}</span></td>
                  <td className="reason-cell">{request.reason}</td>
                  <td><span className={`status-pill ${request.status === "APPROVED" ? "status-active" : request.status === "REJECTED" ? "status-rejected" : "status-pending"}`}>{request.status.toLowerCase()}</span></td>
                  <td>{request.managerNote || "—"}</td>
                  {isManager && (
                    <td>
                      {request.status === "PENDING" ? (
                        <form action={reviewLeave} className="review-form">
                          <input name="id" type="hidden" value={request.id} />
                          <input aria-label="Manager note" maxLength={2000} name="manager_note" placeholder="Optional note" />
                          <button className="button primary-button compact-button" name="status" type="submit" value="APPROVED">Approve</button>
                          <button className="button danger-button compact-button" name="status" type="submit" value="REJECTED">Reject</button>
                        </form>
                      ) : <span className="field-hint">{request.reviewedAt ? formatDate(request.reviewedAt) : "Reviewed"}</span>}
                    </td>
                  )}
                </tr>
              ))}
              {requests.length === 0 && <tr><td className="empty-cell" colSpan={isManager ? 6 : 4}>{isManager ? "There are no leave requests yet." : "You have not submitted any leave requests."}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span>Showing {total === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>
          <div>
            {page > 1 && <Link className="button secondary-button compact-button" href={`/leaves?page=${page - 1}`}>Previous</Link>}
            {page * pageSize < total && <Link className="button secondary-button compact-button" href={`/leaves?page=${page + 1}`}>Next</Link>}
          </div>
        </div>
      </section>
    </>
  );
}
