"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { OPPORTUNITY_STAGES } from "@/lib/sales-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function feedbackPath(path: string, key: "saved" | "error", message: string) {
  return `${path}?${key}=${encodeURIComponent(message)}`;
}

function optionalAmount(raw: string, label: string) {
  if (!raw) return null;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0 || amount > 999999999999.99) {
    throw new Error(`${label} must be a non-negative amount.`);
  }
  return amount;
}

function optionalDate(raw: string, label: string) {
  if (!raw) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || new Date(`${raw}T00:00:00Z`).toISOString().slice(0, 10) !== raw) {
    throw new Error(`Enter a valid ${label}.`);
  }
  return raw;
}

export async function saveProductService(formData: FormData) {
  const { profile } = await requireCompanyPageAccess("/dashboard/products-services", ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const id = value(formData, "id");
  const basePath = id ? `/dashboard/products-services/${id}` : "/dashboard/products-services/new";
  const name = value(formData, "name");
  const code = value(formData, "code");
  const unit = value(formData, "unit");
  const description = value(formData, "description");
  const rateValue = value(formData, "rate");
  const gstValue = value(formData, "gst_percentage");
  const rate = Number(rateValue);
  const gst = Number(gstValue);

  if (!name || name.length > 200 || !code || !unit) {
    redirect(feedbackPath(basePath, "error", "Product name, code, and unit are required."));
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,49}$/.test(code)) {
    redirect(feedbackPath(basePath, "error", "Enter a product code using letters, numbers, dots, underscores, hyphens, or slashes."));
  }
  if (!rateValue || !Number.isFinite(rate) || rate < 0 || rate > 999999999999.99) {
    redirect(feedbackPath(basePath, "error", "Enter a valid non-negative product rate."));
  }
  if (!gstValue || !Number.isFinite(gst) || gst < 0 || gst > 100) {
    redirect(feedbackPath(basePath, "error", "GST percentage must be between 0 and 100."));
  }

  const supabase = await createSupabaseServerClient();
  const values = {
    name,
    code,
    unit,
    description: description || null,
    rate,
    gst_percentage: gst,
    is_active: formData.get("is_active") === "on",
    updated_at: new Date().toISOString(),
  };
  if (id) {
    const { data, error } = await supabase.from("products_services").update(values)
      .eq("id", id)
      .eq("company_id", profile.company_id)
      .select("id")
      .maybeSingle();
    if (error?.code === "23505") {
      redirect(feedbackPath(basePath, "error", "That product code is already in use."));
    }
    throwIfSupabaseError(error, "Product or service update");
    if (!data) redirect(feedbackPath("/dashboard/products-services", "error", "The product or service was not found."));
  } else {
    const { error } = await supabase.from("products_services").insert({
      ...values,
      company_id: profile.company_id,
    });
    if (error?.code === "23505") {
      redirect(feedbackPath(basePath, "error", "That product code is already in use."));
    }
    throwIfSupabaseError(error, "Product or service creation");
  }

  revalidatePath("/dashboard/products-services");
  revalidatePath("/dashboard/quotation");
  redirect(feedbackPath("/dashboard/products-services", "saved", "Product or service saved."));
}

export async function savePaymentTerm(formData: FormData) {
  const { profile } = await requireCompanyPageAccess("/dashboard/payment-terms", ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const id = value(formData, "id");
  const basePath = id ? `/dashboard/payment-terms/${id}` : "/dashboard/payment-terms/new";
  const name = value(formData, "name");
  const description = value(formData, "description");
  if (!name || name.length > 150) {
    redirect(feedbackPath(basePath, "error", "Payment term name is required and must be 150 characters or less."));
  }

  const supabase = await createSupabaseServerClient();
  const values = {
    name,
    description: description || null,
    is_active: formData.get("is_active") === "on",
    updated_at: new Date().toISOString(),
  };
  if (id) {
    const { data, error } = await supabase.from("payment_terms").update(values)
      .eq("id", id)
      .eq("company_id", profile.company_id)
      .select("id")
      .maybeSingle();
    if (error?.code === "23505") {
      redirect(feedbackPath(basePath, "error", "A payment term with that name already exists."));
    }
    throwIfSupabaseError(error, "Payment term update");
    if (!data) redirect(feedbackPath("/dashboard/payment-terms", "error", "The payment term was not found."));
  } else {
    const { error } = await supabase.from("payment_terms").insert({
      ...values,
      company_id: profile.company_id,
    });
    if (error?.code === "23505") {
      redirect(feedbackPath(basePath, "error", "A payment term with that name already exists."));
    }
    throwIfSupabaseError(error, "Payment term creation");
  }

  revalidatePath("/dashboard/payment-terms");
  revalidatePath("/dashboard/quotation");
  redirect(feedbackPath("/dashboard/payment-terms", "saved", "Payment term saved."));
}

export async function saveSalesOpportunity(formData: FormData) {
  const { profile } = await requireCompanyPageAccess("/dashboard/sales-opportunities");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const id = value(formData, "id");
  const route = id ? `/dashboard/sales-opportunities/${id}` : "/dashboard/sales-opportunities";
  const opportunityName = value(formData, "opportunity_name");
  const salesPerson = value(formData, "sales_person");
  const stage = value(formData, "stage");
  let dealValue: number | null;
  let assignedDate: string | null;
  let expectedClosingDate: string | null;
  try {
    dealValue = optionalAmount(value(formData, "estimated_deal_value"), "Estimated deal value");
    assignedDate = optionalDate(value(formData, "assigned_date"), "assigned date");
    expectedClosingDate = optionalDate(value(formData, "expected_closing_date"), "expected closing date");
  } catch (error) {
    redirect(feedbackPath(route, "error", error instanceof Error ? error.message : "Check the opportunity details."));
  }
  if (!id || !salesPerson || !opportunityName || !OPPORTUNITY_STAGES.includes(stage as typeof OPPORTUNITY_STAGES[number])) {
    redirect(feedbackPath(route, "error", "Opportunity name, sales person, and a valid stage are required."));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("save_sales_opportunity", {
    selected_opportunity_id: id,
    selected_sales_person: salesPerson,
    selected_name: opportunityName,
    selected_requirement_summary: value(formData, "requirement_summary") || null,
    selected_estimated_deal_value: dealValue,
    selected_assigned_date: assignedDate,
    selected_expected_closing_date: expectedClosingDate,
    selected_stage: stage,
    selected_competitor_details: value(formData, "competitor_details") || null,
    selected_remarks: value(formData, "remarks") || null,
  });
  if (error) {
    console.error("SmartERP sales opportunity update failed", { code: error.code, message: error.message });
    redirect(feedbackPath(route, "error", error.message));
  }

  revalidatePath("/dashboard/sales-opportunities");
  revalidatePath("/dashboard/lead-list");
  revalidatePath("/dashboard/todays-follow-ups");
  redirect(feedbackPath("/dashboard/sales-opportunities", "saved", "Sales opportunity saved."));
}
