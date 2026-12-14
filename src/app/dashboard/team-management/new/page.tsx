import TeamFormPage from "@/app/dashboard/team-management/team-form";

export default function NewTeamPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return <TeamFormPage searchParams={searchParams} />;
}
