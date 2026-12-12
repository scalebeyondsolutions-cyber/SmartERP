"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { saveQuotation } from "@/app/dashboard/quotation-actions";
import { DISCOUNT_TYPES, PRODUCT_UNITS, QUOTATION_STATUSES } from "@/lib/sales-options";

export type QuoteCustomerOption = {
  id: string;
  name: string;
  contact_person: string | null;
  mobile_number: string;
  email_address: string | null;
  address: string | null;
};

export type QuoteProjectOption = { id: string; name: string; code: string };
export type QuoteLeadOption = {
  id: string;
  title: string;
  customer_id: string;
  project_id: string;
};
export type QuoteOpportunityOption = {
  id: string;
  opportunity_name: string;
  lead_id: string;
  customer_id: string;
  project_id: string;
};
export type QuoteProductOption = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  unit: string;
  rate: number;
  gst_percentage: number;
};
export type QuotePaymentTermOption = { id: string; name: string };
export type QuoteSalesPersonOption = { id: string; name: string };

export type QuoteItem = {
  product_service_id: string;
  description: string;
  quantity: number;
  unit: string;
  rate: number;
  discount_type: "amount" | "percentage";
  discount_value: number;
  gst_percentage: number;
  discount_amount?: number;
  taxable_amount?: number;
  tax_amount?: number;
  total_amount?: number;
};

export type QuoteFormValues = {
  id?: string;
  quotation_number?: string;
  latest_version?: number;
  quotation_date?: string;
  valid_until?: string;
  customer_id?: string;
  lead_id?: string | null;
  opportunity_id?: string | null;
  project_id?: string;
  sales_person?: string;
  payment_terms_id?: string;
  delivery_terms?: string | null;
  notes?: string | null;
  terms_conditions?: string | null;
  status?: string;
};

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(value);
}

