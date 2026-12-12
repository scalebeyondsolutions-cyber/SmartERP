import { notFound } from "next/navigation";
import { PaymentTermForm } from "@/app/dashboard/payment-terms/payment-term-form";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function EditPaymentTermPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/payment-terms", ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await createSupabaseServerClient();
  const { data: paymentTerm, error } = await supabase.from("payment_terms")
    .select("id, name, description, is_active")
    .eq("id", id)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(error, "Payment term lookup");
  if (!paymentTerm) notFound();
  return <PaymentTermForm paymentTerm={paymentTerm} error={query.error} saved={query.saved} />;
}
