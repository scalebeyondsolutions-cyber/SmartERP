import { notFound } from "next/navigation";
import { PrintTemplateViewer } from "@/app/dashboard/invoice-list/[id]/print/print-template-viewer";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { crmRecordNumber } from "@/lib/crm-options";
import { applyPrintTemplateData, getCompanyPrintTemplate } from "@/lib/print-templates";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function formatPrintDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

function companyAddress(company: {
  address_line_1: string | null;
  address_line_2: string | null;
  location: string | null;
  district: string | null;
  state: string | null;
  pincode: string | null;
}) {
  return [
    company.address_line_1,
    company.address_line_2,
    company.location,
    company.district,
    company.state,
    company.pincode,
  ].filter(Boolean).join(", ");
}

export default async function QuotationPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string; print?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/quotation");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [{ id }, query, supabase] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);
  const { data: quotation, error: quotationError } = await supabase.from("quotations")
    .select("id, quotation_number")
    .eq("id", id)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(quotationError, "Quotation print details");
  if (!quotation) notFound();

  let versionRequest = supabase.from("quotation_versions")
    .select("*")
    .eq("quotation_id", quotation.id)
    .eq("company_id", profile.company_id);
  versionRequest = query.version
    ? versionRequest.eq("id", query.version)
    : versionRequest.order("version_number", { ascending: false }).limit(1);
  const { data: version, error: versionError } = await versionRequest.maybeSingle();
  throwIfSupabaseError(versionError, "Quotation print version");
  if (!version) notFound();

  const [{ data: items, error: itemsError }, { data: company, error: companyError },
    { data: customer, error: customerError }, { data: project, error: projectError },
    { data: salesperson, error: salespersonError }, templateHtml] = await Promise.all([
    supabase.from("quotation_items")
      .select("description, quantity, unit, rate, discount_amount, gst_percentage, taxable_amount, tax_amount, total_amount")
      .eq("version_id", version.id)
      .eq("company_id", profile.company_id)
      .order("created_at"),
    supabase.from("companies")
      .select("name, address_line_1, address_line_2, location, district, state, pincode, mobile_no, email, gst")
      .eq("id", profile.company_id)
      .maybeSingle(),
    supabase.from("customers")
      .select("customer_name, company_institution_name, contact_person, address, city, district, state, pincode, mobile_number, email_address")
      .eq("id", version.customer_id)
      .eq("company_id", profile.company_id)
      .maybeSingle(),
    supabase.from("projects").select("name").eq("id", version.project_id)
      .eq("company_id", profile.company_id).maybeSingle(),
    supabase.from("employees").select("name").eq("user_id", version.sales_person)
      .eq("company_id", profile.company_id).maybeSingle(),
    getCompanyPrintTemplate(supabase, profile.company_id, "quotation"),
  ]);
  throwIfSupabaseError(itemsError, "Quotation print items");
  throwIfSupabaseError(companyError, "Quotation print company details");
  throwIfSupabaseError(customerError, "Quotation print customer details");
  throwIfSupabaseError(projectError, "Quotation print project details");
  throwIfSupabaseError(salespersonError, "Quotation print salesperson details");
  if (!company) throw new Error("Your company details could not be loaded.");
  if (!customer) throw new Error("Quotation customer details could not be loaded.");

  const quotationItems = items ?? [];
  const taxTotal = quotationItems.reduce((sum, item) => sum + Number(item.tax_amount), 0);
  const isSameState = (company.state ?? "").trim().toLowerCase() === (customer.state ?? "").trim().toLowerCase();
  const invoiceData = {
    company: {
      name: company.name,
      address: companyAddress(company),
      phone: company.mobile_no ?? "",
      email: company.email ?? "",
      gstin: company.gst ?? "",
    },
    quotation: {
      number: quotation.quotation_number,
      date: formatPrintDate(version.quotation_date),
      validUntil: formatPrintDate(version.valid_until),
      reference: version.notes ?? "",
      preparedBy: salesperson?.name ?? "Sales Team",
      placeOfSupply: customer.state ?? "",
      project: project?.name ?? "",
      version: version.version_number,
    },
    customer: {
      name: customer.company_institution_name || customer.customer_name,
      address: [
        version.billing_address || customer.address,
        customer.city,
        customer.district,
        customer.state,
        customer.pincode,
      ].filter(Boolean).join(", "),
      gstin: "",
      contact: version.contact_person || customer.contact_person || "",
      phone: version.mobile_number || customer.mobile_number || "",
    },
    items: quotationItems.map((item) => ({
      description: item.description,
      hsn: "",
      qty: Number(item.quantity),
      rate: Number(item.rate).toFixed(2),
      discount: Number(item.discount_amount).toFixed(2),
      taxable: Number(item.taxable_amount).toFixed(2),
      total: Number(item.total_amount).toFixed(2),
    })),
    totals: {
      subtotal: Number(version.subtotal).toFixed(2),
      discount: Number(version.discount_amount).toFixed(2),
      cgst: (isSameState ? taxTotal / 2 : 0).toFixed(2),
      sgst: (isSameState ? taxTotal / 2 : 0).toFixed(2),
      igst: (isSameState ? 0 : taxTotal).toFixed(2),
      other: "0.00",
      grand: Number(version.grand_total).toFixed(2),
    },
    terms: {
      payment: version.payment_terms_name,
      delivery: version.delivery_terms ?? "",
      conditions: version.terms_conditions ?? "",
    },
    amountInWords: "",
    quotationId: crmRecordNumber("QUOT", quotation.id),
  };
  const html = applyPrintTemplateData(templateHtml, "QUOTATION", invoiceData);

  return (
    <PrintTemplateViewer
      backHref={`/dashboard/quotation/${quotation.id}?version=${version.id}`}
      html={html}
      autoPrint={query.print === "1"}
      title="Quotation print preview"
      printLabel="Print Quotation"
    />
  );
}
