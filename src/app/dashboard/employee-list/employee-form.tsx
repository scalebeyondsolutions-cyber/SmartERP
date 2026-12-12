import Link from "next/link";
import {
  deleteEmployeeEducation,
  saveEmployeeEducation,
} from "@/app/dashboard/employee-actions";
import { FormFeedback } from "@/components/admin-ui";
import { EmployeeDetailsForm } from "@/app/dashboard/employee-list/employee-details-form";

type RoleOption = { id: string; name: string };

export type EmployeeRecord = {
  id: string;
  name: string;
  emp_id: string;
  email: string;
  mobile: string | null;
  designation: string | null;
  department: string | null;
  dob: string | null;
  address: string | null;
  joining_date: string | null;
  employment_type: string;
  employment_status: string;
  business_role_id: string | null;
  photo_url: string | null;
};

export type EducationRecord = {
  id: string;
  degree: string;
  completion_year: number;
  percentage: number;
  college: string;
};

export function EmployeeEditor({
  employee,
  roles,
  activeTab = "details",
  error,
  saved,
  education = [],
  selectedEducation = null,
}: {
  employee?: EmployeeRecord;
  roles: RoleOption[];
  activeTab?: "details" | "education";
  error?: string;
  saved?: string;
  education?: EducationRecord[];
  selectedEducation?: EducationRecord | null;
}) {
  const route = employee ? `/dashboard/employee-list/${employee.id}` : "/dashboard/employee-list/new";

  return (
    <div className="employee-editor">
      {employee && (
        <nav className="employee-tabs" aria-label="Employee sections">
          <Link className={activeTab === "details" ? "is-selected" : ""} href={`${route}?tab=details`}>
            Employee Details
          </Link>
          <Link className={activeTab === "education" ? "is-selected" : ""} href={`${route}?tab=education`}>
            Education
          </Link>
        </nav>
      )}
      <FormFeedback error={error} saved={saved} />
      {activeTab === "education" && employee ? (
        <EducationManager employee={employee} education={education} selectedEducation={selectedEducation} />
      ) : (
        <EmployeeDetailsForm employee={employee} roles={roles} />
      )}
    </div>
  );
}

function EducationManager({
  employee,
  education,
  selectedEducation,
}: {
  employee: EmployeeRecord;
  education: EducationRecord[];
  selectedEducation: EducationRecord | null;
}) {
  const route = `/dashboard/employee-list/${employee.id}`;

  return (
    <section className="admin-panel">
      <h2>Education records</h2>
      <form className="admin-form employee-education-form" action={saveEmployeeEducation}>
        <input type="hidden" name="employee_id" value={employee.id} />
        {selectedEducation && <input type="hidden" name="education_id" value={selectedEducation.id} />}
        <div className="admin-form-grid">
          <label className="admin-field">
            <span>Degree or Qualification <b aria-hidden="true">*</b></span>
            <input name="degree" required maxLength={200} defaultValue={selectedEducation?.degree ?? ""} />
          </label>
          <label className="admin-field">
            <span>Completion Year <b aria-hidden="true">*</b></span>
            <input
              name="completion_year"
              type="number"
              required
              min={1900}
              max={new Date().getFullYear()}
              step={1}
              defaultValue={selectedEducation?.completion_year ?? ""}
            />
          </label>
          <label className="admin-field">
            <span>Percentage <b aria-hidden="true">*</b></span>
            <input name="percentage" type="number" required min={0} max={100} step="0.01" defaultValue={selectedEducation?.percentage ?? ""} />
          </label>
          <label className="admin-field">
            <span>College or Institution <b aria-hidden="true">*</b></span>
            <input name="college" required maxLength={250} defaultValue={selectedEducation?.college ?? ""} />
          </label>
        </div>
        <div className="admin-form-actions">
          <button className="primary-button" type="submit">{selectedEducation ? "Save Education" : "Add Education"}</button>
          {selectedEducation && <Link className="secondary-button" href={`${route}?tab=education`}>Cancel Edit</Link>}
        </div>
      </form>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Degree</th><th>Completion Year</th><th>Percentage</th><th>College</th><th>Actions</th></tr></thead>
          <tbody>
            {education.map((item) => (
              <tr key={item.id}>
                <td>{item.degree}</td>
                <td>{item.completion_year}</td>
                <td>{item.percentage}%</td>
                <td>{item.college}</td>
                <td>
                  <div className="employee-row-actions">
                    <Link className="table-action" href={`${route}?tab=education&education_id=${item.id}`}>Edit</Link>
                    <form action={deleteEmployeeEducation}>
                      <input type="hidden" name="employee_id" value={employee.id} />
                      <input type="hidden" name="education_id" value={item.id} />
                      <button className="table-action employee-delete-action" type="submit">Delete</button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
            {!education.length && <tr><td className="admin-empty-cell" colSpan={5}>No education records have been added.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function EmployeeEducationEditor({
  employee,
  roles,
  education,
  selectedEducation,
  error,
  saved,
}: {
  employee: EmployeeRecord;
  roles: RoleOption[];
  education: EducationRecord[];
  selectedEducation: EducationRecord | null;
  error?: string;
  saved?: string;
}) {
  return (
    <EmployeeEditor
      employee={employee}
      roles={roles}
      activeTab="education"
      error={error}
      saved={saved}
      education={education}
      selectedEducation={selectedEducation}
    />
  );
}
