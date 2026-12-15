"use client";

import Link from "next/link";

export function PrintInvoiceButton({ invoiceId }: { invoiceId: string }) {
  return (
    <Link className="secondary-button" href={`/dashboard/invoice-list/${invoiceId}/print?print=1`}>
      Print Invoice
    </Link>
  );
}
