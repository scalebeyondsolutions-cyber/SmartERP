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
  const { error } = await supabase.rpc("assign_lead", {
    selected_lead_id: leadId,
    selected_assignee_id: user.id,
    assignment_action: "pick",
    assignment_remarks: null,
  });
  if (error) {
    console.error("SmartERP unassigned lead pick failed", { code: error.code, message: error.message });
    redirect(routeWithMessage(UNASSIGNED_ROUTE, "error", error.message));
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
  const remarks = value(formData, "transfer_remarks");
  if (!UUID.test(leadId) || (selectedAssignee && !UUID.test(selectedAssignee))) {
    redirect(routeWithMessage(TRANSFER_ROUTE, "error", "Choose a valid lead and assignee."));
  }
  if (remarks.length > 1000) {
    redirect(routeWithMessage(TRANSFER_ROUTE, "error", "Transfer details must be 1,000 characters or fewer."));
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

  const { error } = await supabase.rpc("assign_lead", {
    selected_lead_id: leadId,
    selected_assignee_id: selectedAssignee || null,
    assignment_action: "transfer",
    assignment_remarks: remarks || null,
  });
  if (error) {
    console.error("SmartERP lead transfer failed", { code: error.code, message: error.message });
    redirect(routeWithMessage(TRANSFER_ROUTE, "error", error.message));
  }

  revalidatePath(TRANSFER_ROUTE);
  revalidatePath(MY_LEADS_ROUTE);
  revalidatePath(UNASSIGNED_ROUTE);
  redirect(routeWithMessage(TRANSFER_ROUTE, "saved", selectedAssignee ? "Lead transferred." : "Lead moved to Unassigned Leads."));
}
