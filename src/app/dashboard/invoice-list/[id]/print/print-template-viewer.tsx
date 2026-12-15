"use client";

import Link from "next/link";
import { useRef } from "react";

export function PrintTemplateViewer({
  invoiceId,
  html,
  autoPrint,
}: {
  invoiceId: string;
  html: string;
  autoPrint: boolean;
}) {
  const frame = useRef<HTMLIFrameElement>(null);

  function print() {
    frame.current?.contentWindow?.print();
  }

  return (
    <div className="dashboard-content">
      <div className="admin-form-actions">
        <button className="primary-button" type="button" onClick={print}>Print Invoice</button>
        <Link className="secondary-button" href={`/dashboard/invoice-list/${invoiceId}`}>Back to Invoice</Link>
      </div>
      <iframe
        ref={frame}
        className="print-template-preview"
        title="Invoice print preview"
        srcDoc={html}
        sandbox="allow-scripts allow-modals"
        onLoad={() => {
          if (autoPrint) print();
        }}
      />
    </div>
  );
}
