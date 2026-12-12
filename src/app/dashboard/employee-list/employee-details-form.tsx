"use client";

import { useState } from "react";
import Link from "next/link";
import {
  createEmployeePhotoUpload,
  discardEmployeePhotoUpload,
  saveEmployee,
} from "@/app/dashboard/employee-actions";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { EmployeeRecord } from "@/app/dashboard/employee-list/employee-form";

type RoleOption = { id: string; name: string };

export function EmployeeDetailsForm({
  employee,
  roles,
}: {
  employee?: EmployeeRecord;
  roles: RoleOption[];
}) {
  const [uploadError, setUploadError] = useState("");
  const [submissionStatus, setSubmissionStatus] = useState<"idle" | "uploading" | "saving">("idle");

  async function submitEmployee(formData: FormData) {
    setUploadError("");
    const file = formData.get("image");
    formData.delete("image");
    setSubmissionStatus(file instanceof File && file.size > 0 ? "uploading" : "saving");

    let pendingPath: string | null = null;
    if (file instanceof File && file.size > 0) {
      try {
        const signedUpload = await createEmployeePhotoUpload(file.type, file.size);
        pendingPath = signedUpload.path;
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.storage
          .from("employee-photos")
          .uploadToSignedUrl(signedUpload.path, signedUpload.token, file, {
            contentType: file.type,
          });
        if (error) throw new Error(`Employee photo upload failed: ${error.message}`);
        formData.set("image_upload_path", signedUpload.path);
      } catch (error) {
        if (pendingPath) {
          try {
            await discardEmployeePhotoUpload(pendingPath);
          } catch (cleanupError) {
            const cleanupMessage = cleanupError instanceof Error
              ? cleanupError.message
              : "Temporary photo cleanup failed.";
            console.error("SmartERP temporary employee photo cleanup failed", cleanupMessage);
          }
        }
        setSubmissionStatus("idle");
        setUploadError(error instanceof Error ? error.message : "Unable to upload the employee photo.");
        return;
      }
    }

    setSubmissionStatus("saving");
    await saveEmployee(formData);
  }

  return (
    <form className="admin-form" action={submitEmployee}>
      {employee && <input type="hidden" name="employee_id" value={employee.id} />}
      {uploadError && <p className="admin-feedback admin-feedback-error" role="alert">{uploadError}</p>}
      <div className="admin-form-grid">
        <label className="admin-field">
          <span>Employee Name <b aria-hidden="true">*</b></span>
          <input name="name" required maxLength={200} defaultValue={employee?.name ?? ""} />
        </label>
        <label className="admin-field">
          <span>Employee ID <b aria-hidden="true">*</b></span>
          <input name="emp_id" required maxLength={50} defaultValue={employee?.emp_id ?? ""} />
        </label>
        <label className="admin-field">
          <span>Mobile</span>
          <input name="mobile" type="tel" maxLength={50} defaultValue={employee?.mobile ?? ""} />
        </label>
        <label className="admin-field">
          <span>Employee Role <b aria-hidden="true">*</b></span>
          <select name="employee_role" required defaultValue={employee?.business_role_id ?? ""}>
            <option value="">Select role</option>
            {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span>Designation</span>
          <input name="designation" maxLength={150} defaultValue={employee?.designation ?? ""} />
        </label>
        <label className="admin-field">
          <span>Department</span>
          <input name="department" maxLength={150} defaultValue={employee?.department ?? ""} />
        </label>
        <label className="admin-field">
          <span>Date of Birth</span>
          <input name="dob" type="date" defaultValue={employee?.dob ?? ""} />
        </label>
        <label className="admin-field">
          <span>Joining Date</span>
          <input name="joining_date" type="date" defaultValue={employee?.joining_date ?? ""} />
        </label>
        <label className="admin-field">
          <span>Employment Type</span>
          <select name="employment_type" defaultValue={employee?.employment_type ?? "Full Time"}>
            <option>Full Time</option>
            <option>Probation</option>
            <option>Part-time</option>
            <option>Intern</option>
          </select>
        </label>
        <label className="admin-field">
          <span>Employment Status</span>
          <select name="employment_status" defaultValue={employee?.employment_status ?? "Joined"}>
            <option>Joined</option>
            <option>Relieved</option>
          </select>
        </label>
        <label className="admin-field">
          <span>Email <b aria-hidden="true">*</b></span>
          <input name="email" type="email" required maxLength={254} defaultValue={employee?.email ?? ""} />
        </label>
        <label className="admin-field">
          <span>{employee ? "Replacement Password" : "Temporary Password"}{!employee && <b aria-hidden="true"> *</b>}</span>
          <input name="password" type="password" autoComplete="new-password" minLength={8} required={!employee} />
        </label>
      </div>
      <label className="admin-field">
        <span>Address</span>
        <textarea className="admin-textarea" name="address" rows={3} maxLength={2000} defaultValue={employee?.address ?? ""} />
      </label>
      {employee?.photo_url && (
        <p className="admin-help">
          Current photo: <a href={employee.photo_url} target="_blank" rel="noreferrer">View employee photo</a>
        </p>
      )}
      <label className="admin-field">
        <span>Employee Photo (JPG, PNG, or WebP; up to 5 MB)</span>
        <input name="image" type="file" accept="image/jpeg,image/png,image/webp" />
      </label>
      <p className="admin-help">
        {employee
          ? "Leave the password blank to keep the current password. Email changes update the employee login."
          : "This creates an employee login using the email address and temporary password."}
      </p>
      <div className="admin-form-actions">
        <button className="primary-button" type="submit" disabled={submissionStatus !== "idle"}>
          {submissionStatus === "uploading"
            ? "Uploading Photo..."
            : submissionStatus === "saving"
              ? "Saving Employee..."
              : employee ? "Save Employee" : "Add Employee"}
        </button>
        <Link className="secondary-button" href="/dashboard/employee-list">Cancel</Link>
      </div>
    </form>
  );
}
