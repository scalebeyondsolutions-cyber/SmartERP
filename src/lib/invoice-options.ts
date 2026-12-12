export const INVOICE_PAYMENT_MODES = ["Cash", "UPI", "Bank Transfer", "Cheque"] as const;

export function getInvoiceDisplayStatus(
  invoice: { status: string; due_date: string; paid_amount: number | string; balance_amount: number | string },
  today: string,
) {
  if (invoice.status === "Draft") return "Draft";
  if (Number(invoice.balance_amount) <= 0) return "Paid";
  if (invoice.due_date < today) return "Overdue";
  if (Number(invoice.paid_amount) > 0) return "Partially Paid";
  return invoice.status;
}
