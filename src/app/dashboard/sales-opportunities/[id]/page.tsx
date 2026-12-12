import { notFound } from "next/navigation";
import { OpportunityForm, type OpportunityRecord } from "@/app/dashboard/sales-opportunities/opportunity-form";
import { getCompanyEmployeeOptions } from "@/lib/crm-data";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function SalesOpportunityDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/sales-opportunities");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await createSupabaseServerClient();
  const { data: row, error } = await supabase.from("sales_opportunities")
    .select("id, lead_id, customer_id, project_id, opportunity_name, requirement_summary, estimated_deal_value, sales_person, assigned_date, expected_closing_date, stage, competitor_details, remarks")
    .eq("id", id)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(error, "Sales opportunity lookup");
  if (!row) notFound();

  const [{ data: customer, error: customerError }, { data: project, error: projectError }, employees] =
    await Promise.all([
      supabase.from("customers").select("customer_name, company_institution_name")
        .eq("id", row.customer_id).eq("company_id", profile.company_id).maybeSingle(),
      supabase.from("projects").select("name")
        .eq("id", row.project_id).eq("company_id", profile.company_id).maybeSingle(),
      getCompanyEmployeeOptions(profile.company_id),
    ]);
  throwIfSupabaseError(customerError, "Opportunity customer lookup");
  throwIfSupabaseError(projectError, "Opportunity project lookup");
  if (!customer || !project) throw new Error("Opportunity customer or project is unavailable.");

  const salesPeople = new Map(employees.map((employee) => [employee.id, employee.name]));
  if (!salesPeople.has(row.sales_person)) {
    const { data: currentSalesPerson, error: employeeError } = await supabase.from("employees")
      .select("user_id, name")
      .eq("user_id", row.sales_person)
      .eq("company_id", profile.company_id)
      .maybeSingle();
    throwIfSupabaseError(employeeError, "Opportunity salesperson lookup");
    if (currentSalesPerson) salesPeople.set(currentSalesPerson.user_id, currentSalesPerson.name);
  }

  const opportunity: OpportunityRecord = {
    id: row.id,
    lead_id: row.lead_id,
    opportunity_name: row.opportunity_name,
    requirement_summary: row.requirement_summary,
    estimated_deal_value: row.estimated_deal_value === null ? null : Number(row.estimated_deal_value),
    sales_person: row.sales_person,
    assigned_date: row.assigned_date,
    expected_closing_date: row.expected_closing_date,
    stage: row.stage,
    competitor_details: row.competitor_details,
    remarks: row.remarks,
    customer_name: customer.company_institution_name || customer.customer_name,
    project_name: project.name,
  };
  return <OpportunityForm opportunity={opportunity} salesPeople={[...salesPeople].map(([id, name]) => ({ id, name }))} error={query.error} saved={query.saved} />;
}
