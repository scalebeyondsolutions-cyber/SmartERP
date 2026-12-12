import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function ProductsServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/products-services");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const query = (params.q ?? "").trim().replace(/[%_,()\\]/g, "");
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createSupabaseServerClient();
  let request = supabase.from("products_services")
    .select("id, name, code, unit, rate, gst_percentage, is_active", { count: "exact" })
    .eq("company_id", profile.company_id)
    .order("name");
  if (query) request = request.or(`name.ilike.%${query}%,code.ilike.%${query}%`);
  const { data: products, count, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Product and service list");
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Products / Services"
        description="Maintain the company catalog and default quotation rates."
        action={profile.role === "company_admin" ? { href: "/dashboard/products-services/new", label: "Add Product / Service" } : undefined}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/products-services">
          <label htmlFor="product-search">Search catalog</label>
          <input id="product-search" name="q" defaultValue={params.q ?? ""} placeholder="Search name or code" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Name</th><th>Code</th><th>Unit</th><th>Rate (INR)</th><th>GST</th><th>Status</th><th>Edit</th></tr></thead>
            <tbody>
              {(products ?? []).map((product) => (
                <tr key={product.id}>
                  <td>{product.name}</td>
                  <td>{product.code}</td>
                  <td>{product.unit}</td>
                  <td>{Number(product.rate).toFixed(2)}</td>
                  <td>{Number(product.gst_percentage).toFixed(2)}%</td>
                  <td><span className={`status-pill${product.is_active ? " is-active" : ""}`}>{product.is_active ? "Active" : "Inactive"}</span></td>
                  <td>{profile.role === "company_admin" ? <Link className="table-action" href={`/dashboard/products-services/${product.id}`}>Edit</Link> : "—"}</td>
                </tr>
              ))}
              {!products?.length && <tr><td className="admin-empty-cell" colSpan={7}>No products or services found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query={query} path="/dashboard/products-services" />
      </section>
    </div>
  );
}
