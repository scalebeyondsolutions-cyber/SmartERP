import { FormFeedback, PageHeader, Pagination } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generateInvoice } from "@/app/dashboard/sales-transaction-actions";
import { InvoiceForm, type InvoiceFormItem } from "@/app/dashboard/invoice-list/invoice-form";
import { getQuotationFormOptions } from "@/lib/sales-data";
import Link from "next/link";

const PAGE_SIZE = 25;

export default async function GenerateInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; order_id?: string; quotation_id?: string; page?: string; saved?: string; error?: string }>;
}) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/generate-invoice");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const params = await searchParams;
  const invoiceOptions = params.new === "1" || params.quotation_id
    ? await getQuotationFormOptions(profile.company_id)
    : null;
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
  const quotationResult = params.quotation_id
    ? await supabase.from("quotations")
      .select("id, quotation_number, quotation_date, customer_id, project_id, grand_total, status")
      .eq("id", params.quotation_id)
      .eq("company_id", profile.company_id)
      .maybeSingle()
    : { data: null, error: null };
  const quotationVersionResult = quotationResult.data
    ? await supabase.from("quotation_versions")
      .select("id, customer_id, project_id, sales_person, payment_terms_id")
      .eq("quotation_id", quotationResult.data.id)
      .eq("company_id", profile.company_id)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle()
    : { data: null, error: null };
  const quotationItemsResult = quotationVersionResult.data
    ? await supabase.from("quotation_items")
      .select("product_service_id, description, quantity, unit, rate, discount_type, discount_value, gst_percentage")
      .eq("version_id", quotationVersionResult.data.id)
      .eq("company_id", profile.company_id)
      .order("created_at")
    : { data: [], error: null };
  const existingInvoiceResult = quotationResult.data
    ? await supabase.from("invoices")
        .select("id, invoice_number")
        .eq("quotation_id", quotationResult.data.id)
        .eq("company_id", profile.company_id)
        .maybeSingle()
    : { data: null, error: null };
  throwIfSupabaseError(quotationResult.error, "Quotation for invoice");
  throwIfSupabaseError(quotationVersionResult.error, "Quotation version for invoice");
  throwIfSupabaseError(quotationItemsResult.error, "Quotation items for invoice");
  throwIfSupabaseError(existingInvoiceResult.error, "Existing quotation invoice lookup");
  const order = orders?.[0];
  const quotation = quotationResult.data;
  const quotationVersion = quotationVersionResult.data;
  const generationTarget = order
    ? {
      kind: "order" as const,
      orderId: order.id,
      quotationId: null,
      orderNumber: order.order_number,
      quotationNumber: order.quotation_number,
      customerName: order.customer_name,
      customerState: order.customer_state,
      projectName: order.project_name,
      orderValue: Number(order.order_value),
      advanceAmount: Number(order.advance_amount),
    }
    : null;
  const initialQuotationItems: InvoiceFormItem[] = (quotationItemsResult.data ?? []).map((item) => ({
    product_service_id: item.product_service_id ?? "",
    description: item.description,
    quantity: Number(item.quantity),
    unit: item.unit,
    rate: Number(item.rate),
    discount_type: item.discount_type as InvoiceFormItem["discount_type"],
    discount_value: Number(item.discount_value),
    gst_percentage: Number(item.gst_percentage),
  }));
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const today = new Date().toISOString().slice(0, 10);
  const defaultDueDate = new Date(`${today}T00:00:00.000Z`);
  defaultDueDate.setUTCDate(defaultDueDate.getUTCDate() + 30);

  return (
    <div className="dashboard-content">
      <PageHeader
        title={params.new === "1" ? "Add Invoice" : "Generate Invoice"}
        description={params.new === "1"
          ? "Create and issue an invoice directly, then collect payment from the invoice list."
          : params.quotation_id
            ? "Review quotation details and edit the prefilled invoice information before saving."
            : "Review order details, edit invoice dates and customer tax information, then generate the invoice."}
        action={{ href: "/dashboard/invoice-list", label: "Invoice List" }}
      />
      <FormFeedback error={params.error} saved={params.saved} />
      {params.new === "1" && invoiceOptions ? (
        <section className="admin-panel">
          <InvoiceForm
            customers={invoiceOptions.customers}
            projects={invoiceOptions.projects}
            products={invoiceOptions.products}
            paymentTerms={invoiceOptions.paymentTerms}
            salesPeople={profile.role === "company_admin"
              ? invoiceOptions.employees
              : invoiceOptions.employees.filter((employee) => employee.id === user.id)}
            today={today}
            defaultDueDate={defaultDueDate.toISOString().slice(0, 10)}
            error={params.error}
          />
        </section>
      ) : params.quotation_id && invoiceOptions && quotation && quotationVersion && !existingInvoiceResult.data ? (
        <section className="admin-panel">
          <div className="invoice-order-summary">
            <p><strong>{quotation.quotation_number}</strong> · {quotation.status}</p>
            <p>Customer, project, salesperson, payment terms, and invoice items are prefilled from this quotation. You can edit invoice details before saving.</p>
          </div>
          <InvoiceForm
            customers={invoiceOptions.customers}
            projects={invoiceOptions.projects}
            products={invoiceOptions.products}
            paymentTerms={invoiceOptions.paymentTerms}
            salesPeople={profile.role === "company_admin"
              ? invoiceOptions.employees
              : invoiceOptions.employees.filter((employee) => employee.id === user.id)}
            today={today}
            defaultDueDate={defaultDueDate.toISOString().slice(0, 10)}
            initialValues={{
              customer_id: quotationVersion.customer_id,
              project_id: quotationVersion.project_id,
              sales_person: quotationVersion.sales_person,
              payment_terms_id: quotationVersion.payment_terms_id,
            }}
            initialItems={initialQuotationItems}
            quotationId={quotation.id}
            quotationVersionId={quotationVersion.id}
            error={params.error}
          />
        </section>
      ) : (
      <>
      {params.quotation_id && existingInvoiceResult.data && (
        <p className="admin-feedback">
          This quotation already has an invoice.{" "}
          <Link className="table-action" href={`/dashboard/invoice-list/${existingInvoiceResult.data.id}`}>
            View {existingInvoiceResult.data.invoice_number}
          </Link>
        </p>
      )}
      {params.quotation_id && !existingInvoiceResult.data && (!quotation || !quotationVersion || !initialQuotationItems.length) && (
        <p className="admin-feedback admin-feedback-error">
          The quotation or its saved version/items could not be loaded from your company.
        </p>
      )}
      {params.order_id && !generationTarget && (
        <p className="admin-feedback admin-feedback-error">
          This order is unavailable for invoicing. It may already have an invoice or may not belong to your company.
        </p>
      )}
      <section className="admin-panel">
        {params.order_id && generationTarget ? (
          <div className="invoice-generation-layout">
            <section className="invoice-generation-order">
              <h2>Confirmed Order</h2>
              <dl className="invoice-order-summary">
                <div><dt>Order</dt><dd>{generationTarget.orderNumber}</dd></div>
                <div><dt>Quotation</dt><dd>{generationTarget.quotationNumber}</dd></div>
                <div><dt>Customer</dt><dd>{generationTarget.customerName}</dd></div>
                <div><dt>Customer State</dt><dd>{generationTarget.customerState}</dd></div>
                <div><dt>Project</dt><dd>{generationTarget.projectName}</dd></div>
                <div><dt>Order Value</dt><dd>INR {generationTarget.orderValue.toFixed(2)}</dd></div>
                <div><dt>Advance</dt><dd>INR {generationTarget.advanceAmount.toFixed(2)}</dd></div>
              </dl>
            </section>
            <form className="admin-form" action={generateInvoice}>
              <input type="hidden" name="sales_order_id" value={generationTarget.orderId} />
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
              <div className="admin-form-grid">
                <label className="admin-field">
                  <span>Delivery Terms</span>
                  <textarea className="admin-textarea" name="delivery_terms" rows={3} maxLength={5000} />
                </label>
                <label className="admin-field">
                  <span>Terms &amp; Conditions</span>
                  <textarea className="admin-textarea" name="terms_conditions" rows={3} maxLength={5000} />
                </label>
              </div>
              <div className="admin-form-actions">
                <button className="primary-button" type="submit">Generate Invoice</button>
                <Link className="secondary-button" href="/dashboard/invoice-list">Cancel</Link>
              </div>
            </form>
          </div>
        ) : !params.order_id && !params.quotation_id ? (
        <>
        <div className="admin-form-actions">
          <Link className="secondary-button" href="/dashboard/quotation">Choose a Quotation to Invoice</Link>
        </div>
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
        </>
        ) : null}
        {!params.order_id && !params.quotation_id && <Pagination page={page} pageCount={pageCount} query="" path="/dashboard/generate-invoice" />}
      </section>
      </>
      )}
    </div>
  );
}
