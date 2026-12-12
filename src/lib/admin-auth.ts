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
