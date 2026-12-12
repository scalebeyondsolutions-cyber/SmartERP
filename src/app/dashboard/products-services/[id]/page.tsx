import { notFound } from "next/navigation";
import { ProductServiceForm } from "@/app/dashboard/products-services/product-form";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function EditProductServicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/products-services", ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await createSupabaseServerClient();
  const { data: product, error } = await supabase.from("products_services")
    .select("id, name, code, description, unit, rate, gst_percentage, is_active")
    .eq("id", id)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(error, "Product or service lookup");
  if (!product) notFound();
  return <ProductServiceForm product={product} error={query.error} saved={query.saved} />;
}
