"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCompanyPageAccess } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ASSIGNMENT_ROUTE = "/dashboard/lead-assignment";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function feedbackPath(employeeUserId: string, key: "saved" | "error", message: string) {
  return `${ASSIGNMENT_ROUTE}/${encodeURIComponent(employeeUserId)}?${key}=${encodeURIComponent(message)}`;
}

export async function assignSelectedLeads(formData: FormData) {
  const { profile } = await requireCompanyPageAccess(ASSIGNMENT_ROUTE);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");

  const employeeUserId = String(formData.get("employee_user_id") ?? "").trim();
  const leadIds = [...new Set(formData.getAll("lead_ids").map((value) => String(value).trim()))];
  if (!UUID.test(employeeUserId) || leadIds.some((leadId) => !UUID.test(leadId))) {
    redirect(feedbackPath(employeeUserId, "error", "Choose a valid employee and open leads."));
  }
  if (!leadIds.length) {
    redirect(feedbackPath(employeeUserId, "error", "Select at least one open lead."));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("assign_employee_leads", {
    selected_employee_user_id: employeeUserId,
    selected_lead_ids: leadIds,
  });
  if (error) {
    console.error("SmartERP employee lead assignment failed", { code: error.code, message: error.message });
    redirect(feedbackPath(employeeUserId, "error", error.message));
  }

  const assignmentPath = `${ASSIGNMENT_ROUTE}/${employeeUserId}`;
  revalidatePath(ASSIGNMENT_ROUTE);
  revalidatePath(assignmentPath);
  revalidatePath("/dashboard/lead-list");
  revalidatePath("/dashboard/my-leads");
  revalidatePath("/dashboard/unassigned-leads");
  revalidatePath("/dashboard/lead-transfer");
  revalidatePath("/dashboard/todays-follow-ups");
  redirect(feedbackPath(employeeUserId, "saved", "Selected leads assigned successfully."));
}
