"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCompanyPageAccess } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function feedbackPath(path: string, key: "saved" | "error", message: string) {
  const [pathname, existingQuery] = path.split("?", 2);
  const params = new URLSearchParams(existingQuery);
  params.set(key, message);
  return `${pathname}?${params.toString()}`;
}

function parseDate(raw: string, label: string, required = false) {
  if (!raw) {
    if (required) throw new Error(`${label} is required.`);
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new Error(`Enter a valid ${label}.`);
  }
  const parsed = new Date(`${raw}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) {
    throw new Error(`Enter a valid ${label}.`);
  }
  return raw;
}

export async function updateSalesOrder(formData: FormData) {
  const { profile } = await requireCompanyPageAccess("/dashboard/confirmed-orders");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const id = value(formData, "id");
  const route = `/dashboard/confirmed-orders/${id}`;
  const rawAdvance = value(formData, "advance_amount");
  const advance = Number(rawAdvance);
  let expectedDeliveryDate: string | null;
  try {
    expectedDeliveryDate = parseDate(value(formData, "expected_delivery_date"), "expected delivery date");
  } catch (error) {
    redirect(feedbackPath(route, "error", error instanceof Error ? error.message : "Check the order details."));
  }
  if (!id || !rawAdvance || !Number.isFinite(advance) || advance < 0 || advance > 999999999999.99) {
    redirect(feedbackPath(route, "error", "Enter a valid non-negative advance amount."));
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_sales_order", {
    selected_order_id: id,
    selected_advance_amount: advance,
    selected_expected_delivery_date: expectedDeliveryDate,
    selected_order_status: value(formData, "order_status"),
    selected_confirmation_notes: value(formData, "confirmation_notes") || null,
  });
  if (error) {
    console.error("SmartERP sales order update failed", { code: error.code, message: error.message });
    redirect(feedbackPath(route, "error", error.message));
  }

  revalidatePath("/dashboard/confirmed-orders");
  revalidatePath(route);
  revalidatePath("/dashboard/generate-invoice");
  redirect(feedbackPath("/dashboard/confirmed-orders", "saved", "Sales order updated."));
}

export async function generateInvoice(formData: FormData) {
  const { profile } = await requireCompanyPageAccess("/dashboard/generate-invoice");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const requestedOrderId = value(formData, "sales_order_id");
  const quotationId = value(formData, "quotation_id");
  const route = quotationId
    ? `/dashboard/generate-invoice?quotation_id=${encodeURIComponent(quotationId)}`
    : requestedOrderId
      ? `/dashboard/generate-invoice?order_id=${encodeURIComponent(requestedOrderId)}`
    : "/dashboard/generate-invoice";
  const customerGstin = value(formData, "customer_gstin").toUpperCase();
  const initialStatus = value(formData, "invoice_status");
  let invoiceDate: string | null;
  let dueDate: string | null;
  try {
    invoiceDate = parseDate(value(formData, "invoice_date"), "invoice date", true);
    dueDate = parseDate(value(formData, "due_date"), "due date", true);
  } catch (error) {
    redirect(feedbackPath(route, "error", error instanceof Error ? error.message : "Check the invoice details."));
  }
  if ((!requestedOrderId && !quotationId) || !invoiceDate || !dueDate || !["Draft", "Issued"].includes(initialStatus)) {
    redirect(feedbackPath(route, "error", "Select an order, invoice dates, and a valid initial status."));
  }
  if (customerGstin && !/^[A-Z0-9]{15}$/.test(customerGstin)) {
    redirect(feedbackPath(route, "error", "Customer GSTIN must be 15 letters or numbers."));
  }

  const supabase = await createSupabaseServerClient();
  let salesOrderId = requestedOrderId;
  if (quotationId) {
    const { data: preparedOrderId, error: prepareError } = await supabase.rpc("prepare_quotation_for_invoice", {
      selected_quotation_id: quotationId,
    });
    if (prepareError) {
      console.error("SmartERP quotation invoice preparation failed", { code: prepareError.code, message: prepareError.message });
      redirect(feedbackPath(route, "error", prepareError.message));
    }
    if (typeof preparedOrderId !== "string") {
      throw new Error("Quotation invoice preparation did not return its order ID.");
    }
    salesOrderId = preparedOrderId;
  }
  const { data: invoiceId, error } = await supabase.rpc("generate_invoice_with_terms", {
    selected_sales_order_id: salesOrderId,
    selected_invoice_date: invoiceDate,
    selected_due_date: dueDate,
    selected_initial_status: initialStatus,
    selected_customer_gstin: customerGstin || null,
    selected_delivery_terms: value(formData, "delivery_terms"),
    selected_terms_conditions: value(formData, "terms_conditions"),
  });
  if (error) {
    console.error("SmartERP invoice generation failed", { code: error.code, message: error.message });
    redirect(feedbackPath(route, "error", error.message));
  }
  if (typeof invoiceId !== "string") throw new Error("Invoice generation did not return its record ID.");

  revalidatePath("/dashboard/generate-invoice");
  revalidatePath("/dashboard/invoice-list");
  revalidatePath("/dashboard/payment-collection");
  revalidatePath("/dashboard/outstanding-payments");
  redirect(feedbackPath("/dashboard/invoice-list", "saved", "Invoice generated."));
}

export async function createDirectInvoice(formData: FormData) {
  const { profile } = await requireCompanyPageAccess("/dashboard/generate-invoice");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const quotationId = value(formData, "quotation_id");
  const quotationVersionId = value(formData, "quotation_version_id");
  const route = quotationId
    ? `/dashboard/generate-invoice?quotation_id=${encodeURIComponent(quotationId)}`
    : "/dashboard/generate-invoice?new=1";
  if (Boolean(quotationId) !== Boolean(quotationVersionId)) {
    redirect(feedbackPath(route, "error", "The quotation version could not be verified."));
  }
  let items: unknown;
  try {
    items = JSON.parse(value(formData, "items_json"));
  } catch {
    redirect(feedbackPath(route, "error", "Invoice items could not be read."));
  }
  if (!Array.isArray(items) || items.length < 1 || items.length > 100) {
    redirect(feedbackPath(route, "error", "Add between 1 and 100 invoice items."));
  }

  const payload = {
    customer_id: value(formData, "customer_id"),
    project_id: value(formData, "project_id"),
    sales_person: value(formData, "sales_person"),
    payment_terms_id: value(formData, "payment_terms_id"),
    invoice_date: value(formData, "invoice_date"),
    due_date: value(formData, "due_date"),
    customer_gstin: value(formData, "customer_gstin").toUpperCase(),
    delivery_terms: value(formData, "delivery_terms"),
    terms_conditions: value(formData, "terms_conditions"),
    items,
  };
  const supabase = await createSupabaseServerClient();
  const { data: invoiceId, error } = quotationId
    ? await supabase.rpc("create_direct_invoice_from_quotation_with_terms", {
      payload,
      selected_quotation_id: quotationId,
      selected_version_id: quotationVersionId,
    })
    : await supabase.rpc("create_direct_invoice_with_terms", { payload });
  if (error) {
    console.error("SmartERP direct invoice creation failed", { code: error.code, message: error.message });
    redirect(feedbackPath(route, "error", error.message));
  }
  if (typeof invoiceId !== "string") {
    throw new Error("Direct invoice creation did not return its record ID.");
  }

  revalidatePath("/dashboard/invoice-list");
  revalidatePath("/dashboard/payment-collection");
  revalidatePath("/dashboard/outstanding-payments");
  redirect(feedbackPath("/dashboard/invoice-list", "saved", "Invoice created and issued."));
}

export async function issueInvoice(formData: FormData) {
  const { profile } = await requireCompanyPageAccess("/dashboard/invoice-list");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const invoiceId = value(formData, "invoice_id");
  if (!invoiceId) throw new Error("Invoice ID is required.");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("issue_invoice", { selected_invoice_id: invoiceId });
  if (error) {
    console.error("SmartERP invoice issue failed", { code: error.code, message: error.message });
    redirect(feedbackPath(`/dashboard/invoice-list/${invoiceId}`, "error", error.message));
  }
  revalidatePath("/dashboard/invoice-list");
  revalidatePath(`/dashboard/invoice-list/${invoiceId}`);
  revalidatePath("/dashboard/payment-collection");
  revalidatePath("/dashboard/outstanding-payments");
  redirect(feedbackPath("/dashboard/invoice-list", "saved", "Invoice issued."));
}

export async function recordInvoicePayment(formData: FormData) {
  const invoiceId = value(formData, "invoice_id");
  const paymentCollectionRoute = invoiceId
    ? `/dashboard/payment-collection?invoice_id=${encodeURIComponent(invoiceId)}`
    : "/dashboard/payment-collection";
  const requestedReturnPath = value(formData, "return_path");
  const outstandingCustomerPath = /^\/dashboard\/outstanding-payments\/[0-9a-f-]{36}$/i.test(requestedReturnPath)
    ? requestedReturnPath
    : null;
  const route = outstandingCustomerPath ?? paymentCollectionRoute;
  const { profile } = await requireCompanyPageAccess(
    outstandingCustomerPath ? "/dashboard/outstanding-payments" : "/dashboard/payment-collection",
  );
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const rawAmount = value(formData, "payment_amount");
  const amount = Number(rawAmount);
  let paymentDate: string | null;
  try {
    paymentDate = parseDate(value(formData, "payment_date"), "payment date", true);
  } catch (error) {
    redirect(feedbackPath(route, "error", error instanceof Error ? error.message : "Check the payment details."));
  }
  if (!invoiceId || !rawAmount || !Number.isFinite(amount) || amount <= 0 || amount > 999999999999.99 || !paymentDate) {
    redirect(feedbackPath(route, "error", "Enter a valid invoice, payment date, and positive payment amount."));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("record_invoice_payment", {
    selected_invoice_id: invoiceId,
    selected_payment_date: paymentDate,
    selected_payment_amount: amount,
    selected_payment_mode: value(formData, "payment_mode"),
    selected_transaction_reference: value(formData, "transaction_reference") || null,
    selected_received_by: value(formData, "received_by"),
    selected_remarks: value(formData, "remarks") || null,
  });
  if (error) {
    console.error("SmartERP invoice payment failed", { code: error.code, message: error.message });
    redirect(feedbackPath(route, "error", error.message));
  }

  revalidatePath("/dashboard/invoice-list");
  revalidatePath(`/dashboard/invoice-list/${invoiceId}`);
  revalidatePath("/dashboard/payment-collection");
  revalidatePath("/dashboard/outstanding-payments");
  redirect(feedbackPath(route, "saved", "Payment recorded."));
}
