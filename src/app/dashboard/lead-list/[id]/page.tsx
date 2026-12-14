import { LeadDetailsPage } from "@/app/dashboard/lead-detail-page";

export default async function LeadListDetailsPage({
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
      route="/dashboard/lead-list"
      searchParams={searchParams}
    />
  );
}
