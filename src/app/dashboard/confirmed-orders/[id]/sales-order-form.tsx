"use client";

import { useState } from "react";
import { updateSalesOrder } from "@/app/dashboard/sales-transaction-actions";

const ORDER_STATUSES = ["Confirmed", "Processing", "Completed", "Cancelled"] as const;

export function SalesOrderForm({
  order,
}: {
  order: {
    id: string;
    order_number: string;
    quotation_number: string;
    customer_id: string;
    customer_name: string;
    customer_state: string;
    project_id: string;
    project_name: string;
    sales_person_name: string;
    order_date: string;
    order_value: number | string;
    advance_amount: number | string;
    balance_amount: number | string;
    payment_terms: string;
    expected_delivery_date: string | null;
    order_status: string;
    confirmation_notes: string | null;
  };
}) {
  const orderValue = Number(order.order_value);
  const [advance, setAdvance] = useState(String(order.advance_amount));
  const advanceValue = Number(advance);
  const balance = Number.isFinite(advanceValue)
    ? orderValue - advanceValue
    : Number(order.balance_amount);

  return (
    <form className="admin-panel admin-form" action={updateSalesOrder}>
      <input type="hidden" name="id" value={order.id} />
      <div className="admin-form-grid">
        <label className="admin-field"><span>Order ID</span><input readOnly value={order.id} /></label>
        <label className="admin-field"><span>Order Number</span><input readOnly value={order.order_number} /></label>
        <label className="admin-field"><span>Quotation</span><input readOnly value={order.quotation_number} /></label>
        <label className="admin-field"><span>Customer ID</span><input readOnly value={order.customer_id} /></label>
        <label className="admin-field"><span>Customer</span><input readOnly value={order.customer_name} /></label>
        <label className="admin-field"><span>Customer State</span><input readOnly value={order.customer_state} /></label>
        <label className="admin-field"><span>Project ID</span><input readOnly value={order.project_id} /></label>
        <label className="admin-field"><span>Project</span><input readOnly value={order.project_name} /></label>
        <label className="admin-field"><span>Sales Person</span><input readOnly value={order.sales_person_name} /></label>
        <label className="admin-field"><span>Order Date</span><input readOnly value={order.order_date} /></label>
        <label className="admin-field"><span>Order Value (INR)</span><input readOnly value={orderValue.toFixed(2)} /></label>
        <label className="admin-field"><span>Advance Amount (INR)</span>
          <input
            name="advance_amount"
            type="number"
            min={0}
            max={orderValue}
            step="0.01"
            required
            value={advance}
            onChange={(event) => setAdvance(event.target.value)}
          />
        </label>
        <label className="admin-field"><span>Balance Amount (INR)</span><input readOnly value={balance.toFixed(2)} /></label>
        <label className="admin-field"><span>Payment Terms</span><input readOnly value={order.payment_terms} /></label>
        <label className="admin-field"><span>Expected Delivery Date</span><input type="date" name="expected_delivery_date" defaultValue={order.expected_delivery_date ?? ""} /></label>
        <label className="admin-field"><span>Order Status</span>
          <select name="order_status" defaultValue={order.order_status}>
            {ORDER_STATUSES.map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
      </div>
      <label className="admin-field">
        <span>Confirmation Notes</span>
        <textarea className="admin-textarea" name="confirmation_notes" rows={3} maxLength={3000} defaultValue={order.confirmation_notes ?? ""} />
      </label>
      <div className="admin-form-actions">
        <button className="primary-button" type="submit">Save Order</button>
      </div>
    </form>
  );
}
