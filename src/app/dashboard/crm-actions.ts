"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  CUSTOMER_SOURCES,
  CUSTOMER_STATUSES,
  CUSTOMER_TYPES,
  INDIAN_STATES_AND_UTS,
  LEAD_PRIORITIES,
  LEAD_STATUSES,
} from "@/lib/crm-options";
import {
  CONTACT_STATUSES,
  CUSTOMER_RESPONSES,
  FOLLOW_UP_MODES,
  FOLLOW_UP_STATUSES,
} from "@/lib/telecalling-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function value(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

function nullableValue(formData: FormData, name: string) {
  return value(formData, name) || null;
}

function routeWithMessage(route: string, key: "error" | "saved", message: string, extra?: Record<string, string>) {
  const query = new URLSearchParams({ [key]: message, ...extra });
  return `${route}?${query.toString()}`;
}

function checkedValue<T extends readonly string[]>(
  candidate: string,
  choices: T,
  fieldName: string,
) {
  if (!choices.includes(candidate)) {
    throw new Error(`Choose a valid ${fieldName}.`);
  }
  return candidate;
}

function amountValue(formData: FormData, name: string) {
  const raw = value(formData, name);
  if (!raw) return null;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Enter a valid non-negative amount.");
  }
  return amount;
}

async function validateCompanyUser(
  userId: string,
  companyId: string,
  operation: string,
) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("employees")
    .select("user_id")
    .eq("user_id", userId)
    .eq("company_id", companyId)
    .eq("employment_status", "Joined")
    .maybeSingle();
  throwIfSupabaseError(error, operation);
  if (!data) {
    throw new Error("Select an employee who belongs to your company.");
  }
}

export async function registerCustomer(formData: FormData) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/add-customer");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const route = "/dashboard/add-customer";
  const supabase = await createSupabaseServerClient();
  try {
    const categoryId = value(formData, "category_id");
    const visitedBy = value(formData, "visited_by") || user.id;
    const customerType = checkedValue(value(formData, "customer_type"), CUSTOMER_TYPES, "customer type");
    const source = checkedValue(value(formData, "lead_source"), CUSTOMER_SOURCES, "lead source");
    const state = checkedValue(value(formData, "state"), INDIAN_STATES_AND_UTS, "state");
    const status = checkedValue(value(formData, "status"), CUSTOMER_STATUSES, "customer status");
    const customerName = value(formData, "customer_name");
    const mobileNumber = value(formData, "mobile_number");
    const visitDate = value(formData, "visit_date");
    if (!categoryId || !customerName || !mobileNumber || !visitDate) {
      throw new Error("Customer name, mobile number, category, and visit date are required.");
    }

    const { data: category, error: categoryError } = await supabase
      .from("customer_categories")
      .select("id")
      .eq("id", categoryId)
      .eq("company_id", profile.company_id)
      .eq("is_active", true)
      .maybeSingle();
    throwIfSupabaseError(categoryError, "Customer category validation");
    if (!category) throw new Error("Choose an active customer category.");
    await validateCompanyUser(visitedBy, profile.company_id, "Visited by validation");

    const { data, error } = await supabase
      .from("customers")
      .insert({
        company_id: profile.company_id,
        customer_type: customerType,
        customer_name: customerName,
        company_institution_name: nullableValue(formData, "company_institution_name"),
        contact_person: nullableValue(formData, "contact_person"),
        mobile_number: mobileNumber,
        alternate_mobile: nullableValue(formData, "alternate_mobile"),
        email_address: nullableValue(formData, "email_address"),
        address: nullableValue(formData, "address"),
        city: nullableValue(formData, "city"),
        district: nullableValue(formData, "district"),
        state,
        pincode: nullableValue(formData, "pincode"),
        category_id: category.id,
        lead_source: source,
        visited_by: visitedBy,
        visit_date: visitDate,
        visit_notes: nullableValue(formData, "visit_notes"),
        next_visit_date: nullableValue(formData, "next_visit_date"),
        status,
        created_by: user.id,
      })
      .select("id")
      .single();
    throwIfSupabaseError(error, "Customer registration");
    if (!data?.id) throw new Error("Customer registration returned no record.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to register this customer.";
    redirect(routeWithMessage(route, "error", message));
  }

  revalidatePath("/dashboard/customers");
  revalidatePath("/dashboard/add-new-lead");
  redirect(routeWithMessage("/dashboard/customers", "saved", "Customer registered."));
}

