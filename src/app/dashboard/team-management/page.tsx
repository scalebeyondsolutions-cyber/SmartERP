import Link from "next/link";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function TeamManagementPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/team-management");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const supabase = await createSupabaseServerClient();
  const [{ data: teams, error }, params] = await Promise.all([
    supabase.from("teams").select("id, name").eq("company_id", profile.company_id).order("name"),
    searchParams,
  ]);
  throwIfSupabaseError(error, "Team list");

  const teamIds = (teams ?? []).map((team) => team.id);
  const [membersResult, projectsResult] = await Promise.all([
    teamIds.length
      ? supabase.from("team_members").select("team_id").in("team_id", teamIds)
      : Promise.resolve({ data: [], error: null }),
    teamIds.length
      ? supabase.from("team_projects").select("team_id").in("team_id", teamIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  throwIfSupabaseError(membersResult.error, "Team member counts");
  throwIfSupabaseError(projectsResult.error, "Team project counts");
  const memberCounts = new Map<string, number>();
  const projectCounts = new Map<string, number>();
  for (const assignment of membersResult.data ?? []) {
    memberCounts.set(assignment.team_id, (memberCounts.get(assignment.team_id) ?? 0) + 1);
  }
  for (const assignment of projectsResult.data ?? []) {
    projectCounts.set(assignment.team_id, (projectCounts.get(assignment.team_id) ?? 0) + 1);
  }

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Team Management"
        description="Organize employees and projects into teams."
        action={profile.role === "company_admin" ? { href: "/dashboard/team-management/new", label: "Add Team" } : undefined}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Team Name</th><th>Manage Members</th><th>Manage Projects</th><th>Edit</th></tr></thead>
            <tbody>
              {(teams ?? []).map((team) => (
                <tr key={team.id}>
                  <td>{team.name}</td>
                  <td>
                    <Link className="table-action" href={`/dashboard/team-management/${team.id}/members`}>
                      Manage Members <small>({memberCounts.get(team.id) ?? 0})</small>
                    </Link>
                  </td>
                  <td>
                    <Link className="table-action" href={`/dashboard/team-management/${team.id}/projects`}>
                      Manage Projects <small>({projectCounts.get(team.id) ?? 0})</small>
                    </Link>
                  </td>
                  <td>
                    {profile.role === "company_admin"
                      ? <Link className="table-action" href={`/dashboard/team-management/${team.id}`}>Edit</Link>
                      : "—"}
                  </td>
                </tr>
              ))}
              {!teams?.length && <tr><td className="admin-empty-cell" colSpan={4}>No teams found.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
