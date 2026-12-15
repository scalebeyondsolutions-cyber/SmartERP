import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { getInvoiceDisplayStatus } from "@/lib/invoice-options";
import { crmRecordNumber } from "@/lib/crm-options";
import { getCompanyEmployeeOptions } from "@/lib/crm-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { InvoicePaymentDialog } from "@/app/dashboard/payment-collection/invoice-payment-dialog";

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
  const { data: paymentInvoices, error: paymentInvoicesError } = invoiceIds.length
    ? await supabase.from("invoices").select("id, invoice_number")
      .eq("company_id", profile.company_id).in("id", invoiceIds)
    : { data: [], error: null };
  throwIfSupabaseError(paymentInvoicesError, "Payment invoice lookup");
  const paymentInvoiceMap = new Map((paymentInvoices ?? []).map((invoice) => [invoice.id, invoice]));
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
                  <td><InvoicePaymentDialog
                    invoice={invoice}
                    employees={employees}
                    today={today}
                    defaultReceivedBy={defaultReceivedBy}
                    autoOpen={params.invoice_id === invoice.id && !params.saved && !params.error}
                  /></td>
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
            <thead><tr><th>Receipt No</th><th>Payment Date</th><th>Invoice No</th><th>Payment Mode</th><th>Payment Amount</th><th>Print</th></tr></thead>
            <tbody>
              {(payments ?? []).map((payment) => {
                const invoice = paymentInvoiceMap.get(payment.invoice_id);
                return (
                  <tr key={payment.id}>
                    <td>{crmRecordNumber("RCT", payment.id)}</td>
                    <td>{payment.payment_date}</td>
                    <td>
                      <Link className="table-action" href={`/dashboard/invoice-list/${payment.invoice_id}`}>
                        {invoice?.invoice_number ?? "Invoice"}
                      </Link>
                    </td>
                    <td>{payment.payment_mode}</td>
                    <td>INR {Number(payment.payment_amount).toFixed(2)}</td>
                    <td><Link className="table-action" href={`/dashboard/payment-collection/${payment.id}/print?print=1`}>Print</Link></td>
                  </tr>
                );
              })}
              {!payments?.length && <tr><td className="admin-empty-cell" colSpan={6}>No payments have been recorded{params.invoice_id ? " for this invoice" : ""}.</td></tr>}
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
