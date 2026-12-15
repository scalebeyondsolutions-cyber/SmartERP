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

export default async function PaymentReceiptPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ paymentId: string }>;
  searchParams: Promise<{ print?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/payment-collection");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [{ paymentId }, query, supabase] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);
  const [{ data: payment, error: paymentError }, { data: company, error: companyError }] = await Promise.all([
    supabase.from("invoice_payments")
      .select("id, invoice_id, payment_date, payment_amount, payment_mode, transaction_reference, remarks, created_at")
      .eq("id", paymentId)
      .eq("company_id", profile.company_id)
      .maybeSingle(),
    supabase.from("companies")
      .select("name, address_line_1, address_line_2, location, district, state, pincode, mobile_no, email, gst")
      .eq("id", profile.company_id)
      .maybeSingle(),
  ]);
  throwIfSupabaseError(paymentError, "Payment receipt details");
  throwIfSupabaseError(companyError, "Payment receipt company details");
  if (!payment) notFound();
  if (!company) throw new Error("Your company details could not be loaded.");

  const [{ data: invoice, error: invoiceError }, { data: invoicePayments, error: invoicePaymentsError }, templateHtml] = await Promise.all([
    supabase.from("invoices")
      .select("id, invoice_number, customer_name, customer_gstin, customer_state, billing_address, grand_total")
      .eq("id", payment.invoice_id)
      .eq("company_id", profile.company_id)
      .maybeSingle(),
    supabase.from("invoice_payments")
      .select("payment_date, payment_amount, created_at")
      .eq("invoice_id", payment.invoice_id)
      .eq("company_id", profile.company_id)
      .order("payment_date")
      .order("created_at"),
    getCompanyPrintTemplate(supabase, profile.company_id, "payment_receipt"),
  ]);
  throwIfSupabaseError(invoiceError, "Payment receipt invoice");
  throwIfSupabaseError(invoicePaymentsError, "Payment receipt history");
  if (!invoice) notFound();

  const paymentAmount = Number(payment.payment_amount);
  const previousPayment = (invoicePayments ?? [])
    .filter((entry) => entry.payment_date < payment.payment_date
      || (entry.payment_date === payment.payment_date && entry.created_at < payment.created_at))
    .reduce((total, entry) => total + Number(entry.payment_amount), 0);
  const invoiceData = {
    company: {
      name: company.name,
      address: companyAddress(company),
      phone: company.mobile_no ?? "",
      email: company.email ?? "",
      gstin: company.gst ?? "",
    },
    receipt: {
      number: crmRecordNumber("RCT", payment.id),
      date: formatPrintDate(payment.payment_date),
      paymentMode: payment.payment_mode,
      transactionReference: payment.transaction_reference ?? "",
      invoiceNumber: invoice.invoice_number,
      amount: paymentAmount.toFixed(2),
      invoiceTotal: Number(invoice.grand_total).toFixed(2),
      previousPayment: previousPayment.toFixed(2),
      balanceDue: Math.max(0, Number(invoice.grand_total) - previousPayment - paymentAmount).toFixed(2),
      notes: payment.remarks ?? "Thank you for your payment.",
    },
    customer: {
      name: invoice.customer_name,
      address: invoice.billing_address ?? "",
      gstin: invoice.customer_gstin ?? "",
    },
  };
  const html = applyPrintTemplateData(templateHtml, "PAYMENT_RECEIPT", invoiceData);

  return (
    <PrintTemplateViewer
      backHref="/dashboard/payment-collection"
      html={html}
      autoPrint={query.print === "1"}
      title="Payment receipt print preview"
      printLabel="Print Receipt"
    />
  );
}
