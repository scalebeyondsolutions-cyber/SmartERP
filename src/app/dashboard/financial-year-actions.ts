"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ROUTE = "/dashboard/financial-year";
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function feedbackPath(key: "saved" | "error", message: string) {
  return `${ROUTE}?${key}=${encodeURIComponent(message)}`;
}

function isValidDate(value: string) {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function saveFinancialYear(formData: FormData) {
  const { profile } = await requireAppProfile(["company_admin"]);
  if (!profile.company_id || !profile.organization_id) {
    throw new Error("Your company administrator profile is incomplete.");
  }

  const id = value(formData, "id");
  const financialYear = value(formData, "financial_year");
  const fromDate = value(formData, "from_date");
  const toDate = value(formData, "to_date");
  if (!financialYear || financialYear.length > 60 || !isValidDate(fromDate) || !isValidDate(toDate) || toDate < fromDate) {
    redirect(feedbackPath("error", "Enter a financial year and valid dates; the To Date must not be before the From Date."));
  }

  const supabase = await createSupabaseServerClient();
  const values = {
    organization_id: profile.organization_id,
    company_id: profile.company_id,
    financial_year: financialYear,
    from_date: fromDate,
    to_date: toDate,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = id
    ? await supabase.from("financial_years")
        .update(values)
        .eq("id", id)
        .eq("organization_id", profile.organization_id)
        .eq("company_id", profile.company_id)
        .select("id")
        .maybeSingle()
    : await supabase.from("financial_years")
        .insert(values)
        .select("id")
        .maybeSingle();

  if (error?.code === "23505") {
    redirect(feedbackPath("error", "That financial year already exists for this company."));
  }
  throwIfSupabaseError(error, id ? "Financial year update" : "Financial year creation");
  if (!data) {
    redirect(feedbackPath("error", "The financial year could not be found or saved."));
  }

  revalidatePath(ROUTE);
  redirect(feedbackPath("saved", id ? "Financial year updated." : "Financial year added."));
}