export async function saveProject(formData: FormData) {
  const { profile } = await requireCompanyPageAccess("/dashboard/projects");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const id = value(formData, "id");
  const route = id ? `/dashboard/projects/${id}` : "/dashboard/projects/new";
  const supabase = await createSupabaseServerClient();
  let message: string | null = null;
  try {
    const name = value(formData, "name");
    const code = value(formData, "code");
    const categoryId = value(formData, "category_id");
    const categoryStatus = await supabase
      .from("project_categories")
      .select("id")
      .eq("id", categoryId)
      .eq("company_id", profile.company_id)
      .eq("is_active", true)
      .maybeSingle();
    throwIfSupabaseError(categoryStatus.error, "Project category validation");
    if (!name || !code || !categoryStatus.data) {
      throw new Error("Project name, code, and an active project category are required.");
    }

    const values = {
      company_id: profile.company_id,
      name,
      code,
      description: nullableValue(formData, "description"),
      category_id: categoryId,
      estimated_value: amountValue(formData, "estimated_value"),
      start_date: nullableValue(formData, "start_date"),
      end_date: nullableValue(formData, "end_date"),
      status: checkedValue(value(formData, "status"), CUSTOMER_STATUSES, "project status"),
    };

    if (id) {
      const { data, error } = await supabase
        .from("projects")
        .update(values)
        .eq("id", id)
        .eq("company_id", profile.company_id)
        .select("id")
        .maybeSingle();
      if (error?.code === "23505") throw new Error("That project code is already in use.");
      throwIfSupabaseError(error, "Project update");
      if (!data) throw new Error("The project was not found for this company.");
    } else {
      const { error } = await supabase.from("projects").insert(values);
      if (error?.code === "23505") throw new Error("That project code is already in use.");
      throwIfSupabaseError(error, "Project creation");
    }
  } catch (error) {
    message = error instanceof Error ? error.message : "Unable to save the project.";
  }
  if (message) redirect(routeWithMessage(route, "error", message));
  revalidatePath("/dashboard/projects");
  revalidatePath("/dashboard/add-new-lead");
  redirect(routeWithMessage("/dashboard/projects", "saved", id ? "Project updated." : "Project created."));
}

export async function createLead(formData: FormData) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/add-new-lead");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const route = "/dashboard/add-new-lead";
  const supabase = await createSupabaseServerClient();
  try {
    const customerId = value(formData, "customer_id");
    const projectId = value(formData, "project_id");
    const assignedTo = value(formData, "assigned_to");
    const title = value(formData, "title");
    const source = checkedValue(value(formData, "source"), CUSTOMER_SOURCES, "lead source");
    const priority = checkedValue(value(formData, "priority"), LEAD_PRIORITIES, "lead priority");
    const status = checkedValue(value(formData, "status"), LEAD_STATUSES, "lead status");
    if (!customerId || !projectId || !assignedTo || !title) {
      throw new Error("Customer, project, lead title, and telecaller assignment are required.");
    }

    const [{ data: customer, error: customerError }, { data: project, error: projectError }] =
      await Promise.all([
        supabase
          .from("customers")
          .select("id")
          .eq("id", customerId)
          .eq("company_id", profile.company_id)
          .maybeSingle(),
        supabase
          .from("projects")
          .select("id")
          .eq("id", projectId)
          .eq("company_id", profile.company_id)
          .eq("status", "Active")
          .maybeSingle(),
      ]);
    throwIfSupabaseError(customerError, "Lead customer validation");
    throwIfSupabaseError(projectError, "Lead project validation");
    if (!customer || !project) throw new Error("Choose a customer and an active project from your company.");
    await validateCompanyUser(assignedTo, profile.company_id, "Lead assignment validation");

    const { error } = await supabase.from("leads").insert({
      company_id: profile.company_id,
      customer_id: customer.id,
      project_id: project.id,
      title,
      description: nullableValue(formData, "description"),
      requirement_details: nullableValue(formData, "requirement_details"),
      estimated_budget: amountValue(formData, "estimated_budget"),
      expected_closing_date: nullableValue(formData, "expected_closing_date"),
      priority,
      source,
      created_by: user.id,
      assigned_to: assignedTo,
      status,
    });
    throwIfSupabaseError(error, "Lead creation");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create the lead.";
    redirect(routeWithMessage(route, "error", message));
  }

  revalidatePath("/dashboard/lead-list");
  redirect(routeWithMessage("/dashboard/lead-list", "saved", "Lead created and assigned."));
}

