"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ROUTE = "/dashboard/team-management";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function selectedIds(formData: FormData, key: string) {
  const values = formData.getAll(key).map(String);
  if (values.some((id) => !UUID.test(id))) {
    throw new Error("One or more selected records are invalid.");
  }
  return [...new Set(values)];
}

function feedbackPath(key: "saved" | "error", message: string) {
  return `${ROUTE}?${key}=${encodeURIComponent(message)}`;
}

export async function saveTeam(formData: FormData) {
  const { profile } = await requireCompanyPageAccess(ROUTE, ["company_admin"]);
  if (!profile.company_id || !profile.organization_id) {
    throw new Error("Your company administrator profile is incomplete.");
  }

  const id = value(formData, "id");
  const name = value(formData, "name");
  if (!name || name.length > 120) {
    redirect(feedbackPath("error", "Enter a team name no longer than 120 characters."));
  }

  const supabase = await createSupabaseServerClient();
  const teamValues = {
    organization_id: profile.organization_id,
    company_id: profile.company_id,
    name,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = id
    ? await supabase.from("teams")
        .update(teamValues)
        .eq("id", id)
        .eq("organization_id", profile.organization_id)
        .eq("company_id", profile.company_id)
        .select("id")
        .maybeSingle()
    : await supabase.from("teams").insert(teamValues).select("id").maybeSingle();

  if (error?.code === "23505") {
    redirect(feedbackPath("error", "A team with that name already exists."));
  }
  throwIfSupabaseError(error, id ? "Team update" : "Team creation");
  if (!data) redirect(feedbackPath("error", "The requested team was not found or saved."));

  revalidatePath(ROUTE);
  redirect(feedbackPath("saved", id ? "Team updated." : "Team created."));
}

async function updateTeamAssignments(
  formData: FormData,
  fieldName: "employee_ids" | "project_ids",
  functionName: "set_team_members" | "set_team_projects",
) {
  const { profile } = await requireCompanyPageAccess(ROUTE, ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const teamId = value(formData, "team_id");
  if (!UUID.test(teamId)) redirect(feedbackPath("error", "Select a valid team."));

  let ids: string[];
  try {
    ids = selectedIds(formData, fieldName);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The selected records are invalid.";
    redirect(feedbackPath("error", message));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc(functionName, functionName === "set_team_members"
    ? { selected_team_id: teamId, selected_employee_ids: ids }
    : { selected_team_id: teamId, selected_project_ids: ids });
  if (error) {
    console.error(`SmartERP ${functionName} failed`, { code: error.code, message: error.message });
    redirect(feedbackPath("error", error.message));
  }
  revalidatePath(ROUTE);
  revalidatePath(`${ROUTE}/${teamId}/members`);
  revalidatePath(`${ROUTE}/${teamId}/projects`);
  redirect(`${ROUTE}?saved=${encodeURIComponent(
    functionName === "set_team_members" ? "Team members updated." : "Team projects updated.",
  )}`);
}

export async function saveTeamMembers(formData: FormData) {
  return updateTeamAssignments(formData, "employee_ids", "set_team_members");
}

export async function saveTeamProjects(formData: FormData) {
  return updateTeamAssignments(formData, "project_ids", "set_team_projects");
}
