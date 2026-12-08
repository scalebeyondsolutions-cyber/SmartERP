import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { signOut } from "@/app/actions";

export const dynamic = "force-dynamic";

const links = [
  { href: "/dashboard", label: "Overview", glyph: "◫" },
  { href: "/employees", label: "Employees", glyph: "♧", managerOnly: true },
  { href: "/attendance", label: "Attendance", glyph: "◷" },
  { href: "/leaves", label: "Leave management", glyph: "▤" },
];

export default async function WorkspaceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await requireUser();
  const isManager = ["ADMIN", "MANAGER"].includes(user.role);
  const initials = user.email.slice(0, 1).toUpperCase();

  return (
    <div className="workspace">
      <aside className="sidebar">
        <Link className="brand" href="/dashboard">
          <span className="brand-mark small-mark">M</span>
          <span>myoffice<span className="brand-dot">.</span></span>
        </Link>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {links
            .filter((link) => !link.managerOnly || isManager)
            .map((link) => (
              <Link className="nav-link" href={link.href} key={link.href}>
                <span className="nav-glyph" aria-hidden="true">{link.glyph}</span>
                {link.label}
              </Link>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <span className="help-icon">?</span>
            <div>
              <strong>Need a hand?</strong>
              <span>Talk to your workspace admin.</span>
            </div>
          </div>
          <div className="sidebar-user">
            <span className="avatar">{initials}</span>
            <span className="user-copy">
              <strong>{user.email}</strong>
              <span>{user.role.toLowerCase()}</span>
            </span>
            <form action={signOut}>
              <button className="icon-button" aria-label="Sign out" title="Sign out" type="submit">
                ↗
              </button>
            </form>
          </div>
        </div>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <div className="mobile-brand">
            <span className="brand-mark small-mark">M</span>
            myoffice<span className="brand-dot">.</span>
          </div>
          <div className="breadcrumb">Workspace <span>/</span> <strong>People &amp; operations</strong></div>
          <div className="topbar-right">
            <span className="today-label">{new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date())}</span>
            <span className="avatar top-avatar">{initials}</span>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {links
          .filter((link) => !link.managerOnly || isManager)
          .map((link) => (
            <Link href={link.href} key={link.href}>
              <span aria-hidden="true">{link.glyph}</span>
              {link.label === "Leave management" ? "Leaves" : link.label}
            </Link>
          ))}
      </nav>
    </div>
  );
}
