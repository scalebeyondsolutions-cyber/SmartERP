import { LeadDetailsPage } from "@/app/dashboard/lead-detail-page";

export default async function MyLeadDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; error?: string; saved?: string }>;
}) {
  const { id } = await params;
  return (
    <LeadDetailsPage
      id={id}
      route="/dashboard/my-leads"
      searchParams={searchParams}
    />
  );
}
