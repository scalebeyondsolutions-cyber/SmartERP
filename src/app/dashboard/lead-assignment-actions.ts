"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const MY_LEADS_ROUTE = "/dashboard/my-leads";
const UNASSIGNED_ROUTE = "/dashboard/unassigned-leads";
const TRANSFER_ROUTE = "/dashboard/lead-transfer";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function routeWithMessage(route: string, key: "error" | "saved", message: string) {
  return `${route}?${key}=${encodeURIComponent(message)}`;
}

export async function pickUnassignedLead(formData: FormData) {
  const { user, profile } = await requireCompanyPageAccess(UNASSIGNED_ROUTE);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const leadId = value(formData, "lead_id");
  if (!UUID.test(leadId)) redirect(routeWithMessage(UNASSIGNED_ROUTE, "error", "Select a valid lead."));

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("leads")
    .update({ assigned_to: user.id, updated_at: new Date().toISOString() })
    .eq("id", leadId)
    .eq("company_id", profile.company_id)
    .is("assigned_to", null)
    .select("id")
    .maybeSingle();
  throwIfSupabaseError(error, "Lead assignment");
  if (!data) {
    redirect(routeWithMessage(UNASSIGNED_ROUTE, "error", "This lead was already picked or is no longer available."));
  }

  revalidatePath(UNASSIGNED_ROUTE);
  revalidatePath(MY_LEADS_ROUTE);
  revalidatePath(TRANSFER_ROUTE);
  redirect(routeWithMessage(UNASSIGNED_ROUTE, "saved", "Lead assigned to you."));
}

export async function transferLead(formData: FormData) {
  const { user, profile } = await requireCompanyPageAccess(TRANSFER_ROUTE);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const leadId = value(formData, "lead_id");
  const selectedAssignee = value(formData, "assigned_to");
  if (!UUID.test(leadId) || (selectedAssignee && !UUID.test(selectedAssignee))) {
    redirect(routeWithMessage(TRANSFER_ROUTE, "error", "Choose a valid lead and assignee."));
  }

  const supabase = await createSupabaseServerClient();
  if (selectedAssignee) {
    const { data: employee, error: employeeError } = await supabase.from("employees")
      .select("user_id")
      .eq("user_id", selectedAssignee)
      .eq("company_id", profile.company_id)
      .eq("employment_status", "Joined")
      .maybeSingle();
    throwIfSupabaseError(employeeError, "Lead transfer assignee validation");
    if (!employee) {
      redirect(routeWithMessage(TRANSFER_ROUTE, "error", "Choose an active employee from your company."));
    }
  }

  const { data, error } = await supabase.from("leads")
    .update({
      assigned_to: selectedAssignee || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", leadId)
    .eq("company_id", profile.company_id)
    .eq("assigned_to", user.id)
    .select("id")
    .maybeSingle();
  throwIfSupabaseError(error, "Lead transfer");
  if (!data) {
    redirect(routeWithMessage(TRANSFER_ROUTE, "error", "This lead is no longer assigned to you."));
  }

  revalidatePath(TRANSFER_ROUTE);
  revalidatePath(MY_LEADS_ROUTE);
  revalidatePath(UNASSIGNED_ROUTE);
  redirect(routeWithMessage(TRANSFER_ROUTE, "saved", selectedAssignee ? "Lead transferred." : "Lead moved to Unassigned Leads."));
}
