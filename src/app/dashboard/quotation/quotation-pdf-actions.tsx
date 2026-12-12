"use client";

import { useState } from "react";
import { jsPDF } from "jspdf";
import {
  createQuotationPdfUpload,
  discardQuotationPdfUpload,
  getQuotationShareUrl,
  saveQuotationPdfPath,
} from "@/app/dashboard/quotation-actions";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { QuoteItem } from "@/app/dashboard/quotation/quotation-form";

export function QuotationPdfActions({
  versionId,
  quotationNumber,
  versionNumber,
  quotationDate,
  validUntil,
  status,
  companyName,
  customerName,
  contactPerson,
  mobile,
  email,
  billingAddress,
  projectName,
  salesPerson,
  paymentTerms,
  deliveryTerms,
  notes,
  termsConditions,
  items,
  totals,
  initialShareUrl,
}: {
  versionId: string;
  quotationNumber: string;
  versionNumber: number;
  quotationDate: string;
  validUntil: string;
  status: string;
  companyName: string;
  customerName: string;
  contactPerson: string | null;
  mobile: string | null;
  email: string | null;
  billingAddress: string | null;
  projectName: string;
  salesPerson: string;
  paymentTerms: string;
  deliveryTerms: string | null;
  notes: string | null;
  termsConditions: string | null;
  items: QuoteItem[];
  totals: { subtotal: number; discount: number; taxable: number; gst: number; grand: number };
  initialShareUrl?: string | null;
}) {
  const [shareUrl, setShareUrl] = useState(initialShareUrl ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function createPdf() {
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const left = 16;
    const width = 178;
    let y = 18;

    function ensureRoom(height: number) {
      if (y + height > 279) {
        pdf.addPage();
        y = 18;
      }
    }

    function write(text: string, fontSize = 10, bold = false, indent = 0) {
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(fontSize);
      const lines = pdf.splitTextToSize(text || " ", width - indent) as string[];
      ensureRoom(lines.length * (fontSize * 0.42) + 2);
      pdf.text(lines, left + indent, y);
      y += lines.length * (fontSize * 0.42) + 2;
    }

    function section(label: string) {
      y += 3;
      write(label.toUpperCase(), 10, true);
    }

    write(companyName, 18, true);
    write("QUOTATION", 14, true);
    write(`Quotation: ${quotationNumber}    Version: ${versionNumber}`, 10, true);
    write(`Date: ${quotationDate}    Valid until: ${validUntil}    Status: ${status}`, 9);
    section("Customer");
    write(customerName, 11, true);
    if (contactPerson) write(`Contact: ${contactPerson}`);
    if (mobile) write(`Mobile: ${mobile}`);
    if (billingAddress) write(`Billing address: ${billingAddress}`);
    section("Project and sales");
    write(`Project: ${projectName}`);
    write(`Sales person: ${salesPerson}`);
    write(`Payment terms: ${paymentTerms}`);
    if (deliveryTerms) write(`Delivery terms: ${deliveryTerms}`);
    section("Items");

    items.forEach((item, index) => {
      const gross = Number(item.quantity) * Number(item.rate);
      const discount = item.discount_amount ?? (item.discount_type === "percentage"
        ? gross * Number(item.discount_value) / 100
        : Number(item.discount_value));
      const taxable = Math.max(0, gross - discount);
      const tax = item.tax_amount ?? taxable * Number(item.gst_percentage) / 100;
      const total = item.total_amount ?? taxable + tax;
      write(`${index + 1}. ${item.description}`, 10, true);
      write(
        `Qty ${item.quantity} ${item.unit}  |  Rate INR ${Number(item.rate).toFixed(2)}  |  Discount INR ${discount.toFixed(2)}  |  GST ${Number(item.gst_percentage).toFixed(2)}%`,
        8,
        false,
        3,
      );
      write(`Tax INR ${tax.toFixed(2)}  |  Line total INR ${total.toFixed(2)}`, 8, true, 3);
    });

    section("Totals");
    write(`Subtotal: INR ${totals.subtotal.toFixed(2)}`);
    write(`Discount: INR ${totals.discount.toFixed(2)}`);
    write(`Taxable amount: INR ${totals.taxable.toFixed(2)}`);
    write(`GST: INR ${totals.gst.toFixed(2)}`);
    write(`Grand total: INR ${totals.grand.toFixed(2)}`, 12, true);
    if (notes) {
      section("Notes");
      write(notes);
    }
    if (termsConditions) {
      section("Terms and conditions");
      write(termsConditions);
    }
    return pdf;
  }

  async function generateAndShare() {
    setBusy(true);
    setError("");
    let uploadPath: string | null = null;
    let pathSaved = false;
    try {
      const pdf = createPdf();
      pdf.save(`${quotationNumber}-v${versionNumber}.pdf`);
      const blob = pdf.output("blob");
      const signedUpload = await createQuotationPdfUpload(versionId);
      uploadPath = signedUpload.path;
      const supabase = createSupabaseBrowserClient();
      const { error: uploadError } = await supabase.storage
        .from("quotation-pdfs")
        .uploadToSignedUrl(signedUpload.path, signedUpload.token, blob, { contentType: "application/pdf" });
      if (uploadError) throw new Error(`Quotation PDF upload failed: ${uploadError.message}`);
      await saveQuotationPdfPath(versionId, signedUpload.path);
      pathSaved = true;
      const signedUrl = await getQuotationShareUrl(versionId);
      setShareUrl(signedUrl);
    } catch (caught) {
      if (uploadPath && !pathSaved) {
        try {
          await discardQuotationPdfUpload(versionId, uploadPath);
        } catch (cleanupError) {
          console.error(
            "SmartERP quotation PDF cleanup failed",
            cleanupError instanceof Error ? cleanupError.message : cleanupError,
          );
        }
      }
      setError(caught instanceof Error ? caught.message : "Unable to generate the quotation PDF.");
    } finally {
      setBusy(false);
    }
  }

  const message = `Quotation ${quotationNumber} (version ${versionNumber}) for ${customerName}. Download the secure PDF: ${shareUrl}`;
  const emailHref = email
    ? `mailto:${email}?subject=${encodeURIComponent(`Quotation ${quotationNumber}`)}&body=${encodeURIComponent(message)}`
    : "";
  const phoneDigits = (mobile ?? "").replace(/\D/g, "");
  const whatsappNumber = phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits;
  const whatsappHref = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`
    : "";

  return (
    <section className="admin-panel quotation-share-panel">
      <div>
        <h2>Quotation PDF</h2>
        <p>Generate a downloadable PDF and a private link that expires after seven days.</p>
      </div>
      {error && <p className="admin-feedback admin-feedback-error" role="alert">{error}</p>}
      <button className="primary-button" type="button" onClick={generateAndShare} disabled={busy}>
        {busy ? "Generating PDF..." : "Generate PDF"}
      </button>
      {shareUrl && (
        <div className="quotation-share-links">
          <a className="table-action" href={shareUrl} target="_blank" rel="noreferrer">Open secure PDF link</a>
          {emailHref && <a className="secondary-button" href={emailHref}>Open email draft</a>}
          {whatsappHref && <a className="secondary-button" href={whatsappHref} target="_blank" rel="noreferrer">Open WhatsApp draft</a>}
          {!emailHref && !whatsappHref && <p className="admin-help">Add a customer email or mobile number to open a message draft.</p>}
        </div>
      )}
    </section>
  );
}
