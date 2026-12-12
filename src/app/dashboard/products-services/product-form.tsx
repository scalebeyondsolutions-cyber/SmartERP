import Link from "next/link";
import { saveProductService } from "@/app/dashboard/sales-actions";
import { PRODUCT_UNITS } from "@/lib/sales-options";
import { FormFeedback, PageHeader } from "@/components/admin-ui";

export type ProductService = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  unit: string;
  rate: number;
  gst_percentage: number;
  is_active: boolean;
};

export function ProductServiceForm({
  product,
  error,
  saved,
}: {
  product?: ProductService;
  error?: string;
  saved?: string;
}) {
  return (
    <div className="dashboard-content">
      <PageHeader
        title={product ? "Edit Product / Service" : "Add Product / Service"}
        description="Maintain the catalog used by quotations."
      />
      <FormFeedback error={error} saved={saved} />
      <form className="admin-form" action={saveProductService}>
        {product && <input type="hidden" name="id" value={product.id} />}
        <div className="admin-form-grid">
          <label className="admin-field">
            <span>Name <b aria-hidden="true">*</b></span>
            <input name="name" required maxLength={200} defaultValue={product?.name ?? ""} />
          </label>
          <label className="admin-field">
            <span>Code <b aria-hidden="true">*</b></span>
            <input name="code" required maxLength={50} defaultValue={product?.code ?? ""} />
          </label>
          <label className="admin-field">
            <span>Unit <b aria-hidden="true">*</b></span>
            <select name="unit" required defaultValue={product?.unit ?? "Each"}>
              {PRODUCT_UNITS.map((unit) => <option key={unit}>{unit}</option>)}
              {product && !PRODUCT_UNITS.includes(product.unit as typeof PRODUCT_UNITS[number]) && <option>{product.unit}</option>}
            </select>
          </label>
          <label className="admin-field">
            <span>Base Rate (INR) <b aria-hidden="true">*</b></span>
            <input name="rate" type="number" required min={0} step="0.01" defaultValue={product?.rate ?? 0} />
          </label>
          <label className="admin-field">
            <span>GST Percentage <b aria-hidden="true">*</b></span>
            <input name="gst_percentage" type="number" required min={0} max={100} step="0.01" defaultValue={product?.gst_percentage ?? 0} />
          </label>
          <label className="admin-check admin-active-check">
            <input name="is_active" type="checkbox" defaultChecked={product?.is_active ?? true} />
            <span>Active</span>
          </label>
        </div>
        <label className="admin-field">
          <span>Description</span>
          <textarea className="admin-textarea" name="description" rows={3} maxLength={2000} defaultValue={product?.description ?? ""} />
        </label>
        <div className="admin-form-actions">
          <button className="primary-button" type="submit">Save Product / Service</button>
          <Link className="secondary-button" href="/dashboard/products-services">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
