"use client";

import Link from "next/link";
import { useRef } from "react";

export function PrintTemplateViewer({
  backHref,
  html,
  autoPrint,
  title,
  printLabel,
}: {
  backHref: string;
  html: string;
  autoPrint: boolean;
  title: string;
  printLabel: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);

  function print() {
    frame.current?.contentWindow?.print();
  }

  return (
    <div className="dashboard-content">
      <div className="admin-form-actions">
        <button className="primary-button" type="button" onClick={print}>{printLabel}</button>
        <Link className="secondary-button" href={backHref}>Back</Link>
      </div>
      <iframe
        ref={frame}
        className="print-template-preview"
        title={title}
        srcDoc={html}
        sandbox="allow-scripts allow-modals"
        onLoad={() => {
          if (autoPrint) print();
        }}
      />
    </div>
  );
}
