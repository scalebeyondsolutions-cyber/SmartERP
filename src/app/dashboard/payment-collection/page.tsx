import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { recordInvoicePayment } from "@/app/dashboard/sales-transaction-actions";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { getInvoiceDisplayStatus, INVOICE_PAYMENT_MODES } from "@/lib/invoice-options";
import { getCompanyEmployeeOptions } from "@/lib/crm-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function PaymentCollectionPage({
  searchParams,
}: {
  searchParams: Promise<{ invoice_id?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/payment-collection");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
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
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const today = new Date().toISOString().slice(0, 10);
  const defaultReceivedBy = employees.some((employee) => employee.id === user.id)
    ? user.id
    : employees[0]?.id ?? "";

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
                      <label className="admin-field"><span>Payment Date</span><input name="payment_date" type="date" max={today} required defaultValue={today} /></label>
                      <label className="admin-field"><span>Amount (INR)</span><input name="payment_amount" type="number" min="0.01" max={Number(invoice.balance_amount)} step="0.01" required defaultValue={Number(invoice.balance_amount).toFixed(2)} /></label>
                      <label className="admin-field"><span>Payment Mode</span>
                        <select name="payment_mode" required defaultValue={INVOICE_PAYMENT_MODES[0]}>
                          {INVOICE_PAYMENT_MODES.map((mode) => <option key={mode}>{mode}</option>)}
                        </select>
                      </label>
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
    </div>
  );
}
