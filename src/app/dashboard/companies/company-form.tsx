"use client";

import { useState } from "react";
import { saveCompany } from "@/app/dashboard/admin-actions";
import { INDIAN_STATES_AND_UTS } from "@/lib/crm-options";

type OrganizationOption = { id: string; name: string };
type ModuleOption = { id: string; name: string; organization_id: string };
type CompanyValues = {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  address_line_1: string | null;
  address_line_2: string | null;
  location: string | null;
  country: string | null;
  state: string | null;
  district: string | null;
  pincode: string | null;
  mobile_no: string | null;
  email: string | null;
  contact_person: string | null;
  contact_no: string | null;
  gst: string | null;
  pan: string | null;
  msme: string | null;
  license_valid_from: string | null;
  license_valid_to: string | null;
  is_active: boolean;
};

const fields = [
  ["code", "Code", true],
  ["name", "Name", true],
  ["address_line_1", "Address Line 1", false],
  ["address_line_2", "Address Line 2", false],
  ["location", "Location", false],
  ["country", "Country", false],
  ["district", "District", false],
  ["pincode", "PinCode", false],
  ["mobile_no", "Mobile No", false],
  ["email", "Email Id", false],
  ["contact_person", "Contact Person", false],
  ["contact_no", "Contact No", false],
  ["gst", "GST", false],
  ["pan", "PAN", false],
  ["msme", "MSME", false],
  ["license_valid_from", "License Valid From", false],
  ["license_valid_to", "License Valid To", false],
] as const;

export function CompanyForm({
  organizations,
  modules,
  selectedModuleIds = [],
  company,
}: {
  organizations: OrganizationOption[];
  modules: ModuleOption[];
  selectedModuleIds?: string[];
  company?: CompanyValues;
}) {
  const [organizationId, setOrganizationId] = useState(company?.organization_id ?? organizations[0]?.id ?? "");
  const selectedModules = new Set(selectedModuleIds);

  return (
    <form className="admin-form" action={saveCompany} encType="multipart/form-data">
      {company && (
        <>
          <input type="hidden" name="id" value={company.id} />
          <input type="hidden" name="organization_id" value={company.organization_id} />
          <input type="hidden" name="code" value={company.code} />
        </>
      )}
      <div className="admin-form-grid">
        <label className="admin-field">
          <span>Organization <b aria-hidden="true">*</b></span>
          <select
            name={company ? undefined : "organization_id"}
            value={organizationId}
            onChange={(event) => setOrganizationId(event.target.value)}
            disabled={Boolean(company)}
            required
          >
            <option value="">Select organization</option>
            {organizations.map((organization) => (
              <option key={organization.id} value={organization.id}>{organization.name}</option>
            ))}
          </select>
        </label>
        {company && (
          <label className="admin-field">
            <span>Code <b aria-hidden="true">*</b></span>
            <input value={company.code} disabled />
          </label>
        )}
        {fields.filter(([name]) => name !== "code" || !company).map(([name, label, required]) => (
          <label className="admin-field" key={name}>
            <span>{label}{required && <b aria-hidden="true"> *</b>}</span>
            <input
              name={name}
              type={name === "email" ? "email" : name.startsWith("license_valid_") ? "date" : "text"}
              defaultValue={company?.[name] ?? ""}
              required={required}
            />
          </label>
        ))}
        <label className="admin-field">
          <span>State</span>
          <select name="state" defaultValue={company?.state ?? ""}>
            <option value="">Select state</option>
            {company?.state && !INDIAN_STATES_AND_UTS.some((state) => state === company.state) && (
              <option value={company.state}>{company.state}</option>
            )}
            {INDIAN_STATES_AND_UTS.map((state) => <option key={state}>{state}</option>)}
          </select>
        </label>
      </div>
      <fieldset className="admin-fieldset">
        <legend>Modules</legend>
        <div className="admin-check-grid">
          {modules.filter((module) => module.organization_id === organizationId).map((module) => (
            <label className="admin-check" key={module.id}>
              <input
                type="checkbox"
                name="module_ids"
                value={module.id}
                defaultChecked={selectedModules.has(module.id)}
              />
              <span>{module.name}</span>
            </label>
          ))}
          {!modules.some((module) => module.organization_id === organizationId) && (
            <p className="muted admin-inline-note">No modules are enabled for this organization.</p>
          )}
        </div>
      </fieldset>
      <label className="admin-field">
        <span>Logo - File Upload</span>
        <input name="logo" type="file" accept="image/png,image/jpeg,image/webp" />
      </label>
      <label className="admin-check admin-active-check">
        <input type="checkbox" name="is_active" defaultChecked={company?.is_active ?? true} />
        <span>Is Active</span>
      </label>
      {!company && <p className="admin-help">A company administrator will be created as <code>admin.{`{company_code}`}</code> with the temporary password <code>admin@123</code>.</p>}
      <div className="admin-form-actions">
        <button className="primary-button" type="submit">{company ? "Save Company" : "Save Company"}</button>
        <a className="secondary-button" href="/dashboard/companies">Cancel</a>
      </div>
    </form>
  );
}
