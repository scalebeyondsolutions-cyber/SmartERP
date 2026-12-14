"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCompanyPageAccess } from "@/lib/admin-auth";
import { CUSTOMER_SOURCES, LEAD_PRIORITIES, LEAD_STATUSES } from "@/lib/crm-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const LEAD_LIST_ROUTE = "/dashboard/lead-list";
const MY_LEADS_ROUTE = "/dashboard/my-leads";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function detailPath(route: string, leadId: string, key: "error", message: string) {
  return `${route}/${encodeURIComponent(leadId)}?tab=details&${key}=${encodeURIComponent(message)}`;
}

function validDate(raw: string) {
  if (!raw) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const date = new Date(`${raw}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === raw;
}

export async function saveLeadDetails(formData: FormData) {
  const route = value(formData, "return_route");
  if (route !== LEAD_LIST_ROUTE && route !== MY_LEADS_ROUTE) {
    throw new Error("The requested lead page is invalid.");
  }
  const { profile } = await requireCompanyPageAccess(route);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const leadId = value(formData, "lead_id");
  if (!UUID.test(leadId)) redirect(detailPath(route, leadId, "error", "Select a valid lead."));

  const customerId = value(formData, "customer_id");
  const projectId = value(formData, "project_id");
  const title = value(formData, "title");
  const rawBudget = value(formData, "estimated_budget");
  const rawClosingDate = value(formData, "expected_closing_date");
  const budget = rawBudget ? Number(rawBudget) : null;
  if (
    !UUID.test(customerId)
    || !UUID.test(projectId)
    || !title
    || title.length > 200
    || (budget !== null && (!Number.isFinite(budget) || budget < 0 || budget > 999999999999.99))
    || !validDate(rawClosingDate)
    || !(CUSTOMER_SOURCES as readonly string[]).includes(value(formData, "source"))
    || !(LEAD_PRIORITIES as readonly string[]).includes(value(formData, "priority"))
    || !(LEAD_STATUSES as readonly string[]).includes(value(formData, "status"))
  ) {
    redirect(detailPath(route, leadId, "error", "Check the lead details and try again."));
  }

  const assignedTo = value(formData, "assigned_to");
  if (assignedTo && !UUID.test(assignedTo)) {
    redirect(detailPath(route, leadId, "error", "Choose a valid assignee."));
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_lead_details", {
    selected_lead_id: leadId,
    selected_customer_id: customerId,
    selected_project_id: projectId,
    selected_title: title,
    selected_description: value(formData, "description") || null,
    selected_requirement_details: value(formData, "requirement_details") || null,
    selected_estimated_budget: budget,
    selected_expected_closing_date: rawClosingDate || null,
    selected_priority: value(formData, "priority"),
    selected_source: value(formData, "source"),
    selected_status: value(formData, "status"),
    selected_assigned_to: assignedTo || null,
  });
  if (error) {
    console.error("SmartERP lead details update failed", { code: error.code, message: error.message });
    redirect(detailPath(route, leadId, "error", error.message));
  }

  revalidatePath(LEAD_LIST_ROUTE);
  revalidatePath(MY_LEADS_ROUTE);
  revalidatePath("/dashboard/unassigned-leads");
  revalidatePath("/dashboard/lead-transfer");
  revalidatePath(`${route}/${leadId}`);
  redirect(`${route}?saved=${encodeURIComponent("Lead details updated.")}`);
}
