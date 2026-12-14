import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { recordInvoicePayment } from "@/app/dashboard/sales-transaction-actions";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { getInvoiceDisplayStatus, INVOICE_PAYMENT_MODES } from "@/lib/invoice-options";
import { crmRecordNumber } from "@/lib/crm-options";
import { getCompanyEmployeeOptions } from "@/lib/crm-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function PaymentCollectionPage({
  searchParams,
}: {
  searchParams: Promise<{ invoice_id?: string; page?: string; payment_page?: string; saved?: string; error?: string }>;
}) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/payment-collection");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const requestedPaymentPage = Math.max(1, Number.parseInt(params.payment_page ?? "1", 10) || 1);
  const [supabase, employees] = await Promise.all([
    createSupabaseServerClient(),
    getCompanyEmployeeOptions(profile.company_id),
  ]);
  let request = supabase.from("invoices")
    .select("id, invoice_number, customer_id, customer_name, due_date, grand_total, paid_amount, balance_amount, status", { count: "exact" })
    .eq("company_id", profile.company_id)
    .gt("balance_amount", 0)
    .neq("status", "Draft")
    .order("due_date");
  if (params.invoice_id) request = request.eq("id", params.invoice_id);
  const { data: invoices, count, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Invoices awaiting payment");
  let paymentRequest = supabase.from("invoice_payments")
    .select("id, invoice_id, payment_date, payment_amount, payment_mode, transaction_reference, received_by, remarks", { count: "exact" })
    .eq("company_id", profile.company_id)
    .order("payment_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (params.invoice_id) paymentRequest = paymentRequest.eq("invoice_id", params.invoice_id);
  const { data: payments, count: paymentCount, error: paymentsError } = await paymentRequest
    .range((requestedPaymentPage - 1) * PAGE_SIZE, requestedPaymentPage * PAGE_SIZE - 1);
  throwIfSupabaseError(paymentsError, "Recorded invoice payments");
  const invoiceIds = [...new Set((payments ?? []).map((payment) => payment.invoice_id))];
  const paymentEmployeeIds = [...new Set((payments ?? []).map((payment) => payment.received_by))];
  const [{ data: paymentInvoices, error: paymentInvoicesError }, { data: paymentEmployees, error: paymentEmployeesError }] = await Promise.all([
    invoiceIds.length
      ? supabase.from("invoices").select("id, invoice_number, customer_name")
        .eq("company_id", profile.company_id).in("id", invoiceIds)
      : Promise.resolve({ data: [], error: null }),
    paymentEmployeeIds.length
      ? supabase.from("employees").select("user_id, name")
        .eq("company_id", profile.company_id).in("user_id", paymentEmployeeIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  throwIfSupabaseError(paymentInvoicesError, "Payment invoice lookup");
  throwIfSupabaseError(paymentEmployeesError, "Payment employee lookup");
  const paymentInvoiceMap = new Map((paymentInvoices ?? []).map((invoice) => [invoice.id, invoice]));
  const paymentEmployeeMap = new Map((paymentEmployees ?? []).map((employee) => [employee.user_id, employee.name]));
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const paymentPageCount = Math.max(1, Math.ceil((paymentCount ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const paymentPage = Math.min(requestedPaymentPage, paymentPageCount);
  const today = new Date().toISOString().slice(0, 10);
  const defaultReceivedBy = employees.some((employee) => employee.id === user.id)
    ? user.id
    : employees[0]?.id ?? "";
  function paymentPageHref(nextPage: number) {
    const search = new URLSearchParams();
    if (params.invoice_id) search.set("invoice_id", params.invoice_id);
    search.set("payment_page", String(nextPage));
    return `/dashboard/payment-collection?${search.toString()}`;
  }

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Payment Collection"
        description="Record one or more payments against an invoice; the balance and status update automatically."
        action={{ href: "/dashboard/outstanding-payments", label: "Outstanding Payments" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      {!employees.length && <p className="admin-feedback admin-feedback-error">Add an active employee before recording a payment.</p>}
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Invoice</th><th>Customer ID</th><th>Customer</th><th>Due Date</th><th>Grand Total</th><th>Paid</th><th>Balance</th><th>Status</th><th>Record Payment</th></tr></thead>
            <tbody>
              {(invoices ?? []).map((invoice) => (
                <tr key={invoice.id}>
                  <td><Link className="table-action" href={`/dashboard/invoice-list/${invoice.id}`}>{invoice.invoice_number}</Link></td>
                  <td>{invoice.customer_id}</td><td>{invoice.customer_name}</td><td>{invoice.due_date}</td>
                  <td>INR {Number(invoice.grand_total).toFixed(2)}</td>
                  <td>INR {Number(invoice.paid_amount).toFixed(2)}</td>
                  <td>INR {Number(invoice.balance_amount).toFixed(2)}</td>
                  <td><span className="status-pill">{getInvoiceDisplayStatus(invoice, today)}</span></td>
                  <td>
                    <form className="invoice-payment-form" action={recordInvoicePayment}>
                      <input type="hidden" name="invoice_id" value={invoice.id} />
                      <label className="admin-field"><span>Payment Mode</span>
                        <select name="payment_mode" required defaultValue={INVOICE_PAYMENT_MODES[0]}>
                          {INVOICE_PAYMENT_MODES.map((mode) => <option key={mode}>{mode}</option>)}
                        </select>
                      </label>
                      <label className="admin-field"><span>Amount (INR)</span><input name="payment_amount" type="number" min="0.01" max={Number(invoice.balance_amount)} step="0.01" required defaultValue={Number(invoice.balance_amount).toFixed(2)} /></label>
                      <label className="admin-field"><span>Payment Date</span><input name="payment_date" type="date" max={today} required defaultValue={today} /></label>
                      <label className="admin-field"><span>Received By</span>
                        <select name="received_by" required defaultValue={defaultReceivedBy}>
                          {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
                        </select>
                      </label>
                      <label className="admin-field"><span>Transaction Reference</span><input name="transaction_reference" maxLength={150} /></label>
                      <label className="admin-field"><span>Remarks</span><input name="remarks" maxLength={500} /></label>
                      <button className="primary-button" type="submit" disabled={!employees.length}>Record Payment</button>
                    </form>
                  </td>
                </tr>
              ))}
              {!invoices?.length && <tr><td className="admin-empty-cell" colSpan={9}>No invoices are awaiting payment.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query="" path="/dashboard/payment-collection" />
      </section>
      <section className="admin-panel">
        <h2>{params.invoice_id ? "Payments for This Invoice" : "Recorded Payments"}</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Payment ID</th><th>Invoice</th><th>Customer</th><th>Payment Date</th><th>Amount</th><th>Mode</th><th>Transaction Reference</th><th>Received By</th><th>Remarks</th></tr>
            </thead>
            <tbody>
              {(payments ?? []).map((payment) => {
                const invoice = paymentInvoiceMap.get(payment.invoice_id);
                return (
                  <tr key={payment.id}>
                    <td>{crmRecordNumber("PAY", payment.id)}</td>
                    <td>
                      <Link className="table-action" href={`/dashboard/invoice-list/${payment.invoice_id}`}>
                        {invoice?.invoice_number ?? "Invoice"}
                      </Link>
                    </td>
                    <td>{invoice?.customer_name ?? "—"}</td>
                    <td>{payment.payment_date}</td>
                    <td>INR {Number(payment.payment_amount).toFixed(2)}</td>
                    <td>{payment.payment_mode}</td>
                    <td>{payment.transaction_reference ?? "—"}</td>
                    <td>{paymentEmployeeMap.get(payment.received_by) ?? "—"}</td>
                    <td>{payment.remarks ?? "—"}</td>
                  </tr>
                );
              })}
              {!payments?.length && <tr><td className="admin-empty-cell" colSpan={9}>No payments have been recorded{params.invoice_id ? " for this invoice" : ""}.</td></tr>}
            </tbody>
          </table>
        </div>
        {paymentPageCount > 1 && (
          <nav className="admin-pagination" aria-label="Payment history pagination">
            <span>Page {paymentPage} of {paymentPageCount}</span>
            <div>
              {paymentPage > 1 && <Link href={paymentPageHref(paymentPage - 1)}>Previous</Link>}
              {paymentPage < paymentPageCount && <Link href={paymentPageHref(paymentPage + 1)}>Next</Link>}
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}
