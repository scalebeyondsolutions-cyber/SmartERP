import Link from "next/link";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { registerCustomer } from "@/app/dashboard/crm-actions";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { getCompanyEmployeeOptions } from "@/lib/crm-data";
import { crmRecordNumber, CUSTOMER_SOURCES, CUSTOMER_STATUSES, CUSTOMER_TYPES, INDIAN_STATES_AND_UTS } from "@/lib/crm-options";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function CustomerRegistrationPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string; customerId?: string }>;
}) {
  const { user, profile } = await requireCompanyPageAccess("/dashboard/add-customer");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const supabase = await createSupabaseServerClient();
  const [{ data: categories, error }, employees, params] = await Promise.all([
    supabase
      .from("customer_categories")
      .select("id, name")
      .eq("company_id", profile.company_id)
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
    getCompanyEmployeeOptions(profile.company_id),
    searchParams,
  ]);
  throwIfSupabaseError(error, "Customer category list");
  const selectedCustomerId = params.customerId;
  const displayId = selectedCustomerId ? crmRecordNumber("CUST", selectedCustomerId) : null;

  return (
    <div className="dashboard-content">
      <PageHeader title="Add Customer" description="Register the customer from a marketing visit. Lead creation is a separate step." />
      <FormFeedback error={params.error} saved={params.saved} />
      {selectedCustomerId && (
        <div className="admin-feedback admin-feedback-success crm-created-record">
          Customer ID: <strong>{displayId}</strong>
          <Link className="table-action" href={`/dashboard/add-new-lead?customerId=${encodeURIComponent(selectedCustomerId)}`}>
            Create a lead for this customer
          </Link>
        </div>
      )}
      {!categories?.length && (
        <p className="admin-feedback admin-feedback-error">
          Add an active customer category before registering a customer.
          {profile.role === "company_admin" && <> <Link href="/dashboard/customer-categories">Manage customer categories</Link>.</>}
        </p>
      )}
      <form className="admin-form" action={registerCustomer}>
        <div className="admin-form-grid">
          <label className="admin-field">
            <span>Customer Type <b aria-hidden="true">*</b></span>
            <select name="customer_type" required defaultValue="Individual">
              {CUSTOMER_TYPES.map((type) => <option key={type}>{type}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Customer Name <b aria-hidden="true">*</b></span>
            <input name="customer_name" required maxLength={200} />
          </label>
          <label className="admin-field">
            <span>Company / Institution Name</span>
            <input name="company_institution_name" maxLength={200} />
          </label>
          <label className="admin-field">
            <span>Contact Person</span>
            <input name="contact_person" maxLength={200} />
          </label>
          <label className="admin-field">
            <span>Mobile Number <b aria-hidden="true">*</b></span>
            <input name="mobile_number" type="tel" inputMode="tel" required maxLength={30} />
          </label>
          <label className="admin-field">
            <span>Alternate Mobile</span>
            <input name="alternate_mobile" type="tel" inputMode="tel" maxLength={30} />
          </label>
          <label className="admin-field">
            <span>Email Address</span>
            <input name="email_address" type="email" maxLength={254} />
          </label>
          <label className="admin-field">
            <span>City</span>
            <input name="city" maxLength={120} />
          </label>
          <label className="admin-field">
            <span>District</span>
            <input name="district" maxLength={120} />
          </label>
          <label className="admin-field">
            <span>State <b aria-hidden="true">*</b></span>
            <select name="state" required defaultValue="">
              <option value="" disabled>Select state / union territory</option>
              {INDIAN_STATES_AND_UTS.map((state) => <option key={state}>{state}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Pincode</span>
            <input name="pincode" inputMode="numeric" maxLength={10} />
          </label>
          <label className="admin-field">
            <span>Customer Category <b aria-hidden="true">*</b></span>
            <select name="category_id" required defaultValue="">
              <option value="" disabled>Select category</option>
              {(categories ?? []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Lead Source <b aria-hidden="true">*</b></span>
            <select name="lead_source" required defaultValue="Field Visit">
              {CUSTOMER_SOURCES.map((source) => <option key={source}>{source}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Visited By <b aria-hidden="true">*</b></span>
            <select name="visited_by" required defaultValue={user.id}>
              {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Visit Date <b aria-hidden="true">*</b></span>
            <input name="visit_date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
          </label>
          <label className="admin-field">
            <span>Next Visit Date</span>
            <input name="next_visit_date" type="date" />
          </label>
          <label className="admin-field">
            <span>Customer Status <b aria-hidden="true">*</b></span>
            <select name="status" defaultValue="Active">
              {CUSTOMER_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
        </div>
        <label className="admin-field">
          <span>Address</span>
          <textarea className="admin-textarea" name="address" rows={3} maxLength={1000} />
        </label>
        <label className="admin-field">
          <span>Visit Notes</span>
          <textarea className="admin-textarea" name="visit_notes" rows={3} maxLength={4000} />
        </label>
        <p className="admin-help">Created By is recorded automatically as the signed-in user. Created Date is generated by the database.</p>
        <div className="admin-form-actions">
          <button className="primary-button" type="submit" disabled={!categories?.length}>Register Customer</button>
        </div>
      </form>
    </div>
  );
}
