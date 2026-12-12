import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { crmRecordNumber } from "@/lib/crm-options";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function ConfirmedOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/confirmed-orders");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const query = (params.q ?? "").trim().replace(/[^a-zA-Z0-9._ -]/g, "");
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createSupabaseServerClient();
  let request = supabase.from("sales_orders")
    .select("id, order_number, quotation_number, customer_name, project_name, sales_person_name, order_date, order_value, advance_amount, balance_amount, order_status", { count: "exact" })
    .eq("company_id", profile.company_id)
    .order("created_at", { ascending: false });
  if (query) request = request.or(`order_number.ilike.%${query}%,quotation_number.ilike.%${query}%,customer_name.ilike.%${query}%`);
  const { data: orders, count, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Confirmed sales order list");
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Confirmed Orders"
        description="Orders are created automatically when a quotation is accepted."
        action={{ href: "/dashboard/generate-invoice", label: "Generate Invoice" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/confirmed-orders">
          <label htmlFor="sales-order-search">Search sales orders</label>
          <input id="sales-order-search" name="q" defaultValue={params.q ?? ""} placeholder="Order number, quotation, or customer" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Order ID</th><th>Order Number</th><th>Quotation</th><th>Customer</th><th>Project</th><th>Sales Person</th><th>Order Date</th><th>Order Value</th><th>Advance</th><th>Balance</th><th>Status</th><th>Manage</th></tr>
            </thead>
            <tbody>
              {(orders ?? []).map((order) => (
                <tr key={order.id}>
                  <td>{crmRecordNumber("ORD", order.id)}</td>
                  <td>{order.order_number}</td>
                  <td>{order.quotation_number}</td>
                  <td>{order.customer_name}</td>
                  <td>{order.project_name}</td>
                  <td>{order.sales_person_name}</td>
                  <td>{order.order_date}</td>
                  <td>INR {Number(order.order_value).toFixed(2)}</td>
                  <td>INR {Number(order.advance_amount).toFixed(2)}</td>
                  <td>INR {Number(order.balance_amount).toFixed(2)}</td>
                  <td><span className="status-pill">{order.order_status}</span></td>
                  <td><Link className="table-action" href={`/dashboard/confirmed-orders/${order.id}`}>Manage</Link></td>
                </tr>
              ))}
              {!orders?.length && <tr><td className="admin-empty-cell" colSpan={12}>Accepted quotations will appear here as confirmed orders.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query={query} path="/dashboard/confirmed-orders" />
      </section>
    </div>
  );
}
