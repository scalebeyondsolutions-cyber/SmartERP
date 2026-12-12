import { notFound } from "next/navigation";
import { PageHeader, TextField, FormFeedback } from "@/components/admin-ui";
import { saveOrganization } from "@/app/dashboard/admin-actions";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function EditOrganizationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requireAppProfile(["superadmin"]);
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const [{ data: organization, error }, { data: modules, error: modulesError }, { data: selected, error: selectedError }, feedback] =
    await Promise.all([
      supabase.from("organizations").select("*").eq("id", id).maybeSingle(),
      supabase.from("modules").select("id, name").eq("is_active", true).order("sort_order"),
      supabase.from("organization_modules").select("module_id").eq("organization_id", id),
      searchParams,
    ]);
  throwIfSupabaseError(error, "Organization lookup");
  throwIfSupabaseError(modulesError, "Module list");
  throwIfSupabaseError(selectedError, "Organization module lookup");
  if (!organization) notFound();
  const selectedIds = new Set((selected ?? []).map((item) => item.module_id));

  return (
    <div className="dashboard-content">
      <PageHeader title="Edit Organization" description={`Update ${organization.name} and its available modules.`} />
      <FormFeedback error={feedback.error} saved={feedback.saved} />
      <form className="admin-form" action={saveOrganization} encType="multipart/form-data">
        <input type="hidden" name="id" value={organization.id} />
        <div className="admin-form-grid">
          <TextField label="Code" name="code" defaultValue={organization.code} required />
          <TextField label="Name" name="name" defaultValue={organization.name} required />
          <TextField label="Address Line 1" name="address_line_1" defaultValue={organization.address_line_1} />
          <TextField label="Address Line 2" name="address_line_2" defaultValue={organization.address_line_2} />
          <TextField label="Location" name="location" defaultValue={organization.location} />
          <TextField label="Country" name="country" defaultValue={organization.country} />
          <TextField label="State" name="state" defaultValue={organization.state} />
          <TextField label="District" name="district" defaultValue={organization.district} />
          <TextField label="PinCode" name="pincode" defaultValue={organization.pincode} />
          <TextField label="Mobile No" name="mobile_no" defaultValue={organization.mobile_no} />
          <TextField label="Email Id" name="email" type="email" defaultValue={organization.email} />
          <TextField label="Contact Person" name="contact_person" defaultValue={organization.contact_person} />
          <TextField label="Contact No" name="contact_no" defaultValue={organization.contact_no} />
          <TextField label="GST" name="gst" defaultValue={organization.gst} />
          <TextField label="PAN" name="pan" defaultValue={organization.pan} />
          <TextField label="MSME" name="msme" defaultValue={organization.msme} />
        </div>
        <fieldset className="admin-fieldset">
          <legend>Modules</legend>
          <div className="admin-check-grid">
            {(modules ?? []).map((module) => (
              <label className="admin-check" key={module.id}>
                <input type="checkbox" name="module_ids" value={module.id} defaultChecked={selectedIds.has(module.id)} />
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
          <input type="checkbox" name="is_active" defaultChecked={organization.is_active} />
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
