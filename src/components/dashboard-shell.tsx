"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "@/app/login/actions";

type Role = "superadmin" | "company_admin" | "member" | "unassigned";

const navigation: Record<Role, { label: string; icon: string; pages: { label: string; href: string }[] }[]> = {
  superadmin: [
    {
      label: "Setup",
      icon: "◇",
      pages: [
        { label: "Organizations", href: "/dashboard/organizations" },
        { label: "Companies", href: "/dashboard/companies" },
      ],
    },
    {
      label: "Access control",
      icon: "⌘",
      pages: [
        { label: "Roles", href: "/dashboard/roles" },
        { label: "Modules", href: "/dashboard/modules" },
        { label: "Pages", href: "/dashboard/pages" },
      ],
    },
  ],
  company_admin: [
    {
      label: "Access control",
      icon: "⌘",
      pages: [{ label: "Roles", href: "/dashboard/roles" }],
    },
  ],
  member: [],
  unassigned: [],
};

export function DashboardShell({
  children,
  email,
  institutionName,
  role,
}: {
  children: React.ReactNode;
  email: string;
  institutionName: string;
  role: string;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [openMenus, setOpenMenus] = useState<string[]>(["Setup", "Access control"]);
  const normalizedRole: Role =
    role === "superadmin" || role === "company_admin" || role === "member"
      ? role
      : "unassigned";
  const menus = navigation[normalizedRole];

  function toggleMenu(label: string) {
    setOpenMenus((current) =>
      current.includes(label)
        ? current.filter((item) => item !== label)
        : [...current, label],
    );
  }

  return (
    <div className={`app-shell${collapsed ? " sidebar-collapsed" : ""}`}>
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark" aria-hidden="true">S</span>
          {!collapsed && <span className="sidebar-brand-name">SmartERP</span>}
          <button
            className="collapse-button"
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? "›" : "‹"}
          </button>
        </div>
        <div className="sidebar-label">{!collapsed && "WORKSPACE"}</div>
        <Link
          className={`nav-home${pathname === "/dashboard" ? " active" : ""}`}
          href="/dashboard"
          title={collapsed ? "Overview" : undefined}
        >
          <span className="nav-icon">⌂</span>
          {!collapsed && <span>Overview</span>}
        </Link>
        {menus.map((menu) => (
          <div className="nav-group" key={menu.label}>
            <button
              className="nav-group-button"
              type="button"
              onClick={() => toggleMenu(menu.label)}
              aria-expanded={openMenus.includes(menu.label)}
              title={collapsed ? menu.label : undefined}
            >
              <span className="nav-icon">{menu.icon}</span>
              {!collapsed && (
                <>
                  <span>{menu.label}</span>
                  <span className="chevron">{openMenus.includes(menu.label) ? "⌄" : "›"}</span>
                </>
              )}
            </button>
            {!collapsed && openMenus.includes(menu.label) && (
              <div className="nav-submenu">
                {menu.pages.map((page) => (
                  <Link
                    className={pathname === page.href ? "active" : ""}
                    href={page.href}
                    key={page.href}
                  >
                    <span className="submenu-dot" />
                    {page.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
        {normalizedRole === "unassigned" && !collapsed && (
          <p className="sidebar-note">Your account is awaiting role assignment.</p>
        )}
        <div className="sidebar-bottom">
          <Link
            className={`nav-home${pathname === "/dashboard/settings" ? " active" : ""}`}
            href="/dashboard/settings"
            title={collapsed ? "Settings" : undefined}
          >
            <span className="nav-icon">⚙</span>
            {!collapsed && <span>Settings</span>}
          </Link>
          {!collapsed && <p>SmartERP workspace</p>}
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="institution">
            <span className="institution-logo" aria-hidden="true" />
            <span>{institutionName}</span>
          </div>
          <div className="topbar-actions">
            <span className="user-email">{email}</span>
            <button className="icon-button" type="button" aria-label="Notifications">
              ♧
              <i />
            </button>
            <Link
              className="icon-button"
              href="/dashboard/settings"
              aria-label="Settings"
            >
              ⚙
            </Link>
            <form action={signOut}>
              <button className="logout-button" type="submit">
                <span aria-hidden="true">↗</span>
                <span className="logout-label">Sign out</span>
              </button>
            </form>
          </div>
        </header>
        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}