async function saveCategory(
  formData: FormData,
  route: "/dashboard/customer-categories" | "/dashboard/project-categories",
  table: "customer_categories" | "project_categories",
) {
  const { profile } = await requireCompanyPageAccess(route, ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const name = value(formData, "name");
  if (!name) redirect(routeWithMessage(route, "error", "Category name is required."));

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from(table).insert({
    company_id: profile.company_id,
    name,
  });
  if (error?.code === "23505") {
    redirect(routeWithMessage(route, "error", "A category with that name already exists."));
  }
  if (error) {
    console.error("SmartERP category creation failed", { code: error.code, message: error.message });
    redirect(routeWithMessage(route, "error", "Unable to save the category. Please try again."));
  }

  revalidatePath(route);
  revalidatePath("/dashboard/add-customer");
  revalidatePath("/dashboard/projects/new");
  redirect(routeWithMessage(route, "saved", "Category added."));
}

export async function addCustomerCategory(formData: FormData) {
  return saveCategory(formData, "/dashboard/customer-categories", "customer_categories");
}

export async function addProjectCategory(formData: FormData) {
  return saveCategory(formData, "/dashboard/project-categories", "project_categories");
}

async function setCategoryActive(
  formData: FormData,
  route: "/dashboard/customer-categories" | "/dashboard/project-categories",
  table: "customer_categories" | "project_categories",
) {
  const { profile } = await requireCompanyPageAccess(route, ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const id = value(formData, "id");
  const isActive = formData.get("is_active") === "on";
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from(table)
    .update({ is_active: isActive })
    .eq("id", id)
    .eq("company_id", profile.company_id)
    .select("id")
    .maybeSingle();
  throwIfSupabaseError(error, "Category update");
  if (!data) redirect(routeWithMessage(route, "error", "Category not found."));
  revalidatePath(route);
  revalidatePath("/dashboard/add-customer");
  revalidatePath("/dashboard/projects/new");
  redirect(routeWithMessage(route, "saved", "Category updated."));
}

export async function updateCustomerCategory(formData: FormData) {
  return setCategoryActive(formData, "/dashboard/customer-categories", "customer_categories");
}

export async function updateProjectCategory(formData: FormData) {
  return setCategoryActive(formData, "/dashboard/project-categories", "project_categories");
}

export async function recordTelecallingFollowUp(formData: FormData) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/todays-follow-ups");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const route = "/dashboard/todays-follow-ups/new";
  const leadId = value(formData, "lead_id");
  const telecallerId = value(formData, "telecaller_id") || user.id;
  const followUpDate = value(formData, "follow_up_date");
  const followUpTime = value(formData, "follow_up_time");
  const nextDate = nullableValue(formData, "next_follow_up_date");
  const nextTime = nullableValue(formData, "next_follow_up_time");

  if (!leadId || !followUpDate || !followUpTime) {
    redirect(routeWithMessage(route, "error", "Lead, follow-up date, and follow-up time are required."));
  }
  if (Boolean(nextDate) !== Boolean(nextTime)) {
    redirect(routeWithMessage(route, "error", "Enter both the next follow-up date and time, or leave both blank."));
  }
  if (profile.role !== "company_admin" && telecallerId !== user.id) {
    redirect(routeWithMessage(route, "error", "Telecallers can record follow-ups only for themselves."));
  }

  let payload: Record<string, string | null>;
  try {
    payload = {
      lead_id: leadId,
      telecaller_id: telecallerId,
      follow_up_date: followUpDate,
      follow_up_time: followUpTime,
      follow_up_mode: checkedValue(value(formData, "follow_up_mode"), FOLLOW_UP_MODES, "follow-up mode"),
      contact_status: checkedValue(value(formData, "contact_status"), CONTACT_STATUSES, "contact status"),
      customer_response: checkedValue(value(formData, "customer_response"), CUSTOMER_RESPONSES, "customer response"),
      discussion_notes: nullableValue(formData, "discussion_notes"),
      next_follow_up_date: nextDate,
      next_follow_up_time: nextTime,
      follow_up_status: checkedValue(value(formData, "follow_up_status"), FOLLOW_UP_STATUSES, "follow-up status"),
      lead_status: checkedValue(value(formData, "lead_status"), LEAD_STATUSES, "lead status"),
      remarks: nullableValue(formData, "remarks"),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Check the follow-up details.";
    redirect(routeWithMessage(route, "error", message));
  }
  let db: ReturnType<typeof createSupabaseAdminClient>;
  try {
    db = createSupabaseAdminClient();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Secure follow-up saving is not configured.";
    redirect(routeWithMessage(route, "error", message));
  }
  const { error } = await db.rpc("record_telecalling_follow_up_for_user", {
    payload,
    requested_user_id: user.id,
    requested_company_id: profile.company_id,
  });
  if (error) {
    console.error("SmartERP follow-up recording failed", { code: error.code, message: error.message });
    redirect(routeWithMessage(route, "error", error.message));
  }

  revalidatePath("/dashboard/todays-follow-ups");
  revalidatePath("/dashboard/pending-follow-ups");
  revalidatePath("/dashboard/follow-up-history");
  revalidatePath("/dashboard/call-reports");
  revalidatePath("/dashboard/lead-list");
  redirect(routeWithMessage("/dashboard/todays-follow-ups", "saved", "Follow-up recorded and lead status updated."));
}

export async function completeTelecallingFollowUp(formData: FormData) {
  await requireCompanyPageAccess("/dashboard/todays-follow-ups");
  const followUpId = value(formData, "follow_up_id");
  if (!followUpId) {
    redirect(routeWithMessage("/dashboard/todays-follow-ups", "error", "Follow-up ID is required."));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("complete_telecalling_follow_up", {
    requested_follow_up_id: followUpId,
  });
  if (error) {
    console.error("SmartERP follow-up completion failed", { code: error.code, message: error.message });
    redirect(routeWithMessage("/dashboard/todays-follow-ups", "error", error.message));
  }
  revalidatePath("/dashboard/todays-follow-ups");
  revalidatePath("/dashboard/pending-follow-ups");
  revalidatePath("/dashboard/follow-up-history");
  revalidatePath("/dashboard/call-reports");
  redirect(routeWithMessage("/dashboard/todays-follow-ups", "saved", "Follow-up marked completed."));
}

export async function transferQualifiedLeadToSales(formData: FormData) {
  await requireCompanyPageAccess("/dashboard/todays-follow-ups");
  const route = "/dashboard/todays-follow-ups";
  const leadId = value(formData, "lead_id");
  const salesUserId = value(formData, "sales_user_id");
  if (!leadId || !salesUserId) {
    redirect(routeWithMessage(route, "error", "Choose a qualified lead and a sales person."));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("transfer_qualified_lead", {
    selected_lead_id: leadId,
    sales_user_id: salesUserId,
    transfer_remarks: nullableValue(formData, "transfer_remarks"),
  });
  if (error) {
    console.error("SmartERP qualified lead transfer failed", { code: error.code, message: error.message });
    redirect(routeWithMessage(route, "error", error.message));
  }

  revalidatePath("/dashboard/todays-follow-ups");
  revalidatePath("/dashboard/pending-follow-ups");
  revalidatePath("/dashboard/follow-up-history");
  revalidatePath("/dashboard/lead-list");
  revalidatePath("/dashboard/sales-opportunities");
  redirect(routeWithMessage(route, "saved", "Qualified lead transferred to sales."));
}
