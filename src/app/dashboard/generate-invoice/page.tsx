import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generateInvoice } from "@/app/dashboard/sales-transaction-actions";
import Link from "next/link";

const PAGE_SIZE = 25;

export default async function GenerateInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ order_id?: string; quotation_id?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/generate-invoice");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createSupabaseServerClient();
  let request = supabase.from("sales_orders_available_for_invoice")
    .select("id, order_number, quotation_number, customer_name, customer_state, project_name, order_date, order_value, advance_amount, balance_amount, order_status", { count: "exact" })
    .eq("company_id", profile.company_id)
    .neq("order_status", "Cancelled")
    .order("order_date", { ascending: false });
  if (params.order_id) request = request.eq("id", params.order_id);
  if (params.quotation_id) request = request.eq("quotation_id", params.quotation_id);
  const { data: orders, count, error } = params.order_id || params.quotation_id
    ? await request.limit(1)
    : await request.range((requestedPage - 1) * PAGE_SIZE, requestedPage * PAGE_SIZE - 1);
  throwIfSupabaseError(error, "Orders available for invoicing");
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const today = new Date().toISOString().slice(0, 10);
  const defaultDueDate = new Date(`${today}T00:00:00.000Z`);
  defaultDueDate.setUTCDate(defaultDueDate.getUTCDate() + 30);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Generate Invoice"
        description="Review order details, edit invoice dates and customer tax information, then generate the invoice."
        action={{ href: "/dashboard/invoice-list", label: "Invoice List" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      {(params.order_id || params.quotation_id) && !orders?.length && (
        <p className="admin-feedback admin-feedback-error">
          {params.quotation_id
            ? "This quotation must be accepted and have an uninvoiced confirmed order before an invoice can be generated."
            : "This order is unavailable for invoicing. It may already have an invoice or may not belong to your company."}
        </p>
      )}
      <section className="admin-panel">
        {(params.order_id || params.quotation_id) && orders?.[0] ? (
          <div className="invoice-generation-layout">
            <section className="invoice-generation-order">
              <h2>Confirmed Order</h2>
              <dl className="invoice-order-summary">
                <div><dt>Order</dt><dd>{orders[0].order_number}</dd></div>
                <div><dt>Quotation</dt><dd>{orders[0].quotation_number}</dd></div>
                <div><dt>Customer</dt><dd>{orders[0].customer_name}</dd></div>
                <div><dt>Customer State</dt><dd>{orders[0].customer_state}</dd></div>
                <div><dt>Project</dt><dd>{orders[0].project_name}</dd></div>
                <div><dt>Order Value</dt><dd>INR {Number(orders[0].order_value).toFixed(2)}</dd></div>
                <div><dt>Advance</dt><dd>INR {Number(orders[0].advance_amount).toFixed(2)}</dd></div>
              </dl>
            </section>
            <form className="admin-form" action={generateInvoice}>
              <input type="hidden" name="sales_order_id" value={orders[0].id} />
              <h2>Invoice Details</h2>
              <div className="admin-form-grid">
                <label className="admin-field">
                  <span>Customer GSTIN</span>
                  <input name="customer_gstin" maxLength={15} pattern="[A-Za-z0-9]{15}" />
                </label>
                <label className="admin-field">
                  <span>Invoice Date</span>
                  <input name="invoice_date" type="date" max={today} required defaultValue={today} />
                </label>
                <label className="admin-field">
                  <span>Due Date</span>
                  <input name="due_date" type="date" required defaultValue={defaultDueDate.toISOString().slice(0, 10)} />
                </label>
                <label className="admin-field">
                  <span>Invoice Status</span>
                  <select name="invoice_status" defaultValue="Issued">
                    <option>Draft</option>
                    <option>Issued</option>
                  </select>
                </label>
              </div>
              <div className="admin-form-actions">
                <button className="primary-button" type="submit">Generate Invoice</button>
                <Link className="secondary-button" href="/dashboard/invoice-list">Cancel</Link>
              </div>
            </form>
          </div>
        ) : !(params.order_id || params.quotation_id) ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Order</th><th>Quotation</th><th>Customer</th><th>Customer State</th><th>Project</th><th>Order Value</th><th>Advance</th><th>Action</th></tr>
            </thead>
            <tbody>
              {(orders ?? []).map((order) => (
                <tr key={order.id}>
                  <td>{order.order_number}<small className="admin-cell-subtitle">{order.order_date} · {order.order_status}</small></td>
                  <td>{order.quotation_number}</td>
                  <td>{order.customer_name}</td>
                  <td>{order.customer_state}</td>
                  <td>{order.project_name}</td>
                  <td>INR {Number(order.order_value).toFixed(2)}</td>
                  <td>INR {Number(order.advance_amount).toFixed(2)}</td>
                  <td><Link className="primary-button" href={`/dashboard/generate-invoice?order_id=${order.id}`}>Review &amp; Generate</Link></td>
                </tr>
              ))}
              {!orders?.length && <tr><td className="admin-empty-cell" colSpan={8}>There are no confirmed orders available for invoicing.</td></tr>}
            </tbody>
          </table>
        </div>
        ) : null}
        {!params.order_id && !params.quotation_id && <Pagination page={page} pageCount={pageCount} query="" path="/dashboard/generate-invoice" />}
      </section>
    </div>
  );
}
