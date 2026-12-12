import { FollowupListPage } from "@/app/dashboard/followup-list";

export default async function PendingFollowUpsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; error?: string; saved?: string }>;
}) {
  return <FollowupListPage mode="pending" searchParams={searchParams} />;
}
