import { notFound } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const sections: Record<string, { title: string; description: string; roles: string[] }> = {
  organizations: {
    title: "Organizations",
    description: "Create and manage the organizations in your SmartERP workspace.",
    roles: ["superadmin"],
  },
  companies: {
    title: "Companies",
    description: "Manage the companies that belong to your organizations.",
    roles: ["superadmin"],
  },
  modules: {
    title: "Modules",
    description: "Review the business modules available to your workspace.",
    roles: ["superadmin"],
  },
  pages: {
    title: "Pages",
    description: "Manage the shared page registry used by role-based navigation.",
    roles: ["superadmin"],
  },
  roles: {
    title: "Roles",
    description: "Set up roles and control which pages are available to each role.",
    roles: ["superadmin", "company_admin"],
  },
  settings: {
    title: "Settings",
    description: "Workspace settings will be available here.",
    roles: ["superadmin", "company_admin", "member", "unassigned"],
  },
  "hr-payroll": {
    title: "HR & Payroll",
    description: "People, teams, and payroll.",
    roles: ["superadmin", "company_admin", "member"],
  },
  "sales-crm": {
    title: "Sales & CRM",
    description: "Customers and sales pipeline.",
    roles: ["superadmin", "company_admin", "member"],
  },
  accounts: {
    title: "Accounts",
    description: "Your financial operations.",
    roles: ["superadmin", "company_admin", "member"],
  },
  inventory: {
    title: "Inventory",
    description: "Stock and warehouse control.",
    roles: ["superadmin", "company_admin", "member"],
  },
  manufacturing: {
    title: "Manufacturing",
    description: "Production planning.",
    roles: ["superadmin", "company_admin", "member"],
  },
  logistics: {
    title: "Logistics",
    description: "Movement and delivery.",
    roles: ["superadmin", "company_admin", "member"],
  },
};

export default async function DashboardSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const definition = sections[section];
  if (!definition) {
    notFound();
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError) {
    throw new Error("Unable to verify your SmartERP session.");
  }
  if (!user) {
    notFound();
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profileError) {
    throw new Error("Unable to verify your page permissions.");
  }
  if (!definition.roles.includes(profile?.role ?? "unassigned")) {
    notFound();
  }

  return (
    <div className="dashboard-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">WORKSPACE SETUP</p>
          <h1>{definition.title}</h1>
          <p className="muted">{definition.description}</p>
        </div>
      </div>
      <section className="empty-state">
        <span className="empty-state-icon" aria-hidden="true">✦</span>
        <h2>{definition.title} is ready for its next step</h2>
        <p>
          This starter includes the navigation and access foundation. The
          management flow will be added in a follow-up step.
        </p>
      </section>
    </div>
  );
}
