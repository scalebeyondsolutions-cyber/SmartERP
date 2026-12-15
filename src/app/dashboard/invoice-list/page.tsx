import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { crmRecordNumber } from "@/lib/crm-options";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function InvoiceListPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/invoice-list");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const query = (params.q ?? "").trim().replace(/[^a-zA-Z0-9._ -]/g, "");
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createSupabaseServerClient();
  let request = supabase.from("invoices")
    .select("id, invoice_number, sales_order_number, customer_name, invoice_date, due_date, grand_total, paid_amount, balance_amount, status", { count: "exact" })
    .eq("company_id", profile.company_id)
    .order("invoice_date", { ascending: false });
  if (query) request = request.or(`invoice_number.ilike.%${query}%,customer_name.ilike.%${query}%`);
  const { data: invoices, count, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Invoice list");
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  return (
    <div className="dashboard-content">
      <PageHeader
        title="Invoice List"
        description="Review invoices, balances, and payment status."
        action={{ href: "/dashboard/generate-invoice?new=1", label: "Add Invoice" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/invoice-list">
          <label htmlFor="invoice-search">Search invoices</label>
          <input id="invoice-search" name="q" defaultValue={params.q ?? ""} placeholder="Invoice number or customer" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Invoice ID</th><th>Invoice Number</th><th>Order</th><th>Customer</th><th>Invoice Date</th><th>Due Date</th><th>Grand Total</th><th>Paid</th><th>Balance</th><th>Payment</th><th>Print</th><th>View</th></tr>
            </thead>
            <tbody>
              {(invoices ?? []).map((invoice) => (
                <tr key={invoice.id}>
                  <td>{crmRecordNumber("INV", invoice.id)}</td>
                  <td>{invoice.invoice_number}</td>
                  <td>{invoice.sales_order_number ?? "—"}</td>
                  <td>{invoice.customer_name}</td>
                  <td>{invoice.invoice_date}</td>
                  <td>{invoice.due_date}</td>
                  <td>INR {Number(invoice.grand_total).toFixed(2)}</td>
                  <td>INR {Number(invoice.paid_amount).toFixed(2)}</td>
                  <td>INR {Number(invoice.balance_amount).toFixed(2)}</td>
                  <td>
                    {invoice.status === "Draft"
                      ? <span className="table-action" title="Issue the invoice before collecting payment">Issue first</span>
                      : invoice.balance_amount > 0
                        ? <Link className="table-action" href={`/dashboard/payment-collection?invoice_id=${invoice.id}`}>Payment</Link>
                        : <span className="table-action">Paid</span>}
                  </td>
                  <td><Link className="table-action" href={`/dashboard/invoice-list/${invoice.id}/print?print=1`}>Print</Link></td>
                  <td><Link className="table-action" href={`/dashboard/invoice-list/${invoice.id}`}>View</Link></td>
                </tr>
              ))}
              {!invoices?.length && <tr><td className="admin-empty-cell" colSpan={12}>No invoices found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query={query} path="/dashboard/invoice-list" />
      </section>
    </div>
  );
}
