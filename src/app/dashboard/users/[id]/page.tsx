import { notFound } from "next/navigation";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { UserForm } from "@/app/dashboard/users/user-form";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function EditUserPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { profile } = await requireAppProfile(["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const { id } = await params;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return (
      <div className="dashboard-content">
        <PageHeader title="Edit User" description="Update the user's company role or login credentials." />
        <FormFeedback error="Set SUPABASE_SERVICE_ROLE_KEY on the server to manage company user accounts." />
      </div>
    );
  }
  const db = createSupabaseAdminClient();
  const [{ data: user, error }, { data: roles, error: rolesError }, feedback] = await Promise.all([
    db.from("profiles").select("user_id, username, business_role_id").eq("user_id", id).eq("company_id", profile.company_id).maybeSingle(),
    db.from("roles").select("id, name").eq("company_id", profile.company_id).order("name"),
    searchParams,
  ]);
  throwIfSupabaseError(error, "User lookup");
  throwIfSupabaseError(rolesError, "Role list");
  if (!user) notFound();

  return (
    <div className="dashboard-content">
      <PageHeader title="Edit User" description="Update the user's company role or login credentials." />
      <FormFeedback error={feedback.error} />
      <UserForm
        roles={roles ?? []}
        user={{ id: user.user_id, username: user.username, business_role_id: user.business_role_id }}
      />
    </div>
  );
}
