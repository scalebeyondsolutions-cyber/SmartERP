import TeamFormPage from "@/app/dashboard/team-management/team-form";

export default function EditTeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  return <TeamFormPage params={params} searchParams={searchParams} />;
}
