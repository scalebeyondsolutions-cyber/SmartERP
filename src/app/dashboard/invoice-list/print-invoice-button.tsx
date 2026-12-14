"use client";

import { useEffect } from "react";

export function PrintInvoiceButton({ autoPrint = false }: { autoPrint?: boolean }) {
  useEffect(() => {
    if (autoPrint) window.print();
  }, [autoPrint]);

  return (
    <button className="secondary-button" type="button" onClick={() => window.print()}>
      Print Invoice
    </button>
  );
}
