import Link from "next/link";
import { notFound } from "next/navigation";
import { saveTeamProjects } from "@/app/dashboard/team-actions";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function TeamProjectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/team-management", ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await createSupabaseServerClient();
  const [
    { data: team, error: teamError },
    { data: projects, error: projectsError },
    { data: assignments, error: assignmentsError },
  ] = await Promise.all([
    supabase.from("teams").select("id, name").eq("id", id).eq("company_id", profile.company_id).maybeSingle(),
    supabase.from("projects").select("id, name, code, status")
      .eq("company_id", profile.company_id)
      .order("name"),
    supabase.from("team_projects").select("project_id").eq("team_id", id),
  ]);
  throwIfSupabaseError(teamError, "Team lookup");
  throwIfSupabaseError(projectsError, "Team project list");
  throwIfSupabaseError(assignmentsError, "Team project assignments");
  if (!team) notFound();
  const selectedIds = new Set((assignments ?? []).map((assignment) => assignment.project_id));

  return (
    <div className="dashboard-content">
      <PageHeader title={`Manage Projects · ${team.name}`} description="Select the projects assigned to this team." />
      <FormFeedback error={query.error} saved={query.saved} />
      <form className="admin-form" action={saveTeamProjects}>
        <input type="hidden" name="team_id" value={team.id} />
        <fieldset className="admin-fieldset">
          <legend>Projects</legend>
          <div className="admin-check-grid">
            {(projects ?? []).map((project) => (
              <label className="admin-check" key={project.id}>
                <input type="checkbox" name="project_ids" value={project.id} defaultChecked={selectedIds.has(project.id)} />
                <span>{project.name} · {project.code}{project.status !== "Active" && <small> · {project.status}</small>}</span>
              </label>
            ))}
            {!projects?.length && <p className="admin-empty-cell">No projects found.</p>}
          </div>
        </fieldset>
        <div className="admin-form-actions">
          <button className="primary-button" type="submit">Save Projects</button>
          <Link className="secondary-button" href="/dashboard/team-management">Back to Teams</Link>
        </div>
      </form>
    </div>
  );
}
