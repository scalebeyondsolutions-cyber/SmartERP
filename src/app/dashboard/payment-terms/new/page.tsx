import { PaymentTermForm } from "@/app/dashboard/payment-terms/payment-term-form";
import { requireCompanyPageAccess } from "@/lib/admin-auth";

export default async function NewPaymentTermPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requireCompanyPageAccess("/dashboard/payment-terms", ["company_admin"]);
  const params = await searchParams;
  return <PaymentTermForm error={params.error} saved={params.saved} />;
}
