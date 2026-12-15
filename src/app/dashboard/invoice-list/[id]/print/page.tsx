import { notFound } from "next/navigation";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { applyPrintTemplateData, getCompanyPrintTemplate } from "@/lib/print-templates";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PrintTemplateViewer } from "@/app/dashboard/invoice-list/[id]/print/print-template-viewer";

function formatPrintDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

function joinCompanyAddress(company: {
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

export default async function InvoicePrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ print?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/invoice-list");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [{ id }, query, supabase] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);
  const [{ data: invoice, error: invoiceError }, { data: company, error: companyError }] = await Promise.all([
    supabase.from("invoices")
      .select("*")
      .eq("id", id)
      .eq("company_id", profile.company_id)
      .maybeSingle(),
    supabase.from("companies")
      .select("name, address_line_1, address_line_2, location, district, state, pincode, mobile_no, email, gst")
      .eq("id", profile.company_id)
      .maybeSingle(),
  ]);
  throwIfSupabaseError(invoiceError, "Invoice print data");
  throwIfSupabaseError(companyError, "Invoice company details");
  if (!invoice) notFound();
  if (!company) throw new Error("Your company details could not be loaded.");

  const [{ data: items, error: itemsError }, templateHtml] = await Promise.all([
    supabase.from("invoice_items")
      .select("description, quantity, unit, rate, discount_amount, gst_percentage, taxable_amount, cgst, sgst, igst, total_amount")
      .eq("invoice_id", invoice.id)
      .eq("company_id", profile.company_id)
      .order("created_at"),
    getCompanyPrintTemplate(supabase, profile.company_id, "invoice"),
  ]);
  throwIfSupabaseError(itemsError, "Invoice print items");

  const terms = invoice.terms_conditions?.trim()
    ? invoice.terms_conditions.split(/\r?\n/).map((term: string) => term.trim()).filter(Boolean)
    : [
        "1. Payment should be made within the due date.",
        "2. Please mention the invoice number while making payment.",
        "3. Subject to applicable jurisdiction.",
      ];
  const invoiceData = {
    company: {
      name: company.name,
      address: joinCompanyAddress(company),
      phone: company.mobile_no ?? "",
      email: company.email ?? "",
      gstin: company.gst ?? "",
    },
    invoice: {
      number: invoice.invoice_number,
      date: formatPrintDate(invoice.invoice_date),
      dueDate: formatPrintDate(invoice.due_date),
      placeOfSupply: invoice.customer_state,
      reverseCharge: "No",
      reference: invoice.sales_order_number ?? invoice.quotation_number ?? "",
    },
    customer: {
      name: invoice.customer_name,
      address: invoice.billing_address ?? "",
      gstin: invoice.customer_gstin ?? "",
      state: invoice.customer_state,
      stateCode: "",
      phone: "",
    },
    taxMode: Number(invoice.igst) > 0 ? "inter" : "intra",
    items: (items ?? []).map((item) => ({
      description: item.description,
      hsn: "",
      qty: Number(item.quantity),
      rate: Number(item.rate),
      discount: Number(item.discount_amount),
      gstRate: Number(item.gst_percentage),
    })),
    otherCharges: 0,
    roundOff: 0,
    amountInWords: "",
    bank: {
      name: "",
      accountName: company.name,
      accountNumber: "",
      ifsc: "",
      branch: "",
    },
    terms,
    deliveryTerms: invoice.delivery_terms ?? "",
  };
  const html = applyPrintTemplateData(templateHtml, "INVOICE", invoiceData);

  return (
    <PrintTemplateViewer
      backHref={`/dashboard/invoice-list/${invoice.id}`}
      html={html}
      autoPrint={query.print === "1"}
      title="Invoice print preview"
      printLabel="Print Invoice"
    />
  );
}
