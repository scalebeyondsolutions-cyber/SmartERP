import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;
const QUERY_SIZE = 1000;

type OutstandingCustomer = { id: string; name: string; balance: number; invoices: number };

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
  const outstandingByCustomer = new Map<string, OutstandingCustomer>();
  let start = 0;
  while (true) {
    const { data, error } = await supabase.from("invoices")
      .select("customer_id, customer_name, balance_amount")
      .eq("company_id", profile.company_id)
      .gt("balance_amount", 0)
      .neq("status", "Draft")
      .order("customer_name")
      .range(start, start + QUERY_SIZE - 1);
    throwIfSupabaseError(error, "Outstanding invoice list");
    for (const invoice of data ?? []) {
      const current = outstandingByCustomer.get(invoice.customer_id) ?? {
        id: invoice.customer_id,
        name: invoice.customer_name,
        balance: 0,
        invoices: 0,
      };
      current.balance += Number(invoice.balance_amount);
      current.invoices += 1;
      outstandingByCustomer.set(invoice.customer_id, current);
    }
    if (!data || data.length < QUERY_SIZE) break;
    start += QUERY_SIZE;
  }
  const customers = [...outstandingByCustomer.values()].sort((first, second) => first.name.localeCompare(second.name));
  const pageCount = Math.max(1, Math.ceil(customers.length / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const pageCustomers = customers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Outstanding Payments"
        description="Review each client’s combined balance and open their pending invoices."
        action={{ href: "/dashboard/payment-collection", label: "Collect Payment" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Client Name</th><th>Balance Amount</th><th>Pending Invoices</th><th>Details</th></tr></thead>
            <tbody>
              {pageCustomers.map((customer) => (
                <tr key={customer.id}>
                  <td>{customer.name}</td>
                  <td>INR {customer.balance.toFixed(2)}</td>
                  <td>{customer.invoices}</td>
                  <td><Link className="table-action" href={`/dashboard/outstanding-payments/${customer.id}`}>View Invoices</Link></td>
                </tr>
              ))}
              {!customers.length && <tr><td className="admin-empty-cell" colSpan={4}>No outstanding payments.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query="" path="/dashboard/outstanding-payments" />
      </section>
    </div>
  );
}
