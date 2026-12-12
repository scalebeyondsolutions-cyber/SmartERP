import { ProductServiceForm } from "@/app/dashboard/products-services/product-form";
import { requireCompanyPageAccess } from "@/lib/admin-auth";

export default async function NewProductServicePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requireCompanyPageAccess("/dashboard/products-services", ["company_admin"]);
  const params = await searchParams;
  return <ProductServiceForm error={params.error} saved={params.saved} />;
}
