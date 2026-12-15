import Link from "next/link";
import { notFound } from "next/navigation";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { crmRecordNumber } from "@/lib/crm-options";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { getInvoiceDisplayStatus } from "@/lib/invoice-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { issueInvoice } from "@/app/dashboard/sales-transaction-actions";
import { PrintInvoiceButton } from "@/app/dashboard/invoice-list/print-invoice-button";

export default async function InvoiceDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { id } = await params;
  const { profile } = await requireCompanyPageAccess("/dashboard/invoice-list");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [query, supabase] = await Promise.all([searchParams, createSupabaseServerClient()]);
  const { data: invoice, error } = await supabase.from("invoices")
    .select("*")
    .eq("id", id)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(error, "Invoice details");
  if (!invoice) notFound();

  const [{ data: items, error: itemError }, { data: payments, error: paymentError }] = await Promise.all([
    supabase.from("invoice_items")
      .select("description, quantity, unit, rate, discount_amount, gst_percentage, taxable_amount, cgst, sgst, igst, total_amount")
      .eq("invoice_id", invoice.id)
      .eq("company_id", profile.company_id)
      .order("created_at"),
    supabase.from("invoice_payments")
      .select("id, payment_date, payment_amount, payment_mode, transaction_reference, received_by, remarks")
      .eq("invoice_id", invoice.id)
      .eq("company_id", profile.company_id)
      .order("payment_date", { ascending: false }),
  ]);
  throwIfSupabaseError(itemError, "Invoice item list");
  throwIfSupabaseError(paymentError, "Invoice payment history");
  const employeeIds = [...new Set((payments ?? []).map((payment) => payment.received_by))];
  const { data: employees, error: employeesError } = employeeIds.length
    ? await supabase.from("employees").select("user_id, name")
      .eq("company_id", profile.company_id).in("user_id", employeeIds)
    : { data: [], error: null };
  throwIfSupabaseError(employeesError, "Invoice payment employee lookup");
  const employeeNames = new Map((employees ?? []).map((employee) => [employee.user_id, employee.name]));
  const today = new Date().toISOString().slice(0, 10);
  const status = getInvoiceDisplayStatus(invoice, today);
  const headerAction = invoice.status === "Draft"
    ? { href: "/dashboard/invoice-list", label: "Invoice List" }
    : invoice.balance_amount > 0
      ? { href: `/dashboard/payment-collection?invoice_id=${invoice.id}`, label: "Collect Payment" }
      : { href: "/dashboard/invoice-list", label: "Invoice List" };

  return (
    <div className="dashboard-content">
      <PageHeader
        title={invoice.invoice_number}
        description={`${invoice.customer_name} · ${invoice.invoice_date} · ${status}`}
        action={headerAction}
      />
      <FormFeedback error={query.error} saved={query.saved} />
      <div className="invoice-print-document">
      <section className="admin-panel">
        <div className="admin-form-grid">
          <label className="admin-field"><span>Invoice ID</span><input readOnly value={crmRecordNumber("INV", invoice.id)} /></label>
          <label className="admin-field"><span>Invoice Number</span><input readOnly value={invoice.invoice_number} /></label>
          <label className="admin-field"><span>Order ID</span><input readOnly value={invoice.sales_order_number ?? "—"} /></label>
          <label className="admin-field"><span>Quotation ID</span><input readOnly value={invoice.quotation_number ?? "—"} /></label>
          <label className="admin-field"><span>Customer ID</span><input readOnly value={invoice.customer_id} /></label>
          <label className="admin-field"><span>Customer</span><input readOnly value={invoice.customer_name} /></label>
          <label className="admin-field"><span>Customer GSTIN</span><input readOnly value={invoice.customer_gstin ?? "—"} /></label>
          <label className="admin-field"><span>Invoice Date</span><input readOnly value={invoice.invoice_date} /></label>
          <label className="admin-field"><span>Due Date</span><input readOnly value={invoice.due_date} /></label>
          <label className="admin-field"><span>Customer State</span><input readOnly value={invoice.customer_state} /></label>
          <label className="admin-field"><span>Payment Terms</span><input readOnly value={invoice.payment_terms} /></label>
        </div>
        <label className="admin-field">
          <span>Billing Address</span>
          <textarea className="admin-textarea" rows={2} readOnly value={invoice.billing_address ?? ""} />
        </label>
        <div className="admin-form-grid">
          <label className="admin-field">
            <span>Delivery Terms</span>
            <textarea className="admin-textarea" rows={3} readOnly value={invoice.delivery_terms ?? ""} />
          </label>
          <label className="admin-field">
            <span>Terms &amp; Conditions</span>
            <textarea className="admin-textarea" rows={3} readOnly value={invoice.terms_conditions ?? ""} />
          </label>
        </div>
      </section>
      <section className="admin-panel">
        <h2>Invoice Items</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Description</th><th>Quantity</th><th>Rate</th><th>Discount</th><th>Taxable</th><th>GST %</th><th>CGST</th><th>SGST</th><th>IGST</th><th>Total</th></tr></thead>
            <tbody>
              {(items ?? []).map((item, index) => (
                <tr key={`${invoice.id}-${index}`}>
                  <td>{item.description}</td><td>{item.quantity} {item.unit}</td>
                  <td>INR {Number(item.rate).toFixed(2)}</td><td>INR {Number(item.discount_amount).toFixed(2)}</td>
                  <td>INR {Number(item.taxable_amount).toFixed(2)}</td><td>{Number(item.gst_percentage).toFixed(2)}%</td>
                  <td>INR {Number(item.cgst).toFixed(2)}</td><td>INR {Number(item.sgst).toFixed(2)}</td>
                  <td>INR {Number(item.igst).toFixed(2)}</td><td>INR {Number(item.total_amount).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="invoice-totals">
          <p><span>Subtotal</span><strong>INR {Number(invoice.subtotal).toFixed(2)}</strong></p>
          <p><span>Discount</span><strong>INR {Number(invoice.discount_amount).toFixed(2)}</strong></p>
          <p><span>Taxable Amount</span><strong>INR {Number(invoice.taxable_amount).toFixed(2)}</strong></p>
          <p><span>CGST</span><strong>INR {Number(invoice.cgst).toFixed(2)}</strong></p>
          <p><span>SGST</span><strong>INR {Number(invoice.sgst).toFixed(2)}</strong></p>
          <p><span>IGST</span><strong>INR {Number(invoice.igst).toFixed(2)}</strong></p>
          <p><span>Grand Total</span><strong>INR {Number(invoice.grand_total).toFixed(2)}</strong></p>
          <p><span>Paid Amount</span><strong>INR {Number(invoice.paid_amount).toFixed(2)}</strong></p>
          <p><span>Balance Amount</span><strong>INR {Number(invoice.balance_amount).toFixed(2)}</strong></p>
          <p className="invoice-status-row"><span>Invoice Status</span><strong>{status}</strong></p>
        </div>
      </section>
      </div>
      <section className="admin-panel">
        <h2>Payment History</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Payment ID</th><th>Date</th><th>Amount</th><th>Mode</th><th>Transaction Reference</th><th>Received By</th><th>Remarks</th></tr></thead>
            <tbody>
              {(payments ?? []).map((payment) => (
                <tr key={payment.id}>
                  <td>{crmRecordNumber("PAY", payment.id)}</td><td>{payment.payment_date}</td>
                  <td>INR {Number(payment.payment_amount).toFixed(2)}</td><td>{payment.payment_mode}</td>
                  <td>{payment.transaction_reference ?? "—"}</td><td>{employeeNames.get(payment.received_by) ?? "—"}</td>
                  <td>{payment.remarks ?? "—"}</td>
                </tr>
              ))}
              {!payments?.length && <tr><td className="admin-empty-cell" colSpan={7}>No payments recorded.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="admin-form-actions">
          <PrintInvoiceButton invoiceId={invoice.id} />
          {invoice.status === "Draft" && (
            <form action={issueInvoice}>
              <input type="hidden" name="invoice_id" value={invoice.id} />
              <button className="primary-button" type="submit">Issue Invoice</button>
            </form>
          )}
          {invoice.status !== "Draft" && invoice.balance_amount > 0 && <Link className="primary-button" href={`/dashboard/payment-collection?invoice_id=${invoice.id}`}>Record Payment</Link>}
          <Link className="secondary-button" href="/dashboard/invoice-list">Back to Invoices</Link>
        </div>
      </section>
    </div>
  );
}
