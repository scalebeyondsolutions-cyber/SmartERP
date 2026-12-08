import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDate, parseDate } from "@/lib/dates";

export default async function DashboardPage() {
  const user = await requireUser();
  const today = parseDate(new Date().toISOString().slice(0, 10));
  if (!today) throw new Error("Could not determine today's date.");
  const isManager = ["ADMIN", "MANAGER"].includes(user.role);

  const [employeeCount, presentCount, absentCount, pendingLeaves, myAttendance, myLeaves] =
    isManager
      ? await Promise.all([
          prisma.employee.count({ where: { employmentStatus: "JOINED" } }),
          prisma.attendance.count({ where: { date: today, status: "PRESENT" } }),
          prisma.attendance.count({ where: { date: today, status: "ABSENT" } }),
          prisma.leaveRequest.count({ where: { status: "PENDING" } }),
          Promise.resolve(null),
          Promise.resolve(null),
        ])
      : await Promise.all([
          Promise.resolve(0),
          Promise.resolve(0),
          Promise.resolve(0),
          Promise.resolve(0),
          user.employeeId
            ? prisma.attendance.findUnique({
                where: { employeeId_date: { employeeId: user.employeeId, date: today } },
              })
            : Promise.resolve(null),
          user.employeeId
            ? prisma.leaveRequest.count({
                where: { employeeId: user.employeeId, status: "PENDING" },
              })
            : Promise.resolve(0),
        ]);

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR WORKSPACE</p>
          <h1>Good {getGreeting()}, {user.email.split("@")[0]}</h1>
          <p className="muted">Here&apos;s what&apos;s happening with your team today.</p>
        </div>
        <span className="date-chip">◷ &nbsp;{formatDate(today)}</span>
      </div>

      <section className="metric-grid" aria-label="Workspace summary">
        {isManager ? (
          <>
            <Metric label="Active employees" value={employeeCount} icon="♧" tone="blue" detail="People in your workspace" />
            <Metric label="Present today" value={presentCount} icon="✓" tone="green" detail="Attendance marked present" />
            <Metric label="Absent today" value={absentCount} icon="−" tone="amber" detail="Attendance marked absent" />
            <Metric label="Leave requests" value={pendingLeaves} icon="▤" tone="purple" detail="Awaiting your review" />
          </>
        ) : (
          <>
            <Metric label="Today&apos;s attendance" value={myAttendance?.status === "PRESENT" ? "Present" : myAttendance?.status === "ABSENT" ? "Absent" : "—"} icon="◷" tone="blue" detail="Your attendance status" />
            <Metric label="Leave requests" value={myLeaves ?? 0} icon="▤" tone="purple" detail="Awaiting manager review" />
          </>
        )}
      </section>

      <section className="section-heading">
        <div>
          <p className="eyebrow">QUICK ACCESS</p>
          <h2>People &amp; operations</h2>
        </div>
      </section>
      <section className="quick-grid">
        {isManager && (
          <QuickCard href="/employees" icon="♧" title="Employee directory" text="Manage team profiles, roles, and employment details." action="Open directory" />
        )}
        <QuickCard href="/attendance" icon="◷" title="Daily attendance" text={isManager ? "Review and update attendance for your team." : "Check your attendance for a selected day."} action="View attendance" />
        <QuickCard href="/leaves" icon="▤" title="Leave management" text={isManager ? "Review team leave requests and share a decision." : "Request time off and track your applications."} action="Open leaves" />
      </section>
      <div className="launch-note">
        <span className="launch-spark">✦</span>
        <span><strong>MyOffice is getting started.</strong> More SmartERP modules can be added as the next milestone.</span>
      </div>
    </>
  );
}

function getGreeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
}

function Metric({
  label,
  value,
  icon,
  tone,
  detail,
}: {
  label: string;
  value: string | number;
  icon: string;
  tone: string;
  detail: string;
}) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`}>{icon}</div>
      <p>{label}</p>
      <strong>{value}</strong>
      <span>{detail}</span>
    </article>
  );
}

function QuickCard({
  href,
  icon,
  title,
  text,
  action,
}: {
  href: string;
  icon: string;
  title: string;
  text: string;
  action: string;
}) {
  return (
    <Link className="quick-card" href={href}>
      <span className="quick-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
      <span className="quick-action">{action} <span aria-hidden="true">→</span></span>
    </Link>
  );
}
