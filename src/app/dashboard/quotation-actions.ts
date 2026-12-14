"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const QUOTATION_ROUTE = "/dashboard/quotation";
const PDF_BUCKET = "quotation-pdfs";
const PDF_PATH_PATTERN = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}-[0-9a-f-]{36}\.pdf$/i;

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function feedbackPath(path: string, key: "saved" | "error", message: string) {
  return `${path}?${key}=${encodeURIComponent(message)}`;
}

function isQuotationPdfPath(path: string, companyId: string, quotationId: string) {
  return path.startsWith(`${companyId}/${quotationId}/`) && PDF_PATH_PATTERN.test(path);
}

export async function saveQuotation(formData: FormData) {
  const { user, profile } = await requireCompanyPageAccess(QUOTATION_ROUTE);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const id = value(formData, "id");
  const route = id ? `${QUOTATION_ROUTE}/${id}` : `${QUOTATION_ROUTE}/new`;
  let items: unknown;
  try {
    items = JSON.parse(value(formData, "items_json"));
  } catch {
    redirect(feedbackPath(route, "error", "Quotation items could not be read."));
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > 100) {
    redirect(feedbackPath(route, "error", "Add between 1 and 100 quotation items."));
  }

  const payload = {
    id: id || null,
    quotation_date: value(formData, "quotation_date"),
    valid_until: value(formData, "valid_until"),
    customer_id: value(formData, "customer_id"),
    lead_id: value(formData, "lead_id") || null,
    opportunity_id: value(formData, "opportunity_id") || null,
    project_id: value(formData, "project_id"),
    sales_person: value(formData, "sales_person"),
    payment_terms_id: value(formData, "payment_terms_id"),
    delivery_terms: value(formData, "delivery_terms") || null,
    notes: value(formData, "notes") || null,
    terms_conditions: value(formData, "terms_conditions") || null,
    status: value(formData, "status") || "Draft",
    items,
  };
  let db: ReturnType<typeof createSupabaseAdminClient>;
  try {
    db = createSupabaseAdminClient();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Secure quotation saving is not configured.";
    redirect(feedbackPath(route, "error", message));
  }
  const { data: quotationId, error } = await db.rpc("save_quotation_for_user", {
    payload,
    requested_user_id: user.id,
  });
  if (error) {
    console.error("SmartERP quotation save failed", { code: error.code, message: error.message });
    redirect(feedbackPath(route, "error", error.message));
  }
  if (typeof quotationId !== "string") {
    throw new Error("Quotation save did not return its record ID.");
  }

  revalidatePath(QUOTATION_ROUTE);
  revalidatePath("/dashboard/quotation-history");
  revalidatePath("/dashboard/confirmed-orders");
  revalidatePath("/dashboard/generate-invoice");
  revalidatePath(`/dashboard/quotation/${quotationId}`);
  const savedMessage = payload.status === "Accepted"
    ? "Quotation saved as Accepted; its confirmed order is available in Confirmed Orders."
    : id ? "Quotation revision saved." : "Quotation created.";
  redirect(feedbackPath(QUOTATION_ROUTE, "saved", savedMessage));
}

export async function createQuotationPdfUpload(versionId: string) {
  const { profile } = await requireCompanyPageAccess(QUOTATION_ROUTE);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const supabase = await createSupabaseServerClient();
  const { data: version, error } = await supabase.from("quotation_versions")
    .select("id, quotation_id")
    .eq("id", versionId)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(error, "Quotation PDF version validation");
  if (!version) throw new Error("The requested quotation version was not found.");

  const fileName = `${version.id}-${crypto.randomUUID()}.pdf`;
  const path = `${profile.company_id}/${version.quotation_id}/${fileName}`;
  const db = createSupabaseAdminClient();
  const { data, error: signedError } = await db.storage.from(PDF_BUCKET).createSignedUploadUrl(path);
  throwIfSupabaseError(signedError, "Quotation PDF upload authorization");
  if (!data?.token) throw new Error("Unable to authorize the quotation PDF upload.");
  return { path, token: data.token, quotationId: version.quotation_id };
}

export async function saveQuotationPdfPath(versionId: string, path: string) {
  const { profile } = await requireCompanyPageAccess(QUOTATION_ROUTE);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const db = createSupabaseAdminClient();
  const { data: version, error: versionError } = await db.from("quotation_versions")
    .select("id, quotation_id, pdf_path")
    .eq("id", versionId)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(versionError, "Quotation PDF version lookup");
  if (!version || !isQuotationPdfPath(path, profile.company_id, version.quotation_id)) {
    throw new Error("The uploaded quotation PDF does not match this quotation version.");
  }

  const { error } = await db.from("quotation_versions")
    .update({ pdf_path: path })
    .eq("id", versionId)
    .eq("company_id", profile.company_id);
  throwIfSupabaseError(error, "Quotation PDF record update");
  if (version.pdf_path && version.pdf_path !== path) {
    const { error: removeError } = await db.storage.from(PDF_BUCKET).remove([version.pdf_path]);
    if (removeError) console.error("SmartERP old quotation PDF cleanup failed", removeError.message);
  }
}

export async function discardQuotationPdfUpload(versionId: string, path: string) {
  const { profile } = await requireCompanyPageAccess(QUOTATION_ROUTE);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const db = createSupabaseAdminClient();
  const { data: version, error } = await db.from("quotation_versions")
    .select("id, quotation_id")
    .eq("id", versionId)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(error, "Quotation PDF cleanup validation");
  if (!version || !isQuotationPdfPath(path, profile.company_id, version.quotation_id)) {
    throw new Error("The requested quotation PDF does not belong to this version.");
  }
  const { error: removeError } = await db.storage.from(PDF_BUCKET).remove([path]);
  throwIfSupabaseError(removeError, "Quotation PDF cleanup");
}

export async function getQuotationShareUrl(versionId: string) {
  const { profile } = await requireCompanyPageAccess(QUOTATION_ROUTE);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const supabase = await createSupabaseServerClient();
  const { data: version, error } = await supabase.from("quotation_versions")
    .select("pdf_path")
    .eq("id", versionId)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(error, "Quotation PDF lookup");
  if (!version?.pdf_path) throw new Error("Generate the quotation PDF before sharing it.");

  const db = createSupabaseAdminClient();
  const { data, error: signedError } = await db.storage.from(PDF_BUCKET).createSignedUrl(version.pdf_path, 604800);
  throwIfSupabaseError(signedError, "Quotation PDF share link");
  if (!data?.signedUrl) throw new Error("Unable to create a secure quotation download link.");
  return data.signedUrl;
}
