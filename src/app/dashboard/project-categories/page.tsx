import { CategoryManagerPage } from "@/app/dashboard/category-manager";

export default async function ProjectCategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const params = await searchParams;
  return <CategoryManagerPage kind="project" error={params.error} saved={params.saved} />;
}
