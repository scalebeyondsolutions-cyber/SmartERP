import Link from "next/link";
import { savePaymentTerm } from "@/app/dashboard/sales-actions";
import { FormFeedback, PageHeader } from "@/components/admin-ui";

export type PaymentTerm = {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
};

export function PaymentTermForm({
  paymentTerm,
  error,
  saved,
}: {
  paymentTerm?: PaymentTerm;
  error?: string;
  saved?: string;
}) {
  return (
    <div className="dashboard-content">
      <PageHeader
        title={paymentTerm ? "Edit Payment Terms" : "Add Payment Terms"}
        description="Maintain payment terms available on quotations."
      />
      <FormFeedback error={error} saved={saved} />
      <form className="admin-form" action={savePaymentTerm}>
        {paymentTerm && <input type="hidden" name="id" value={paymentTerm.id} />}
        <div className="admin-form-grid">
          <label className="admin-field">
            <span>Payment Term <b aria-hidden="true">*</b></span>
            <input name="name" required maxLength={150} defaultValue={paymentTerm?.name ?? ""} />
          </label>
          <label className="admin-check admin-active-check">
            <input name="is_active" type="checkbox" defaultChecked={paymentTerm?.is_active ?? true} />
            <span>Active</span>
          </label>
        </div>
        <label className="admin-field">
          <span>Description</span>
          <textarea className="admin-textarea" name="description" rows={3} maxLength={1000} defaultValue={paymentTerm?.description ?? ""} />
        </label>
        <div className="admin-form-actions">
          <button className="primary-button" type="submit">Save Payment Terms</button>
          <Link className="secondary-button" href="/dashboard/payment-terms">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
