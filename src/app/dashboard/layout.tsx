import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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
    .select("role, organization_id, company_id")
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

  return (
    <DashboardShell
      email={user.email ?? ""}
      institutionName={institutionName}
      role={profile?.role ?? "unassigned"}
    >
      {children}
    </DashboardShell>
  );
}
