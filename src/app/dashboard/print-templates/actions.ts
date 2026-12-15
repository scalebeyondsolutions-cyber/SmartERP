"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCompanyPageAccess } from "@/lib/admin-auth";
import { isPrintTemplateKey } from "@/lib/print-templates";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function savePrintTemplate(formData: FormData) {
  const { profile } = await requireCompanyPageAccess("/dashboard/print-templates", ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const key = String(formData.get("template_key") ?? "");
  const html = String(formData.get("template_html") ?? "");
  if (!isPrintTemplateKey(key)) throw new Error("Choose a valid print template.");
  const route = `/dashboard/print-templates/${key}`;
  if (!html.trim()) redirect(`${route}?error=${encodeURIComponent("Template HTML cannot be blank.")}`);
  if (html.length > 200000) {
    redirect(`${route}?error=${encodeURIComponent("Template HTML must be 200,000 characters or fewer.")}`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("print_templates").upsert({
    company_id: profile.company_id,
    template_key: key,
    template_html: html,
    updated_at: new Date().toISOString(),
  }, { onConflict: "company_id,template_key" });
  if (error) {
    console.error("SmartERP print template save failed", { code: error.code, message: error.message });
    redirect(`${route}?error=${encodeURIComponent("Unable to save the print template.")}`);
  }

  revalidatePath("/dashboard/print-templates");
  revalidatePath(route);
  revalidatePath("/dashboard/invoice-list");
  redirect(`${route}?saved=${encodeURIComponent("Print template saved.")}`);
}