function newQuoteItem(): QuoteItem {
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

export function QuotationForm({
  quote,
  initialItems,
  customers,
  projects,
  leads,
  opportunities,
  products,
  paymentTerms,
  salesPeople,
  today,
  error,
}: {
  quote?: QuoteFormValues;
  initialItems?: QuoteItem[];
  customers: QuoteCustomerOption[];
  projects: QuoteProjectOption[];
  leads: QuoteLeadOption[];
  opportunities: QuoteOpportunityOption[];
  products: QuoteProductOption[];
  paymentTerms: QuotePaymentTermOption[];
  salesPeople: QuoteSalesPersonOption[];
  today: string;
  error?: string;
}) {
  const [items, setItems] = useState<QuoteItem[]>(initialItems?.length ? initialItems : [newQuoteItem()]);
  const [customerId, setCustomerId] = useState(quote?.customer_id ?? "");
  const [leadId, setLeadId] = useState(quote?.lead_id ?? "");
  const [opportunityId, setOpportunityId] = useState(quote?.opportunity_id ?? "");
  const [projectId, setProjectId] = useState(quote?.project_id ?? "");
  const selectedCustomer = customers.find((customer) => customer.id === customerId);
  const units = [...new Set([...PRODUCT_UNITS, ...products.map((product) => product.unit)])];
  const totals = useMemo(() => items.reduce((total, item) => {
    const gross = roundMoney(Number(item.quantity || 0) * Number(item.rate || 0));
    const discount = item.discount_type === "percentage"
      ? roundMoney(gross * Number(item.discount_value || 0) / 100)
      : roundMoney(Number(item.discount_value || 0));
    const taxable = Math.max(0, roundMoney(gross - discount));
    const tax = roundMoney(taxable * Number(item.gst_percentage || 0) / 100);
    return {
      subtotal: total.subtotal + gross,
      discount: total.discount + discount,
      taxable: total.taxable + taxable,
      gst: total.gst + tax,
      grand: total.grand + taxable + tax,
    };
  }, { subtotal: 0, discount: 0, taxable: 0, gst: 0, grand: 0 }), [items]);

  function updateItem(index: number, patch: Partial<QuoteItem>) {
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

  function changeLead(leadId: string) {
    setLeadId(leadId);
    const lead = leads.find((candidate) => candidate.id === leadId);
    if (!lead) {
      setOpportunityId("");
      return;
    }
    setCustomerId(lead.customer_id);
    setProjectId(lead.project_id);
    setOpportunityId("");
  }

  function changeOpportunity(opportunityId: string) {
    setOpportunityId(opportunityId);
    const opportunity = opportunities.find((candidate) => candidate.id === opportunityId);
    if (!opportunity) return;
    setCustomerId(opportunity.customer_id);
    setProjectId(opportunity.project_id);
    setLeadId(opportunity.lead_id);
  }

  function changeCustomer(nextCustomerId: string) {
    setCustomerId(nextCustomerId);
    setLeadId("");
    setOpportunityId("");
  }

  return (
    <form className="admin-form quotation-form" action={saveQuotation}>
      {quote?.id && <input type="hidden" name="id" value={quote.id} />}
      <input type="hidden" name="items_json" value={JSON.stringify(items)} />
      {error && <p className="admin-feedback admin-feedback-error" role="alert">{error}</p>}
      <div className="quotation-number">
        <strong>{quote?.quotation_number ?? "Quotation number generated on save"}</strong>
        {quote?.latest_version && <span>Current version {quote.latest_version}; saving creates a revision.</span>}
      </div>
      <div className="admin-form-grid">
        <label className="admin-field">
          <span>Quotation Date <b aria-hidden="true">*</b></span>
          <input name="quotation_date" type="date" required defaultValue={quote?.quotation_date ?? today} />
        </label>
        <label className="admin-field">
          <span>Valid Until <b aria-hidden="true">*</b></span>
          <input name="valid_until" type="date" required defaultValue={quote?.valid_until ?? ""} />
        </label>
        <label className="admin-field">
          <span>Customer <b aria-hidden="true">*</b></span>
          <select
            name="customer_id"
            required
            value={customerId}
            onChange={(event) => changeCustomer(event.target.value)}
          >
            <option value="">Select customer</option>
            {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span>Lead</span>
          <select name="lead_id" value={leadId} onChange={(event) => changeLead(event.target.value)}>
            <option value="">No linked lead</option>
            {leads.map((lead) => <option key={lead.id} value={lead.id}>{lead.title}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span>Sales Opportunity</span>
          <select name="opportunity_id" value={opportunityId} onChange={(event) => changeOpportunity(event.target.value)}>
            <option value="">No linked opportunity</option>
            {opportunities.map((opportunity) => <option key={opportunity.id} value={opportunity.id}>{opportunity.opportunity_name}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span>Project <b aria-hidden="true">*</b></span>
          <select name="project_id" required value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            <option value="">Select project</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name} · {project.code}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span>Sales Person <b aria-hidden="true">*</b></span>
          <select name="sales_person" required defaultValue={quote?.sales_person ?? salesPeople[0]?.id ?? ""}>
            {salesPeople.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span>Payment Terms <b aria-hidden="true">*</b></span>
          <select name="payment_terms_id" required defaultValue={quote?.payment_terms_id ?? ""}>
            <option value="">Select payment terms</option>
            {paymentTerms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span>Quotation Status</span>
          <select name="status" defaultValue={quote?.status ?? "Draft"}>
            {QUOTATION_STATUSES.map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span>Contact Person (from customer)</span>
          <input readOnly value={selectedCustomer?.contact_person || selectedCustomer?.name || ""} />
        </label>
        <label className="admin-field">
          <span>Mobile Number (from customer)</span>
          <input readOnly value={selectedCustomer?.mobile_number ?? ""} />
        </label>
      </div>
      <label className="admin-field">
        <span>Billing Address (from customer)</span>
        <textarea className="admin-textarea" rows={2} readOnly value={selectedCustomer?.address ?? ""} />
      </label>
      <label className="admin-field">
        <span>Delivery Terms</span>
        <input name="delivery_terms" maxLength={1000} defaultValue={quote?.delivery_terms ?? ""} />
      </label>
      <label className="admin-field">
        <span>Notes</span>
        <textarea className="admin-textarea" name="notes" rows={2} maxLength={3000} defaultValue={quote?.notes ?? ""} />
      </label>
      <label className="admin-field">
        <span>Terms &amp; Conditions</span>
        <textarea className="admin-textarea" name="terms_conditions" rows={4} maxLength={5000} defaultValue={quote?.terms_conditions ?? ""} />
      </label>

      <div className="quotation-items-heading">
        <div><h2>Quotation Items</h2><p>Rates exclude GST. Item discounts are applied before GST.</p></div>
        <button className="secondary-button" type="button" onClick={() => setItems((current) => [...current, newQuoteItem()])}>Add Item</button>
      </div>
      <div className="quotation-items-list">
        {items.map((item, index) => {
          const gross = roundMoney(Number(item.quantity || 0) * Number(item.rate || 0));
          const discount = item.discount_type === "percentage"
            ? roundMoney(gross * Number(item.discount_value || 0) / 100)
            : roundMoney(Number(item.discount_value || 0));
          const taxable = Math.max(0, roundMoney(gross - discount));
          const tax = roundMoney(taxable * Number(item.gst_percentage || 0) / 100);
          const total = taxable + tax;
          return (
            <section className="quotation-item-card" key={index}>
              <div className="quotation-item-card-heading">
                <strong>Item {index + 1}</strong>
                {items.length > 1 && <button className="table-action employee-delete-action" type="button" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>}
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
                  <input
                    required
                    maxLength={500}
                    value={item.description}
                    onChange={(event) => updateItem(index, { description: event.target.value })}
                  />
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
                  <select value={item.discount_type} onChange={(event) => updateItem(index, { discount_type: event.target.value as QuoteItem["discount_type"] })}>
                    {DISCOUNT_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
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
              <div className="quotation-item-total">
                <span>Discount: {money(discount)}</span>
                <span>Taxable: {money(taxable)}</span>
                <span>Tax: {money(tax)}</span>
                <strong>Total: {money(total)}</strong>
              </div>
            </section>
          );
        })}
      </div>
      <section className="quotation-total-summary">
        <p><span>Subtotal</span><strong>{money(totals.subtotal)}</strong></p>
        <p><span>Discount Amount</span><strong>{money(totals.discount)}</strong></p>
        <p><span>Taxable Amount</span><strong>{money(totals.taxable)}</strong></p>
        <p><span>GST Amount</span><strong>{money(totals.gst)}</strong></p>
        <p className="quotation-grand-total"><span>Grand Total</span><strong>{money(totals.grand)}</strong></p>
      </section>
      {!products.length && (
        <p className="admin-feedback admin-feedback-error">
          No catalog items are active. Add products in <Link href="/dashboard/products-services">Products / Services</Link> or enter custom item descriptions.
        </p>
      )}
      {!paymentTerms.length && (
        <p className="admin-feedback admin-feedback-error">
          Add an active payment term in <Link href="/dashboard/payment-terms">Payment Terms</Link> before saving this quotation.
        </p>
      )}
      <div className="admin-form-actions">
        <button className="primary-button" type="submit" disabled={!paymentTerms.length || !salesPeople.length}>
          {quote?.id ? "Save Revision" : "Create Quotation"}
        </button>
        <Link className="secondary-button" href="/dashboard/quotation">Cancel</Link>
      </div>
    </form>
  );
}
