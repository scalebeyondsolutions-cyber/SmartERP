import Link from "next/link";
import { notFound } from "next/navigation";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { InvoicePaymentDialog } from "@/app/dashboard/payment-collection/invoice-payment-dialog";
import { getCompanyEmployeeOptions } from "@/lib/crm-data";
import { getInvoiceDisplayStatus } from "@/lib/invoice-options";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function OutstandingCustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ customerId: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/outstanding-payments");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [{ customerId }, query, supabase, employees] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
    getCompanyEmployeeOptions(profile.company_id),
  ]);
  const { data: invoices, error } = await supabase.from("invoices")
    .select("id, invoice_number, customer_id, customer_name, invoice_date, due_date, grand_total, paid_amount, balance_amount, status")
    .eq("company_id", profile.company_id)
    .eq("customer_id", customerId)
    .gt("balance_amount", 0)
    .neq("status", "Draft")
    .order("due_date");
  throwIfSupabaseError(error, "Customer outstanding invoices");
  if (!invoices?.length) notFound();

  const today = new Date().toISOString().slice(0, 10);
  const defaultReceivedBy = employees.some((employee) => employee.id === user.id)
    ? user.id
    : employees[0]?.id ?? "";
  const customerName = invoices[0].customer_name;
  const balance = invoices.reduce((total, invoice) => total + Number(invoice.balance_amount), 0);

  return (
    <div className="dashboard-content">
      <PageHeader
        title={customerName}
        description={`Pending invoices · Balance INR ${balance.toFixed(2)}`}
        action={{ href: "/dashboard/outstanding-payments", label: "All Clients" }}
      />
      <FormFeedback error={query.error} saved={query.saved} />
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Invoice Number</th><th>Invoice Date</th><th>Due Date</th><th>Grand Total</th><th>Paid Amount</th><th>Outstanding</th><th>Status</th><th>Payment</th></tr>
            </thead>
            <tbody>
              {invoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td><Link className="table-action" href={`/dashboard/invoice-list/${invoice.id}`}>{invoice.invoice_number}</Link></td>
                  <td>{invoice.invoice_date}</td>
                  <td>{invoice.due_date}</td>
                  <td>INR {Number(invoice.grand_total).toFixed(2)}</td>
                  <td>INR {Number(invoice.paid_amount).toFixed(2)}</td>
                  <td>INR {Number(invoice.balance_amount).toFixed(2)}</td>
                  <td><span className="status-pill">{getInvoiceDisplayStatus(invoice, today)}</span></td>
                  <td>
                    <InvoicePaymentDialog
                      invoice={invoice}
                      employees={employees}
                      today={today}
                      defaultReceivedBy={defaultReceivedBy}
                      returnPath={`/dashboard/outstanding-payments/${customerId}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
