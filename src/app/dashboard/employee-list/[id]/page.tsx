import { notFound } from "next/navigation";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import {
  EmployeeEditor,
  EmployeeEducationEditor,
  type EducationRecord,
  type EmployeeRecord,
} from "@/app/dashboard/employee-list/employee-form";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function EditEmployeePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; education_id?: string; error?: string; saved?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/employee-list", ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const { id } = await params;
  const query = await searchParams;

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return (
      <div className="dashboard-content">
        <PageHeader title="Edit Employee" description="Update employee details, login, and education records." />
        <FormFeedback error="Set SUPABASE_SERVICE_ROLE_KEY on the server to manage employee accounts." />
      </div>
    );
  }

  const db = createSupabaseAdminClient();
  const [{ data: employeeData, error }, { data: roles, error: rolesError }] = await Promise.all([
    db.from("employees")
      .select("id, user_id, company_id, name, emp_id, email, mobile, designation, department, dob, address, joining_date, employment_type, employment_status, image_path")
      .eq("id", id)
      .eq("company_id", profile.company_id)
      .maybeSingle(),
    db.from("roles").select("id, name").eq("company_id", profile.company_id).order("name"),
  ]);
  throwIfSupabaseError(error, "Employee lookup");
  throwIfSupabaseError(rolesError, "Employee role list");
  if (!employeeData) notFound();

  const [{ data: account, error: accountError }, photoResult] = await Promise.all([
    db.from("profiles")
      .select("user_id, business_role_id")
      .eq("user_id", employeeData.user_id)
      .eq("company_id", profile.company_id)
      .maybeSingle(),
    employeeData.image_path
      ? db.storage.from("employee-photos").createSignedUrl(employeeData.image_path, 3600)
      : Promise.resolve({ data: null, error: null }),
  ]);
  throwIfSupabaseError(accountError, "Employee role lookup");
  throwIfSupabaseError(photoResult.error, "Employee photo lookup");

  const employee: EmployeeRecord = {
    id: employeeData.id,
    name: employeeData.name,
    emp_id: employeeData.emp_id,
    email: employeeData.email,
    mobile: employeeData.mobile,
    designation: employeeData.designation,
    department: employeeData.department,
    dob: employeeData.dob,
    address: employeeData.address,
    joining_date: employeeData.joining_date,
    employment_type: employeeData.employment_type,
    employment_status: employeeData.employment_status,
    business_role_id: account?.business_role_id ?? null,
    photo_url: photoResult.data?.signedUrl ?? null,
  };
  const showEducation = query.tab === "education";

  if (showEducation) {
    const { data: education, error: educationError } = await db
      .from("employee_education")
      .select("id, degree, completion_year, percentage, college")
      .eq("employee_id", employee.id)
      .eq("company_id", profile.company_id)
      .order("completion_year", { ascending: false });
    throwIfSupabaseError(educationError, "Employee education list");
    const educationRecords = (education ?? []) as EducationRecord[];
    const selectedEducation = query.education_id
      ? educationRecords.find((record) => record.id === query.education_id) ?? null
      : null;
    if (query.education_id && !selectedEducation) notFound();

    return (
      <div className="dashboard-content">
        <PageHeader title={`Education — ${employee.name}`} description="Add and maintain this employee's education records." />
        <EmployeeEducationEditor
          employee={employee}
          roles={roles ?? []}
          education={educationRecords}
          selectedEducation={selectedEducation}
          error={query.error}
          saved={query.saved}
        />
      </div>
    );
  }

  return (
    <div className="dashboard-content">
      <PageHeader title="Edit Employee" description="Update employee details and company login." />
      <EmployeeEditor employee={employee} roles={roles ?? []} error={query.error} saved={query.saved} />
    </div>
  );
}
