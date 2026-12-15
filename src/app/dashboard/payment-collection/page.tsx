import Link from "next/link";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { crmRecordNumber } from "@/lib/crm-options";
import { getCompanyEmployeeOptions } from "@/lib/crm-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { InvoicePaymentDialog } from "@/app/dashboard/payment-collection/invoice-payment-dialog";

const PAGE_SIZE = 25;
const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export default async function PaymentCollectionPage({
  searchParams,
}: {
  searchParams: Promise<{ invoice_id?: string; payment_page?: string; saved?: string; error?: string }>;
}) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/payment-collection");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const selectedInvoiceId = params.invoice_id && UUID_PATTERN.test(params.invoice_id)
    ? params.invoice_id
    : null;
  const requestedPaymentPage = Math.max(1, Number.parseInt(params.payment_page ?? "1", 10) || 1);
  const [supabase, employees] = await Promise.all([
    createSupabaseServerClient(),
    selectedInvoiceId
      ? getCompanyEmployeeOptions(profile.company_id)
      : Promise.resolve([]),
  ]);
  const { data: invoice, error: invoiceError } = selectedInvoiceId
    ? await supabase.from("invoices")
      .select("id, invoice_number, customer_name, balance_amount")
      .eq("company_id", profile.company_id)
      .eq("id", selectedInvoiceId)
      .gt("balance_amount", 0)
      .neq("status", "Draft")
      .maybeSingle()
    : { data: null, error: null };
  throwIfSupabaseError(invoiceError, "Invoice selected for payment");
  let paymentRequest = supabase.from("invoice_payments")
    .select("id, invoice_id, payment_date, payment_amount, payment_mode, transaction_reference, received_by, remarks", { count: "exact" })
    .eq("company_id", profile.company_id)
    .order("payment_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (selectedInvoiceId) paymentRequest = paymentRequest.eq("invoice_id", selectedInvoiceId);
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
  const paymentPageCount = Math.max(1, Math.ceil((paymentCount ?? 0) / PAGE_SIZE));
  const paymentPage = Math.min(requestedPaymentPage, paymentPageCount);
  const defaultReceivedBy = employees.some((employee) => employee.id === user.id)
    ? user.id
    : employees[0]?.id ?? "";
  function paymentPageHref(nextPage: number) {
    const search = new URLSearchParams();
    if (selectedInvoiceId) search.set("invoice_id", selectedInvoiceId);
    search.set("payment_page", String(nextPage));
    return `/dashboard/payment-collection?${search.toString()}`;
  }

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Payment Receipts"
        description="View recorded invoice payments and print their receipts."
      />
      <FormFeedback error={params.error} saved={params.saved} />
      {invoice && (
        <InvoicePaymentDialog
          invoice={invoice}
          employees={employees}
          today={new Date().toISOString().slice(0, 10)}
          defaultReceivedBy={defaultReceivedBy}
          hideTrigger
          autoOpen={!params.saved}
        />
      )}
      <section className="admin-panel">
        <h2>{selectedInvoiceId ? "Receipts for This Invoice" : "Payment Receipts"}</h2>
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
              {!payments?.length && <tr><td className="admin-empty-cell" colSpan={6}>No payment receipts have been recorded{selectedInvoiceId ? " for this invoice" : ""}.</td></tr>}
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
