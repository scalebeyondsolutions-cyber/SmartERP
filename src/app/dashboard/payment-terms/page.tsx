import Link from "next/link";
import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PAGE_SIZE = 25;

export default async function PaymentTermsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/payment-terms");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const query = (params.q ?? "").trim().replace(/[%_,()\\]/g, "");
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createSupabaseServerClient();
  let request = supabase.from("payment_terms")
    .select("id, name, description, is_active", { count: "exact" })
    .eq("company_id", profile.company_id)
    .order("name");
  if (query) request = request.ilike("name", `%${query}%`);
  const { data: terms, count, error } = await request.range(
    (requestedPage - 1) * PAGE_SIZE,
    requestedPage * PAGE_SIZE - 1,
  );
  throwIfSupabaseError(error, "Payment terms list");
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Payment Terms"
        description="Manage the payment choices available when preparing a quotation."
        action={profile.role === "company_admin" ? { href: "/dashboard/payment-terms/new", label: "Add Payment Terms" } : undefined}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/payment-terms">
          <label htmlFor="payment-term-search">Search payment terms</label>
          <input id="payment-term-search" name="q" defaultValue={params.q ?? ""} placeholder="Search by name" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Name</th><th>Description</th><th>Status</th><th>Edit</th></tr></thead>
            <tbody>
              {(terms ?? []).map((term) => (
                <tr key={term.id}>
                  <td>{term.name}</td>
                  <td>{term.description || "—"}</td>
                  <td><span className={`status-pill${term.is_active ? " is-active" : ""}`}>{term.is_active ? "Active" : "Inactive"}</span></td>
                  <td>{profile.role === "company_admin" ? <Link className="table-action" href={`/dashboard/payment-terms/${term.id}`}>Edit</Link> : "—"}</td>
                </tr>
              ))}
              {!terms?.length && <tr><td className="admin-empty-cell" colSpan={4}>No payment terms found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageCount={pageCount} query={query} path="/dashboard/payment-terms" />
      </section>
    </div>
  );
}
