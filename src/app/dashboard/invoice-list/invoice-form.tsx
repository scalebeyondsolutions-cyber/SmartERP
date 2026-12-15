"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { createDirectInvoice } from "@/app/dashboard/sales-transaction-actions";
import type { QuoteCustomerOption, QuoteProductOption, QuoteProjectOption, QuotePaymentTermOption, QuoteSalesPersonOption } from "@/app/dashboard/quotation/quotation-form";

type InvoiceItem = {
  product_service_id: string;
  description: string;
  quantity: number;
  unit: string;
  rate: number;
  discount_type: "amount" | "percentage";
  discount_value: number;
  gst_percentage: number;
};

export type InvoiceFormItem = InvoiceItem;

export type InvoiceFormInitialValues = {
  customer_id: string;
  project_id: string;
  sales_person: string;
  payment_terms_id: string;
};

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function newItem(): InvoiceItem {
  return {
    product_service_id: "",
    description: "",
    quantity: 1,
    unit: "Each",
    rate: 0,
    discount_type: "amount",
    discount_value: 0,
    gst_percentage: 0,
  };
}

export function InvoiceForm({
  customers,
  projects,
  products,
  paymentTerms,
  salesPeople,
  today,
  defaultDueDate,
  initialValues,
  initialItems,
  quotationId,
  quotationVersionId,
  error,
}: {
  customers: QuoteCustomerOption[];
  projects: QuoteProjectOption[];
  products: QuoteProductOption[];
  paymentTerms: QuotePaymentTermOption[];
  salesPeople: QuoteSalesPersonOption[];
  today: string;
  defaultDueDate: string;
  initialValues?: InvoiceFormInitialValues;
  initialItems?: InvoiceFormItem[];
  quotationId?: string;
  quotationVersionId?: string;
  error?: string;
}) {
  const [items, setItems] = useState<InvoiceItem[]>(initialItems?.length ? initialItems : [newItem()]);
  const units = [...new Set(["Each", "Hour", "Day", "Month", ...products.map((product) => product.unit)])];
  const totals = useMemo(() => items.reduce((result, item) => {
    const gross = roundMoney(Number(item.quantity || 0) * Number(item.rate || 0));
    const discount = item.discount_type === "percentage"
      ? roundMoney(gross * Number(item.discount_value || 0) / 100)
      : roundMoney(Number(item.discount_value || 0));
    const taxable = Math.max(0, roundMoney(gross - discount));
    const tax = roundMoney(taxable * Number(item.gst_percentage || 0) / 100);
    return {
      subtotal: result.subtotal + gross,
      discount: result.discount + discount,
      taxable: result.taxable + taxable,
      gst: result.gst + tax,
      grand: result.grand + taxable + tax,
    };
  }, { subtotal: 0, discount: 0, taxable: 0, gst: 0, grand: 0 }), [items]);

  function updateItem(index: number, patch: Partial<InvoiceItem>) {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  }

  function updateProduct(index: number, productId: string) {
    const product = products.find((candidate) => candidate.id === productId);
    updateItem(index, product ? {
      product_service_id: product.id,
      description: product.description || product.name,
      unit: product.unit,
      rate: product.rate,
      gst_percentage: product.gst_percentage,
    } : { product_service_id: "" });
  }

  return (
    <form className="admin-form quotation-form" action={createDirectInvoice}>
      <input type="hidden" name="items_json" value={JSON.stringify(items)} />
      {quotationId && <input type="hidden" name="quotation_id" value={quotationId} />}
      {quotationVersionId && <input type="hidden" name="quotation_version_id" value={quotationVersionId} />}
      {error && <p className="admin-feedback admin-feedback-error" role="alert">{error}</p>}
      <div className="quotation-number">
        <strong>{quotationId ? "Invoice details loaded from quotation" : "Invoice number generated on save"}</strong>
        <span>This invoice will be issued and ready for payment collection.</span>
      </div>
      <div className="admin-form-grid">
        <label className="admin-field">
          <span>Customer <b aria-hidden="true">*</b></span>
          <select name="customer_id" required defaultValue={initialValues?.customer_id ?? ""}>
            <option value="">Select customer</option>
            {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span>Project <b aria-hidden="true">*</b></span>
          <select name="project_id" required defaultValue={initialValues?.project_id ?? ""}>
            <option value="">Select project</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name} · {project.code}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span>Sales Person <b aria-hidden="true">*</b></span>
          <select name="sales_person" required defaultValue={initialValues?.sales_person ?? salesPeople[0]?.id ?? ""}>
            {salesPeople.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span>Payment Terms <b aria-hidden="true">*</b></span>
          <select name="payment_terms_id" required defaultValue={initialValues?.payment_terms_id ?? ""}>
            <option value="">Select payment terms</option>
            {paymentTerms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span>Invoice Date <b aria-hidden="true">*</b></span>
          <input name="invoice_date" type="date" max={today} required defaultValue={today} />
        </label>
        <label className="admin-field">
          <span>Due Date <b aria-hidden="true">*</b></span>
          <input name="due_date" type="date" required defaultValue={defaultDueDate} />
        </label>
        <label className="admin-field">
          <span>Customer GSTIN</span>
          <input name="customer_gstin" maxLength={15} pattern="[A-Za-z0-9]{15}" />
        </label>
      </div>
      <div className="admin-form-grid">
        <label className="admin-field">
          <span>Delivery Terms</span>
          <textarea className="admin-textarea" name="delivery_terms" rows={3} maxLength={5000} />
        </label>
        <label className="admin-field">
          <span>Terms &amp; Conditions</span>
          <textarea className="admin-textarea" name="terms_conditions" rows={3} maxLength={5000} />
        </label>
      </div>

      <div className="quotation-items-heading">
        <div><h2>Invoice Items</h2><p>Enter item rates and GST. Invoice totals are validated by the server.</p></div>
        <button className="secondary-button" type="button" onClick={() => setItems((current) => [...current, newItem()])}>Add Item</button>
      </div>
      <div className="quotation-items-list">
        {items.map((item, index) => (
          <section className="quotation-item-card" key={index}>
            <div className="quotation-item-card-heading">
              <strong>Item {index + 1}</strong>
              {items.length > 1 && (
                <button className="table-action employee-delete-action" type="button"
                  onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>
                  Remove
                </button>
              )}
            </div>
            <div className="admin-form-grid">
              <label className="admin-field">
                <span>Product / Service</span>
                <select value={item.product_service_id} onChange={(event) => updateProduct(index, event.target.value)}>
                  <option value="">Custom item</option>
                  {products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.code}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Description <b aria-hidden="true">*</b></span>
                <input required maxLength={500} value={item.description}
                  onChange={(event) => updateItem(index, { description: event.target.value })} />
              </label>
              <label className="admin-field">
                <span>Quantity <b aria-hidden="true">*</b></span>
                <input type="number" required min={0.001} step="0.001" value={item.quantity}
                  onChange={(event) => updateItem(index, { quantity: Number(event.target.value) })} />
              </label>
              <label className="admin-field">
                <span>Unit <b aria-hidden="true">*</b></span>
                <select required value={item.unit} onChange={(event) => updateItem(index, { unit: event.target.value })}>
                  {units.map((unit) => <option key={unit}>{unit}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Rate (INR) <b aria-hidden="true">*</b></span>
                <input type="number" required min={0} step="0.01" value={item.rate}
                  onChange={(event) => updateItem(index, { rate: Number(event.target.value) })} />
              </label>
              <label className="admin-field">
                <span>Discount Type</span>
                <select value={item.discount_type}
                  onChange={(event) => updateItem(index, { discount_type: event.target.value as InvoiceItem["discount_type"] })}>
                  <option value="amount">Amount</option>
                  <option value="percentage">Percentage</option>
                </select>
              </label>
              <label className="admin-field">
                <span>Discount Value</span>
                <input type="number" min={0} step="0.01" value={item.discount_value}
                  onChange={(event) => updateItem(index, { discount_value: Number(event.target.value) })} />
              </label>
              <label className="admin-field">
                <span>GST Percentage <b aria-hidden="true">*</b></span>
                <input type="number" required min={0} max={100} step="0.01" value={item.gst_percentage}
                  onChange={(event) => updateItem(index, { gst_percentage: Number(event.target.value) })} />
              </label>
            </div>
          </section>
        ))}
      </div>
      <section className="quotation-total-summary">
        <p><span>Subtotal</span><strong>INR {totals.subtotal.toFixed(2)}</strong></p>
        <p><span>Discount Amount</span><strong>INR {totals.discount.toFixed(2)}</strong></p>
        <p><span>Taxable Amount</span><strong>INR {totals.taxable.toFixed(2)}</strong></p>
        <p><span>GST Amount</span><strong>INR {totals.gst.toFixed(2)}</strong></p>
        <p className="quotation-grand-total"><span>Grand Total</span><strong>INR {totals.grand.toFixed(2)}</strong></p>
      </section>
      <div className="admin-form-actions">
        <button className="primary-button" type="submit"
          disabled={!customers.length || !projects.length || !paymentTerms.length || !salesPeople.length}>
          Create Invoice
        </button>
        <Link className="secondary-button" href="/dashboard/invoice-list">Cancel</Link>
      </div>
    </form>
  );
}
