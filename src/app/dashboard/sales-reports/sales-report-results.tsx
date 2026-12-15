"use client";

import { jsPDF } from "jspdf";
import { strToU8, zipSync } from "fflate";

export type SalesReportInvoice = {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  customerId: string;
  customerName: string;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
};

const columns = [
  { label: "Invoice No", width: 39 },
  { label: "Invoice Date", width: 28 },
  { label: "Client Name", width: 58 },
  { label: "Total Amount", width: 48 },
  { label: "Paid Amount", width: 48 },
  { label: "Balance Amount", width: 48 },
];

function formatAmount(amount: number) {
  return `INR ${amount.toFixed(2)}`;
}

function escapeXml(value: string) {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function textCell(value: string, reference: string, style?: number) {
  const styleAttribute = style === undefined ? "" : ` s="${style}"`;
  return `<c r="${reference}" t="inlineStr"${styleAttribute}><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function numberCell(value: number, reference: string) {
  const safeValue = Number.isFinite(value) ? value : 0;
  return `<c r="${reference}"><v>${safeValue}</v></c>`;
}

function downloadExcel(invoices: SalesReportInvoice[]) {
  const headers = ["Invoice No", "Invoice Date", "Client Name", "Total Amount", "Paid Amount", "Balance Amount"];
  const columnLetters = ["A", "B", "C", "D", "E", "F"];
  const headerRow = `<row r="1">${headers.map((value, index) => textCell(value, `${columnLetters[index]}1`, 1)).join("")}</row>`;
  const dataRows = invoices.map((invoice, rowIndex) => {
    const rowNumber = rowIndex + 2;
    return `<row r="${rowNumber}">${[
      textCell(invoice.invoiceNumber, `A${rowNumber}`),
      textCell(invoice.invoiceDate, `B${rowNumber}`),
      textCell(invoice.customerName, `C${rowNumber}`),
      numberCell(invoice.totalAmount, `D${rowNumber}`),
      numberCell(invoice.paidAmount, `E${rowNumber}`),
      numberCell(invoice.balanceAmount, `F${rowNumber}`),
    ].join("")}</row>`;
  });
  const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:F${invoices.length + 1}"/>
  <sheetViews><sheetView workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  <cols><col min="1" max="1" width="18" customWidth="1"/><col min="2" max="2" width="14" customWidth="1"/><col min="3" max="3" width="32" customWidth="1"/><col min="4" max="6" width="18" customWidth="1"/></cols>
  <sheetData>${headerRow}${dataRows.join("")}</sheetData>
  <autoFilter ref="A1:F${invoices.length + 1}"/>
</worksheet>`;
  const files = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="Sales Report" sheetId="1" r:id="rId1"/></sheets>
</workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`),
    "xl/styles.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
  <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`),
    "xl/worksheets/sheet1.xml": strToU8(worksheet),
  };
  const xlsx = zipSync(files, { level: 6 });
  const blob = new Blob([xlsx], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "sales-report.xlsx";
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadPdf(invoices: SalesReportInvoice[], criteria: string) {
  const document = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const margin = 14;
  const pageWidth = document.internal.pageSize.getWidth();
  const pageHeight = document.internal.pageSize.getHeight();
  const tableWidth = columns.reduce((total, column) => total + column.width, 0);

  function drawPageHeader() {
    document.setFont("helvetica", "bold");
    document.setFontSize(15);
    document.text("Sales Invoice Report", margin, 14);
    document.setFont("helvetica", "normal");
    document.setFontSize(8);
    document.text(criteria, margin, 20, { maxWidth: pageWidth - margin * 2 });
    document.setFillColor(242, 246, 248);
    document.rect(margin, 25, tableWidth, 8, "F");
    document.setFont("helvetica", "bold");
    document.setFontSize(7.5);
    let x = margin;
    for (const column of columns) {
      document.text(column.label, x + 2, 30);
      x += column.width;
    }
    document.setFont("helvetica", "normal");
    return 37;
  }

  let y = drawPageHeader();
  for (const invoice of invoices) {
    const customerLines = document.splitTextToSize(invoice.customerName, columns[2].width - 4);
    const rowHeight = Math.max(8, customerLines.length * 4 + 4);
    if (y + rowHeight > pageHeight - 12) {
      document.addPage();
      y = drawPageHeader();
    }

    const values = [
      invoice.invoiceNumber,
      invoice.invoiceDate,
      customerLines,
      formatAmount(invoice.totalAmount),
      formatAmount(invoice.paidAmount),
      formatAmount(invoice.balanceAmount),
    ];
    let x = margin;
    document.setDrawColor(225, 232, 236);
    document.line(margin, y + rowHeight, margin + tableWidth, y + rowHeight);
    values.forEach((value, index) => {
      document.text(value, x + 2, y + 5, { maxWidth: columns[index].width - 4 });
      x += columns[index].width;
    });
    y += rowHeight;
  }

  const pageCount = document.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    document.setPage(page);
    document.setFontSize(8);
    document.text(`Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - 6, { align: "right" });
  }
  document.save("sales-report.pdf");
}

export function SalesReportResults({
  invoices,
  criteria,
}: {
  invoices: SalesReportInvoice[];
  criteria: string;
}) {
  return (
    <>
      <div className="sales-report-result-header">
        <p>{invoices.length} invoice{invoices.length === 1 ? "" : "s"}</p>
        <div className="sales-report-export-actions">
          <button className="secondary-button" type="button" onClick={() => downloadPdf(invoices, criteria)}>
            Download PDF
          </button>
          <button className="secondary-button" type="button" onClick={() => downloadExcel(invoices)}>
            Download Excel
          </button>
        </div>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Invoice No</th>
              <th>Invoice Date</th>
              <th>Client Name</th>
              <th>Total Amount</th>
              <th>Paid Amount</th>
              <th>Balance Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice) => (
              <tr key={invoice.id}>
                <td>{invoice.invoiceNumber}</td>
                <td>{invoice.invoiceDate}</td>
                <td>{invoice.customerName}</td>
                <td>{formatAmount(invoice.totalAmount)}</td>
                <td>{formatAmount(invoice.paidAmount)}</td>
                <td>{formatAmount(invoice.balanceAmount)}</td>
              </tr>
            ))}
            {!invoices.length && (
              <tr><td className="admin-empty-cell" colSpan={6}>No invoices match the selected filters.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
