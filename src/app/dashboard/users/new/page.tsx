import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { UserForm } from "@/app/dashboard/users/user-form";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function NewUserPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { profile } = await requireAppProfile(["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const supabase = await createSupabaseServerClient();
  const [{ data: roles, error }, params] = await Promise.all([
    supabase.from("roles").select("id, name").eq("company_id", profile.company_id).order("name"),
    searchParams,
  ]);
  throwIfSupabaseError(error, "Role list");

  return (
    <div className="dashboard-content">
      <PageHeader title="Add New User" description="Create a login for a user in this company." />
      <FormFeedback error={params.error} />
      <UserForm roles={roles ?? []} />
    </div>
  );
}
