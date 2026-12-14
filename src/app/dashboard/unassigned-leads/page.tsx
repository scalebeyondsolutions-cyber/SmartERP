import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { LeadAssignmentCards } from "@/app/dashboard/lead-assignment-cards";
import { getLeadAssignmentCards } from "@/lib/lead-assignment-data";
import { requireCompanyPageAccess } from "@/lib/admin-auth";

export default async function UnassignedLeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/unassigned-leads");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [leads, params] = await Promise.all([
    getLeadAssignmentCards(profile.company_id, { type: "unassigned" }),
    searchParams,
  ]);

  return (
    <div className="dashboard-content">
      <PageHeader title="Unassigned Leads" description="Pick a lead to assign it to yourself." />
      <FormFeedback error={params.error} saved={params.saved} />
      <LeadAssignmentCards leads={leads} mode="unassigned" />
    </div>
  );
}
