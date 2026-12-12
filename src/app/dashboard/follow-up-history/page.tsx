import { FollowupListPage } from "@/app/dashboard/followup-list";

export default async function FollowUpHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; error?: string; saved?: string }>;
}) {
  return <FollowupListPage mode="history" searchParams={searchParams} />;
}
