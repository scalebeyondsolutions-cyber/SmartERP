import { readFile } from "node:fs/promises";
import path from "node:path";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

export const PRINT_TEMPLATES = [
  { key: "invoice", name: "Invoice" },
  { key: "quotation", name: "Quotation" },
  { key: "payment_receipt", name: "Payment Receipt" },
] as const;

export type PrintTemplateKey = (typeof PRINT_TEMPLATES)[number]["key"];
type SupabaseServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export function isPrintTemplateKey(key: string): key is PrintTemplateKey {
  return PRINT_TEMPLATES.some((template) => template.key === key);
}

export async function getDefaultPrintTemplate(key: PrintTemplateKey) {
  const filePath = path.join(process.cwd(), "Templates", `${key}.html`);
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    console.error("SmartERP default print template could not be loaded", {
      template: key,
      filePath,
      error,
    });
    throw new Error(`The default ${key.replace("_", " ")} print template could not be loaded.`);
  }
}

export async function getCompanyPrintTemplate(
  supabase: SupabaseServerClient,
  companyId: string,
  key: PrintTemplateKey,
) {
  const { data, error } = await supabase.from("print_templates")
    .select("template_html")
    .eq("company_id", companyId)
    .eq("template_key", key)
    .maybeSingle();
  if (error) {
    console.error("SmartERP print template lookup failed", { code: error.code, message: error.message });
    throw new Error("Unable to load the saved print template.");
  }
  return data?.template_html ?? getDefaultPrintTemplate(key);
}

export function applyInvoicePrintData(templateHtml: string, data: object) {
  if (!/<\/head>/i.test(templateHtml)) {
    throw new Error("The invoice template must include a closing </head> tag.");
  }
  if (!templateHtml.includes("window.__SMARTERP_INVOICE_DATA__")) {
    throw new Error("The invoice template must keep the SmartERP invoice data hook in its script.");
  }
  const serializedData = JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  const dataScript = `<script>window.__SMARTERP_INVOICE_DATA__ = ${serializedData};</script>`;
  return templateHtml.replace(/<\/head>/i, `${dataScript}</head>`);
}
