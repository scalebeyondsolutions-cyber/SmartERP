import { CategoryManagerPage } from "@/app/dashboard/category-manager";

export default async function CustomerCategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const params = await searchParams;
  return <CategoryManagerPage kind="customer" error={params.error} saved={params.saved} />;
}
