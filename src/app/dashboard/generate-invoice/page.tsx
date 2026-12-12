import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generateInvoice } from "@/app/dashboard/sales-transaction-actions";

const PAGE_SIZE = 25;

export default async function GenerateInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ order_id?: string; page?: string; saved?: string; error?: string }>;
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
  const { data: orders, count, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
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
        description="Generate one invoice from an accepted quotation's confirmed order."
        action={{ href: "/dashboard/invoice-list", label: "Invoice List" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Order</th><th>Quotation</th><th>Customer</th><th>Customer State</th><th>Project</th><th>Order Value</th><th>Advance</th><th>Invoice Details</th></tr>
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
                  <td>
                    <form className="invoice-generate-form" action={generateInvoice}>
                      <input type="hidden" name="sales_order_id" value={order.id} />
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
                      <button className="primary-button" type="submit">Generate</button>
                    </form>
                  </td>
                </tr>
              ))}
              {!orders?.length && <tr><td className="admin-empty-cell" colSpan={8}>There are no confirmed orders available for invoicing.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query="" path="/dashboard/generate-invoice" />
      </section>
    </div>
  );
}
