import { throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type LeadAssignmentCard = {
  id: string;
  title: string;
  customer: string;
  project: string;
  priority: string;
  status: string;
  estimated_budget: number | null;
  expected_closing_date: string | null;
  created_at: string;
};

export async function getLeadAssignmentCards(
  companyId: string,
  assignment: { type: "mine"; userId: string } | { type: "unassigned" },
) {
  const supabase = await createSupabaseServerClient();
  let request = supabase.from("leads")
    .select("id, title, customer_id, project_id, priority, status, estimated_budget, expected_closing_date, created_at")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });
  request = assignment.type === "mine"
    ? request.eq("assigned_to", assignment.userId)
    : request.is("assigned_to", null);
  const { data: leads, error } = await request;
  throwIfSupabaseError(error, "Lead assignment list");

  const customerIds = [...new Set((leads ?? []).map((lead) => lead.customer_id))];
  const projectIds = [...new Set((leads ?? []).map((lead) => lead.project_id))];
  const [customersResult, projectsResult] = await Promise.all([
    customerIds.length
      ? supabase.from("customers").select("id, customer_name").in("id", customerIds)
      : Promise.resolve({ data: [], error: null }),
    projectIds.length
      ? supabase.from("projects").select("id, name").in("id", projectIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  throwIfSupabaseError(customersResult.error, "Lead customer lookup");
  throwIfSupabaseError(projectsResult.error, "Lead project lookup");
  const customers = new Map((customersResult.data ?? []).map((customer) => [customer.id, customer.customer_name]));
  const projects = new Map((projectsResult.data ?? []).map((project) => [project.id, project.name]));

  return (leads ?? []).map((lead) => ({
    id: lead.id,
    title: lead.title,
    customer: customers.get(lead.customer_id) ?? "—",
    project: projects.get(lead.project_id) ?? "—",
    priority: lead.priority,
    status: lead.status,
    estimated_budget: lead.estimated_budget,
    expected_closing_date: lead.expected_closing_date,
    created_at: lead.created_at,
  }));
}
