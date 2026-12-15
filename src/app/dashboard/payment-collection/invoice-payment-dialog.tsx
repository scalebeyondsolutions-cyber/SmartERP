"use client";

import { useEffect, useRef, useState } from "react";
import { recordInvoicePayment } from "@/app/dashboard/sales-transaction-actions";
import { INVOICE_PAYMENT_MODES } from "@/lib/invoice-options";

export function InvoicePaymentDialog({
  invoice,
  employees,
  today,
  defaultReceivedBy,
  returnPath,
  hideTrigger = false,
  autoOpen = false,
}: {
  invoice: {
    id: string;
    invoice_number: string;
    customer_name: string;
    balance_amount: number | string;
  };
  employees: { id: string; name: string }[];
  today: string;
  defaultReceivedBy: string;
  returnPath?: string;
  hideTrigger?: boolean;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(autoOpen);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);

  return (
    <>
      {!hideTrigger && (
        <button className="table-action" type="button" onClick={() => setOpen(true)}>
          Payment
        </button>
      )}
      <dialog
        ref={dialog}
        className="invoice-payment-dialog"
        aria-labelledby={`payment-title-${invoice.id}`}
        onCancel={() => setOpen(false)}
        onClose={() => setOpen(false)}
      >
        <div className="invoice-payment-dialog-heading">
          <div>
            <h2 id={`payment-title-${invoice.id}`}>Record Payment</h2>
            <p>{invoice.invoice_number} · {invoice.customer_name}</p>
          </div>
          <button className="secondary-button" type="button" onClick={() => setOpen(false)} aria-label="Close payment dialog">
            Close
          </button>
        </div>
        {!employees.length && (
          <p className="admin-feedback admin-feedback-error">Add an active employee before recording a payment.</p>
        )}
        <form className="admin-form invoice-payment-dialog-form" action={recordInvoicePayment}>
          <input type="hidden" name="invoice_id" value={invoice.id} />
          {returnPath && <input type="hidden" name="return_path" value={returnPath} />}
          <div className="admin-form-grid">
            <label className="admin-field">
              <span>Payment Mode</span>
              <select name="payment_mode" required defaultValue={INVOICE_PAYMENT_MODES[0]}>
                {INVOICE_PAYMENT_MODES.map((mode) => <option key={mode}>{mode}</option>)}
              </select>
            </label>
            <label className="admin-field">
              <span>Amount (INR)</span>
              <input
                name="payment_amount"
                type="number"
                min="0.01"
                max={Number(invoice.balance_amount)}
                step="0.01"
                required
                defaultValue={Number(invoice.balance_amount).toFixed(2)}
              />
            </label>
            <label className="admin-field">
              <span>Payment Date</span>
              <input name="payment_date" type="date" max={today} required defaultValue={today} />
            </label>
            <label className="admin-field">
              <span>Received By</span>
              <select name="received_by" required defaultValue={defaultReceivedBy}>
                {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
              </select>
            </label>
            <label className="admin-field">
              <span>Transaction Reference</span>
              <input name="transaction_reference" maxLength={150} />
            </label>
            <label className="admin-field">
              <span>Remarks</span>
              <input name="remarks" maxLength={500} />
            </label>
          </div>
          <div className="invoice-payment-dialog-balance">
            Balance due: <strong>INR {Number(invoice.balance_amount).toFixed(2)}</strong>
          </div>
          <div className="admin-form-actions">
            <button className="primary-button" type="submit" disabled={!employees.length}>Record Payment</button>
            <button className="secondary-button" type="button" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
