import Link from "next/link";
import { notFound } from "next/navigation";
import { saveTeam } from "@/app/dashboard/team-actions";
import { FormFeedback, PageHeader, TextField } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function TeamFormPage({
  params,
  searchParams,
}: {
  params?: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/team-management", ["company_admin"]);
  const [routeParams, query] = await Promise.all([
    params ?? Promise.resolve(null),
    searchParams,
  ]);
  let team: { id: string; name: string } | null = null;
  if (routeParams?.id) {
    if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("teams").select("id, name")
      .eq("id", routeParams.id)
      .eq("company_id", profile.company_id)
      .maybeSingle();
    throwIfSupabaseError(error, "Team lookup");
    if (!data) notFound();
    team = data;
  }

  return (
    <div className="dashboard-content">
      <PageHeader
        title={team ? "Edit Team" : "Add Team"}
        description={team ? "Update the team name." : "Create a team for your company."}
      />
      <FormFeedback error={query.error} />
      <form className="admin-form" action={saveTeam}>
        {team && <input type="hidden" name="id" value={team.id} />}
        <TextField label="Team Name" name="name" defaultValue={team?.name} required />
        <div className="admin-form-actions">
          <button className="primary-button" type="submit">{team ? "Save Changes" : "Create Team"}</button>
          <Link className="secondary-button" href="/dashboard/team-management">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
