import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { LeadAssignmentCards } from "@/app/dashboard/lead-assignment-cards";
import { getLeadAssignmentCards } from "@/lib/lead-assignment-data";
import { requireCompanyPageAccess } from "@/lib/admin-auth";

export default async function MyLeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/my-leads");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [leads, params] = await Promise.all([
    getLeadAssignmentCards(profile.company_id, { type: "mine", userId: user.id }),
    searchParams,
  ]);

  return (
    <div className="dashboard-content">
      <PageHeader title="My Leads" description="Leads currently assigned to you." />
      <FormFeedback error={params.error} saved={params.saved} />
      <LeadAssignmentCards leads={leads} mode="mine" />
    </div>
  );
}
