import { getCompanyEmployeeOptions } from "@/lib/crm-data";
import { throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getQuotationFormOptions(companyId: string) {
  const supabase = await createSupabaseServerClient();
  const [customersResult, projectsResult, leadsResult, opportunitiesResult, productsResult, termsResult, employees] =
    await Promise.all([
      supabase.from("customers")
        .select("id, customer_name, company_institution_name, contact_person, mobile_number, email_address, address")
        .eq("company_id", companyId)
        .eq("status", "Active")
        .order("customer_name"),
      supabase.from("projects")
        .select("id, name, code")
        .eq("company_id", companyId)
        .eq("status", "Active")
        .order("name"),
      supabase.from("leads")
        .select("id, title, customer_id, project_id")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false }),
      supabase.from("sales_opportunities")
        .select("id, opportunity_name, lead_id, customer_id, project_id")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false }),
      supabase.from("products_services")
        .select("id, name, code, description, unit, rate, gst_percentage")
        .eq("company_id", companyId)
        .eq("is_active", true)
        .order("name"),
      supabase.from("payment_terms")
        .select("id, name")
        .eq("company_id", companyId)
        .eq("is_active", true)
        .order("name"),
      getCompanyEmployeeOptions(companyId),
    ]);

  throwIfSupabaseError(customersResult.error, "Quotation customer list");
  throwIfSupabaseError(projectsResult.error, "Quotation project list");
  throwIfSupabaseError(leadsResult.error, "Quotation lead list");
  throwIfSupabaseError(opportunitiesResult.error, "Quotation opportunity list");
  throwIfSupabaseError(productsResult.error, "Quotation product catalog");
  throwIfSupabaseError(termsResult.error, "Quotation payment terms");

  return {
    customers: (customersResult.data ?? []).map((customer) => ({
      id: customer.id,
      name: customer.company_institution_name || customer.customer_name,
      contact_person: customer.contact_person,
      mobile_number: customer.mobile_number,
      email_address: customer.email_address,
      address: customer.address,
    })),
    projects: projectsResult.data ?? [],
    leads: leadsResult.data ?? [],
    opportunities: opportunitiesResult.data ?? [],
    products: (productsResult.data ?? []).map((product) => ({
      ...product,
      rate: Number(product.rate),
      gst_percentage: Number(product.gst_percentage),
    })),
    paymentTerms: termsResult.data ?? [],
    employees,
  };
}
