import { PageHeader, TextField, FormFeedback } from "@/components/admin-ui";
import { saveOrganization } from "@/app/dashboard/admin-actions";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function NewOrganizationPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireAppProfile(["superadmin"]);
  const supabase = await createSupabaseServerClient();
  const { data: modules, error } = await supabase
    .from("modules")
    .select("id, name")
    .eq("is_active", true)
    .order("sort_order");
  throwIfSupabaseError(error, "Module list");
  const params = await searchParams;

  return (
    <div className="dashboard-content">
      <PageHeader title="Add Organization" description="Enter the organization details and choose its available modules." />
      <FormFeedback error={params.error} />
      <form className="admin-form" action={saveOrganization} encType="multipart/form-data">
        <div className="admin-form-grid">
          <TextField label="Code" name="code" required />
          <TextField label="Name" name="name" required />
          <TextField label="Address Line 1" name="address_line_1" />
          <TextField label="Address Line 2" name="address_line_2" />
          <TextField label="Location" name="location" />
          <TextField label="Country" name="country" />
          <TextField label="State" name="state" />
          <TextField label="District" name="district" />
          <TextField label="PinCode" name="pincode" />
          <TextField label="Mobile No" name="mobile_no" />
          <TextField label="Email Id" name="email" type="email" />
          <TextField label="Contact Person" name="contact_person" />
          <TextField label="Contact No" name="contact_no" />
          <TextField label="GST" name="gst" />
          <TextField label="PAN" name="pan" />
          <TextField label="MSME" name="msme" />
        </div>
        <fieldset className="admin-fieldset">
          <legend>Modules</legend>
          <div className="admin-check-grid">
            {(modules ?? []).map((module) => (
              <label className="admin-check" key={module.id}>
                <input type="checkbox" name="module_ids" value={module.id} />
                <span>{module.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="admin-field">
          <span>Logo - File Upload</span>
          <input name="logo" type="file" accept="image/png,image/jpeg,image/webp" />
        </label>
        <label className="admin-check admin-active-check">
          <input type="checkbox" name="is_active" defaultChecked />
          <span>Is Active</span>
        </label>
        <div className="admin-form-actions">
          <button className="primary-button" type="submit">Save Organization</button>
          <a className="secondary-button" href="/dashboard/organizations">Cancel</a>
        </div>
      </form>
    </div>
  );
}
