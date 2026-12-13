import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type SidebarMenu = {
  label: string;
  icon: string;
  pages: { label: string; href: string }[];
};

async function getRoleNavigation(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  businessRoleId: string | null,
): Promise<SidebarMenu[]> {
  if (!businessRoleId) return [];
  const { data: assignments, error: assignmentError } = await supabase
    .from("role_pages")
    .select("page_id")
    .eq("role_id", businessRoleId);
  if (assignmentError) throw new Error("Unable to load your role page assignments.");
  const pageIds = (assignments ?? []).map((assignment) => assignment.page_id);
  if (!pageIds.length) return [];

  const { data: pages, error: pagesError } = await supabase
    .from("pages")
    .select("id, name, route, module_id")
    .eq("is_active", true)
    .in("id", pageIds)
    .order("sort_order");
  if (pagesError) throw new Error("Unable to load your available pages.");

  const moduleIds = [...new Set((pages ?? []).flatMap((page) => page.module_id ? [page.module_id] : []))];
  const { data: modules, error: modulesError } = moduleIds.length
    ? await supabase.from("modules").select("id, name, module_key, sort_order").in("id", moduleIds).order("sort_order")
    : { data: [], error: null };
  if (modulesError) throw new Error("Unable to load your page modules.");
  const moduleNames = new Map((modules ?? []).map((module) => [module.id, module.name]));
  const moduleKeys = new Map((modules ?? []).map((module) => [module.id, module.module_key]));
  const menuMap = new Map<string, { icon: string; pages: { label: string; href: string }[] }>();
  for (const page of pages ?? []) {
    if (page.route === "/dashboard") continue;
    if (page.module_id && moduleKeys.get(page.module_id) === "mobile-app") continue;
    const menuName = page.module_id ? moduleNames.get(page.module_id) ?? "Workspace" : "Workspace";
    const menu = menuMap.get(menuName) ?? { icon: "◇", pages: [] };
    menu.pages.push({ label: page.name, href: page.route });
    menuMap.set(menuName, menu);
  }
  return [...menuMap.entries()].map(([label, menu]) => ({ label, ...menu }));
}

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  ) {
    redirect("/login");
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    throw new Error("Unable to verify your SmartERP session.");
  }
  if (!user) {
    redirect("/login");
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, organization_id, company_id, business_role_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("SmartERP profile query failed", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });

    if (error.code === "42P01" || error.code === "PGRST205") {
      throw new Error(
        "The SmartERP profiles table is missing from Supabase. Apply the migrations in supabase/migrations, then refresh the page.",
      );
    }

    if (error.code === "42501") {
      throw new Error(
        "Supabase denied access to your SmartERP profile. Check the profiles table permissions and Row Level Security policies.",
      );
    }

    throw new Error(
      `Unable to load your SmartERP profile (Supabase error ${error.code || "unknown"}). Check the server log for details.`,
    );
  }

  let institutionName = "SmartERP";
  if (profile?.company_id) {
    const { data: company, error: companyError } = await supabase
      .from("companies")
      .select("name")
      .eq("id", profile.company_id)
      .maybeSingle();
    if (companyError) {
      throw new Error("Unable to load your company details.");
    }
    institutionName = company?.name ?? institutionName;
  } else if (profile?.organization_id) {
    const { data: organization, error: organizationError } = await supabase
      .from("organizations")
      .select("name")
      .eq("id", profile.organization_id)
      .maybeSingle();
    if (organizationError) {
      throw new Error("Unable to load your organization details.");
    }
    institutionName = organization?.name ?? institutionName;
  }

  const role = profile?.role ?? "unassigned";
  const navigation: SidebarMenu[] = role === "superadmin"
    ? [
        { label: "Organization", icon: "◇", pages: [{ label: "Organization", href: "/dashboard/organizations" }] },
        { label: "Company", icon: "▦", pages: [{ label: "Company", href: "/dashboard/companies" }] },
        { label: "Modules", icon: "⌘", pages: [{ label: "Modules", href: "/dashboard/modules" }] },
      ]
    : await getRoleNavigation(supabase, profile?.business_role_id ?? null);

  return (
    <DashboardShell
      email={user.email ?? ""}
      institutionName={institutionName}
      role={role}
      navigation={navigation}
    >
      {children}
    </DashboardShell>
  );
}
