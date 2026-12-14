import { PageHeader } from "@/components/admin-ui";
import { QuotationForm } from "@/app/dashboard/quotation/quotation-form";
import { requireCompanyPageAccess } from "@/lib/admin-auth";
import { getQuotationFormOptions } from "@/lib/sales-data";

export default async function NewQuotationPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; lead_id?: string }>;
}) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/quotation");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [options, query] = await Promise.all([
    getQuotationFormOptions(profile.company_id),
    searchParams,
  ]);
  const salesPeople = profile.role === "company_admin"
    ? options.employees
    : options.employees.filter((employee) => employee.id === user.id);
  const selectedLead = options.leads.find((lead) => lead.id === query.lead_id);
  const selectedOpportunity = options.opportunities.find((opportunity) => opportunity.lead_id === selectedLead?.id);
  const today = new Date().toISOString().slice(0, 10);
  const validUntil = new Date(`${today}T00:00:00.000Z`);
  validUntil.setUTCDate(validUntil.getUTCDate() + 30);

  return (
    <div className="dashboard-content">
      <PageHeader title="Create Quotation" description="Prepare a multi-item quotation; totals are calculated and validated by the server." />
      <QuotationForm
        quote={{
          quotation_date: today,
          valid_until: validUntil.toISOString().slice(0, 10),
          status: "Draft",
          sales_person: salesPeople[0]?.id,
          lead_id: selectedLead?.id,
          opportunity_id: selectedOpportunity?.id,
          customer_id: selectedLead?.customer_id,
          project_id: selectedLead?.project_id,
        }}
        customers={options.customers}
        projects={options.projects}
        leads={options.leads}
        opportunities={options.opportunities}
        products={options.products}
        paymentTerms={options.paymentTerms}
        salesPeople={salesPeople}
        today={today}
        error={query.error}
      />
    </div>
  );
}
