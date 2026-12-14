import { throwIfSupabaseError } from "@/lib/admin-auth";
import { OPEN_LEAD_STATUSES } from "@/lib/crm-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getLeadAssignmentEmployees(companyId: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("employees")
    .select("user_id, name, emp_id, employment_status")
    .eq("company_id", companyId)
    .order("name");
  throwIfSupabaseError(error, "Lead assignment employee list");
  return data ?? [];
}

export async function getEmployeeLeadAssignmentData(companyId: string, employeeUserId: string) {
  const supabase = await createSupabaseServerClient();
  const [
    { data: employee, error: employeeError },
    { data: leads, error: leadsError },
    { data: employees, error: employeesError },
  ] = await Promise.all([
    supabase
      .from("employees")
      .select("user_id, name, emp_id, employment_status")
      .eq("user_id", employeeUserId)
      .eq("company_id", companyId)
      .maybeSingle(),
    supabase
      .from("leads")
      .select("id, title, customer_id, status, assigned_to, created_at")
      .eq("company_id", companyId)
      .in("status", [...OPEN_LEAD_STATUSES])
      .order("created_at", { ascending: false }),
    supabase
      .from("employees")
      .select("user_id, name")
      .eq("company_id", companyId)
      .eq("employment_status", "Joined"),
  ]);
  throwIfSupabaseError(employeeError, "Lead assignment employee lookup");
  throwIfSupabaseError(leadsError, "Open lead list");
  throwIfSupabaseError(employeesError, "Lead assignee list");

  const customerIds = [...new Set((leads ?? []).map((lead) => lead.customer_id))];
  const { data: customers, error: customersError } = customerIds.length
    ? await supabase
        .from("customers")
        .select("id, customer_name, company_institution_name")
        .eq("company_id", companyId)
        .in("id", customerIds)
    : { data: [], error: null };
  throwIfSupabaseError(customersError, "Lead assignment customer list");

  return {
    employee,
    leads: leads ?? [],
    customers: customers ?? [],
    employees: employees ?? [],
  };
}
