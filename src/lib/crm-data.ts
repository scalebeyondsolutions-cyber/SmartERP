import { throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getCompanyEmployeeOptions(companyId: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("user_id, username")
    .eq("company_id", companyId)
    .order("username");
  throwIfSupabaseError(error, "Company employee list");

  return (data ?? []).map((employee) => ({
    id: employee.user_id,
    name: employee.username || `Employee ${employee.user_id.slice(0, 8)}`,
  }));
}

export async function getCustomerCategories(companyId: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("customer_categories")
    .select("id, name")
    .eq("company_id", companyId)
    .eq("is_active", true)
    .order("sort_order")
    .order("name");
  throwIfSupabaseError(error, "Customer category list");
  return data ?? [];
}

export async function getProjectCategories(companyId: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("project_categories")
    .select("id, name")
    .eq("company_id", companyId)
    .eq("is_active", true)
    .order("sort_order")
    .order("name");
  throwIfSupabaseError(error, "Project category list");
  return data ?? [];
}
