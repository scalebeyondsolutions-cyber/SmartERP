import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AppProfile = {
  user_id: string;
  role: "superadmin" | "company_admin" | "member" | "unassigned";
  organization_id: string | null;
  company_id: string | null;
  business_role_id: string | null;
  username: string | null;
};

export async function getCurrentProfile() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    throw new Error("Unable to verify your SmartERP session.");
  }
  if (!user) {
    return null;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("user_id, role, organization_id, company_id, business_role_id, username")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) {
    throw new Error("Unable to load your SmartERP profile.");
  }

  return {
    user,
    profile: data as AppProfile | null,
  };
}

export async function requireAppProfile(roles?: AppProfile["role"][]) {
  const current = await getCurrentProfile();
  if (!current) {
    redirect("/login");
  }
  if (!current.profile) {
    throw new Error("Your SmartERP profile is not available.");
  }
  if (roles && !roles.includes(current.profile.role)) {
    notFound();
  }
  return { user: current.user, profile: current.profile };
}

export async function requireCompanyPageAccess(
  route: string,
  roles: Extract<AppProfile["role"], "company_admin" | "member">[] = [
    "company_admin",
    "member",
  ],
) {
  const current = await requireAppProfile(roles);
  const { profile } = current;
  if (!profile.company_id || !profile.business_role_id) {
    notFound();
  }

  const supabase = await createSupabaseServerClient();
  const { data: page, error: pageError } = await supabase
    .from("pages")
    .select("id, module_id")
    .eq("route", route)
    .eq("is_active", true)
    .maybeSingle();
  if (pageError) {
    throw new Error("Unable to verify your page access.");
  }
  if (!page) {
    notFound();
  }

  const [{ data: assignment, error: assignmentError }, { data: enabledModule, error: moduleError }] =
    await Promise.all([
      supabase
        .from("role_pages")
        .select("page_id")
        .eq("role_id", profile.business_role_id)
        .eq("page_id", page.id)
        .maybeSingle(),
      page.module_id
        ? supabase
            .from("company_modules")
            .select("module_id")
            .eq("company_id", profile.company_id)
            .eq("module_id", page.module_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

  if (assignmentError || moduleError) {
    throw new Error("Unable to verify your page access.");
  }
  if (!assignment || !enabledModule) {
    notFound();
  }

  return current;
}

export function throwIfSupabaseError(
  error: { message: string; code?: string } | null,
  operation: string,
) {
  if (error) {
    console.error(`SmartERP ${operation} failed`, {
      code: error.code,
      message: error.message,
    });
    throw new Error(`${operation} failed: ${error.message}`);
  }
}
