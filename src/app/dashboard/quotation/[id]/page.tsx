import Link from "next/link";
import { notFound } from "next/navigation";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getQuotationFormOptions } from "@/lib/sales-data";
import { QuotationForm, type QuoteItem } from "@/app/dashboard/quotation/quotation-form";
import { QuotationPdfActions } from "@/app/dashboard/quotation/quotation-pdf-actions";

export default async function QuotationDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string; saved?: string; error?: string }>;
}) {
  const { id } = await params;
  const { user, profile } = await requireCompanyPageAccess("/dashboard/quotation");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const search = await searchParams;
  const supabase = await createSupabaseServerClient();
  const { data: quotation, error: quotationError } = await supabase.from("quotations")
    .select("*")
    .eq("id", id)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(quotationError, "Quotation details");
  if (!quotation) notFound();

  const versionQuery = supabase.from("quotation_versions")
    .select("*")
    .eq("quotation_id", quotation.id)
    .eq("company_id", profile.company_id);
  const [{ data: versions, error: versionsError }, { data: customer, error: customerError },
    { data: project, error: projectError }, { data: salesperson, error: salespersonError },
    { data: company, error: companyError }, options] = await Promise.all([
    versionQuery.order("version_number", { ascending: false }),
    supabase.from("customers").select("customer_name, company_institution_name, email_address")
      .eq("id", quotation.customer_id).eq("company_id", profile.company_id).maybeSingle(),
    supabase.from("projects").select("name")
      .eq("id", quotation.project_id).eq("company_id", profile.company_id).maybeSingle(),
    supabase.from("employees").select("name").eq("user_id", quotation.sales_person)
      .eq("company_id", profile.company_id).maybeSingle(),
    supabase.from("companies").select("name").eq("id", profile.company_id).maybeSingle(),
    getQuotationFormOptions(profile.company_id),
  ]);
  throwIfSupabaseError(versionsError, "Quotation versions");
  throwIfSupabaseError(customerError, "Quotation customer details");
  throwIfSupabaseError(projectError, "Quotation project details");
  throwIfSupabaseError(salespersonError, "Quotation salesperson details");
  throwIfSupabaseError(companyError, "Company details");

  const latestVersion = versions?.[0];
  if (!latestVersion) throw new Error("This quotation has no saved version.");
  const isHistoricalVersion = Boolean(search.version && search.version !== latestVersion.id);
  const selectedVersion = search.version
    ? versions?.find((version) => version.id === search.version)
    : latestVersion;
  if (!selectedVersion) notFound();

  const { data: versionItems, error: itemsError } = await supabase.from("quotation_items")
    .select("product_service_id, description, quantity, unit, rate, discount_type, discount_value, discount_amount, gst_percentage, taxable_amount, tax_amount, total_amount")
    .eq("version_id", selectedVersion.id)
    .eq("company_id", profile.company_id)
    .order("created_at");
  throwIfSupabaseError(itemsError, "Quotation items");
  const items: QuoteItem[] = (versionItems ?? []).map((item) => ({
    product_service_id: item.product_service_id ?? "",
    description: item.description,
    quantity: Number(item.quantity),
    unit: item.unit,
    rate: Number(item.rate),
    discount_type: item.discount_type as QuoteItem["discount_type"],
    discount_value: Number(item.discount_value),
    discount_amount: Number(item.discount_amount),
    gst_percentage: Number(item.gst_percentage),
    taxable_amount: Number(item.taxable_amount),
    tax_amount: Number(item.tax_amount),
    total_amount: Number(item.total_amount),
  }));
  const customerName = customer?.company_institution_name || customer?.customer_name || "Customer";
  let initialShareUrl: string | null = null;
  if (selectedVersion.pdf_path && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.storage.from("quotation-pdfs")
      .createSignedUrl(selectedVersion.pdf_path, 604800);
    throwIfSupabaseError(error, "Quotation PDF share link");
    initialShareUrl = data?.signedUrl ?? null;
  }

  const salesPeople = profile.role === "company_admin"
    ? options.employees
    : options.employees.filter((employee) => employee.id === user.id);
  const today = new Date().toISOString().slice(0, 10);
  const pageTitle = `${quotation.quotation_number} · Version ${selectedVersion.version_number}`;

  return (
    <div className="dashboard-content">
      <PageHeader
        title={pageTitle}
        description={isHistoricalVersion ? "Historical quotation revision (read-only)." : "Review the quotation, manage revisions, and prepare a secure PDF for sharing."}
        action={{ href: "/dashboard/quotation-history", label: "Quotation History" }}
      />
      <FormFeedback error={search.error} saved={search.saved} />
      {quotation.lead_id && (
        <div className="admin-form-actions">
          <Link className="secondary-button" href={`/dashboard/quotation/new?lead_id=${quotation.lead_id}`}>
            Create Another Quotation for This Lead
          </Link>
        </div>
      )}
      {isHistoricalVersion && (
        <div className="admin-form-actions">
          <Link className="secondary-button" href={`/dashboard/quotation/${quotation.id}`}>Return to latest version</Link>
        </div>
      )}
      {!isHistoricalVersion && (
        <QuotationForm
          quote={{
            id: quotation.id,
            quotation_number: quotation.quotation_number,
            latest_version: latestVersion.version_number,
            quotation_date: quotation.quotation_date,
            valid_until: quotation.valid_until,
            customer_id: quotation.customer_id,
            lead_id: quotation.lead_id,
            opportunity_id: quotation.opportunity_id,
            project_id: quotation.project_id,
            sales_person: quotation.sales_person,
            payment_terms_id: quotation.payment_terms_id,
            delivery_terms: quotation.delivery_terms,
            notes: quotation.notes,
            terms_conditions: quotation.terms_conditions,
            status: quotation.status,
          }}
          initialItems={items}
          customers={options.customers}
          projects={options.projects}
          leads={options.leads}
          opportunities={options.opportunities}
          products={options.products}
          paymentTerms={options.paymentTerms}
          salesPeople={salesPeople}
          today={today}
          error={search.error}
        />
      )}
      {isHistoricalVersion && (
        <section className="admin-panel">
          <h2>{customerName} · {project?.name ?? "Project"}</h2>
          <p>{selectedVersion.quotation_date} · Valid until {selectedVersion.valid_until} · {selectedVersion.status}</p>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Description</th><th>Quantity</th><th>Rate</th><th>Discount</th><th>GST</th><th>Total</th></tr></thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={`${selectedVersion.id}-${index}`}>
                    <td>{item.description}</td><td>{item.quantity} {item.unit}</td>
                    <td>INR {item.rate.toFixed(2)}</td><td>INR {(item.discount_amount ?? 0).toFixed(2)}</td>
                    <td>{item.gst_percentage}%</td><td>INR {(item.total_amount ?? 0).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="quotation-grand-total">Grand Total: INR {Number(selectedVersion.grand_total).toFixed(2)}</p>
        </section>
      )}
      <QuotationPdfActions
        versionId={selectedVersion.id}
        quotationNumber={quotation.quotation_number}
        versionNumber={selectedVersion.version_number}
        quotationDate={selectedVersion.quotation_date}
        validUntil={selectedVersion.valid_until}
        status={selectedVersion.status}
        companyName={company?.name ?? "SmartERP"}
        customerName={customerName}
        contactPerson={selectedVersion.contact_person}
        mobile={selectedVersion.mobile_number}
        email={customer?.email_address ?? null}
        billingAddress={selectedVersion.billing_address}
        projectName={project?.name ?? "Project"}
        salesPerson={salesperson?.name ?? "Sales team"}
        paymentTerms={selectedVersion.payment_terms_name}
        deliveryTerms={selectedVersion.delivery_terms}
        notes={selectedVersion.notes}
        termsConditions={selectedVersion.terms_conditions}
        items={items}
        totals={{
          subtotal: Number(selectedVersion.subtotal),
          discount: Number(selectedVersion.discount_amount),
          taxable: Number(selectedVersion.taxable_amount),
          gst: Number(selectedVersion.gst_amount),
          grand: Number(selectedVersion.grand_total),
        }}
        initialShareUrl={initialShareUrl}
      />
      <section className="admin-panel">
        <h2>Version History</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Version</th><th>Date</th><th>Status</th><th>Total</th><th>Created</th><th>View</th></tr></thead>
            <tbody>
              {(versions ?? []).map((version) => (
                <tr key={version.id}>
                  <td>Version {version.version_number}</td><td>{version.quotation_date}</td>
                  <td><span className="status-pill">{version.status}</span></td>
                  <td>INR {Number(version.grand_total).toFixed(2)}</td>
                  <td>{new Date(version.created_at).toLocaleString()}</td>
                  <td><Link className="table-action" href={`/dashboard/quotation/${quotation.id}?version=${version.id}`}>View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
