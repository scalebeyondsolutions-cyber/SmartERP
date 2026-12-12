import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { getInvoiceDisplayStatus } from "@/lib/invoice-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function OutstandingPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/outstanding-payments");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createSupabaseServerClient();
  const { data: invoices, count, error } = await supabase.from("invoices")
    .select("id, invoice_number, customer_name, invoice_date, due_date, grand_total, paid_amount, balance_amount, status", { count: "exact" })
    .eq("company_id", profile.company_id)
    .gt("balance_amount", 0)
    .neq("status", "Draft")
    .order("due_date")
    .range((requestedPage - 1) * PAGE_SIZE, requestedPage * PAGE_SIZE - 1);
  throwIfSupabaseError(error, "Outstanding invoice list");
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Outstanding Payments"
        description="Track unpaid and partially paid invoices, including overdue balances."
        action={{ href: "/dashboard/payment-collection", label: "Collect Payment" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Invoice Number</th><th>Customer</th><th>Invoice Date</th><th>Due Date</th><th>Grand Total</th><th>Paid Amount</th><th>Outstanding</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {(invoices ?? []).map((invoice) => (
                <tr key={invoice.id}>
                  <td>{invoice.invoice_number}</td><td>{invoice.customer_name}</td>
                  <td>{invoice.invoice_date}</td><td>{invoice.due_date}</td>
                  <td>INR {Number(invoice.grand_total).toFixed(2)}</td>
                  <td>INR {Number(invoice.paid_amount).toFixed(2)}</td>
                  <td>INR {Number(invoice.balance_amount).toFixed(2)}</td>
                  <td><span className="status-pill">{getInvoiceDisplayStatus(invoice, today)}</span></td>
                  <td><Link className="table-action" href={`/dashboard/payment-collection?invoice_id=${invoice.id}`}>Collect</Link></td>
                </tr>
              ))}
              {!invoices?.length && <tr><td className="admin-empty-cell" colSpan={9}>No outstanding payments.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query="" path="/dashboard/outstanding-payments" />
      </section>
    </div>
  );
}
