import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { crmRecordNumber } from "@/lib/crm-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/customers");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const query = (params.q ?? "").trim().replace(/[^a-zA-Z0-9 @._+-]/g, "");
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createSupabaseServerClient();
  let request = supabase.from("customers")
    .select("id, customer_name, company_institution_name, mobile_number, email_address, state, category_id, status, visit_date", { count: "exact" })
    .eq("company_id", profile.company_id)
    .order("created_at", { ascending: false });
  if (query) {
    request = request.or(
      `customer_name.ilike.%${query}%,company_institution_name.ilike.%${query}%,mobile_number.ilike.%${query}%,email_address.ilike.%${query}%`,
    );
  }
  const { data: customers, count, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Customer list");

  const categoryIds = [...new Set((customers ?? []).map((customer) => customer.category_id))];
  const { data: categories, error: categoriesError } = categoryIds.length
    ? await supabase.from("customer_categories").select("id, name").in("id", categoryIds)
    : { data: [], error: null };
  throwIfSupabaseError(categoriesError, "Customer category lookup");
  const categoryNames = new Map((categories ?? []).map((category) => [category.id, category.name]));
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Customers"
        description="Browse customers registered by your company."
        action={{ href: "/dashboard/add-customer", label: "Add Customer" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/customers">
          <label htmlFor="customer-search">Search customers</label>
          <input id="customer-search" name="q" defaultValue={params.q ?? ""} placeholder="Name, company, phone, or email" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Customer ID</th><th>Customer</th><th>Company / Institution</th><th>Mobile</th><th>Email</th><th>Category</th><th>State</th><th>Status</th><th>Visit Date</th><th>Lead</th></tr>
            </thead>
            <tbody>
              {(customers ?? []).map((customer) => (
                <tr key={customer.id}>
                  <td>{crmRecordNumber("CUST", customer.id)}</td>
                  <td>{customer.customer_name}</td>
                  <td>{customer.company_institution_name || "—"}</td>
                  <td>{customer.mobile_number}</td>
                  <td>{customer.email_address || "—"}</td>
                  <td>{categoryNames.get(customer.category_id) ?? "—"}</td>
                  <td>{customer.state}</td>
                  <td><span className={`status-pill${customer.status === "Active" ? " is-active" : ""}`}>{customer.status}</span></td>
                  <td>{customer.visit_date}</td>
                  <td><Link className="table-action" href={`/dashboard/add-new-lead?customerId=${encodeURIComponent(customer.id)}`}>Create Lead</Link></td>
                </tr>
              ))}
              {!customers?.length && <tr><td className="admin-empty-cell" colSpan={10}>No customers found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query={query} path="/dashboard/customers" />
      </section>
    </div>
  );
}
