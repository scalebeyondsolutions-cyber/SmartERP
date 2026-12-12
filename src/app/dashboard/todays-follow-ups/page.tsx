import { FollowupListPage } from "@/app/dashboard/followup-list";

export default async function TodaysFollowUpsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; error?: string; saved?: string }>;
}) {
  return <FollowupListPage mode="today" searchParams={searchParams} />;
}
