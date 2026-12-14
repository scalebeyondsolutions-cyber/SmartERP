import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { LeadAssignmentCards } from "@/app/dashboard/lead-assignment-cards";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { getLeadAssignmentCards } from "@/lib/lead-assignment-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function LeadTransferPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/lead-transfer");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [leads, params] = await Promise.all([
    getLeadAssignmentCards(profile.company_id, { type: "mine", userId: user.id }),
    searchParams,
  ]);
  const supabase = await createSupabaseServerClient();
  const { data: employees, error } = await supabase.from("employees")
    .select("user_id, name")
    .eq("company_id", profile.company_id)
    .eq("employment_status", "Joined")
    .order("name");
  throwIfSupabaseError(error, "Lead transfer employee list");

  return (
    <div className="dashboard-content">
      <PageHeader title="Lead Transfer" description="Transfer your leads to a colleague or return them to Unassigned Leads." />
      <FormFeedback error={params.error} saved={params.saved} />
      <LeadAssignmentCards leads={leads} mode="transfer" employees={employees ?? []} />
    </div>
  );
}
