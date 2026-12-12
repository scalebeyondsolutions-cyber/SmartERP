import { ProjectFormPage } from "@/app/dashboard/projects/project-form";

export default async function NewProjectPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const params = await searchParams;
  return <ProjectFormPage error={params.error} saved={params.saved} />;
}
