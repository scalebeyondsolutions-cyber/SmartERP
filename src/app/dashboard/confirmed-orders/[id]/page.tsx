import Link from "next/link";
import { notFound } from "next/navigation";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SalesOrderForm } from "@/app/dashboard/confirmed-orders/[id]/sales-order-form";

export default async function SalesOrderDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { id } = await params;
  const { profile } = await requireCompanyPageAccess("/dashboard/confirmed-orders");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [query, supabase] = await Promise.all([searchParams, createSupabaseServerClient()]);
  const { data: order, error } = await supabase.from("sales_orders")
    .select("*")
    .eq("id", id)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(error, "Sales order details");
  if (!order) notFound();

  const { data: invoice, error: invoiceError } = await supabase.from("invoices")
    .select("id, invoice_number")
    .eq("sales_order_id", order.id)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(invoiceError, "Sales order invoice lookup");

  return (
    <div className="dashboard-content">
      <PageHeader
        title={order.order_number}
        description={`${order.customer_name} · ${order.project_name} · Quotation ${order.quotation_number}`}
        action={invoice
          ? { href: `/dashboard/invoice-list/${invoice.id}`, label: "View Invoice" }
          : { href: `/dashboard/generate-invoice?order_id=${order.id}`, label: "Generate Invoice" }}
      />
      <FormFeedback error={query.error} saved={query.saved} />
      <SalesOrderForm order={order} />
      <div className="admin-form-actions">
        <Link className="secondary-button" href="/dashboard/confirmed-orders">Back to Orders</Link>
      </div>
    </div>
  );
}
