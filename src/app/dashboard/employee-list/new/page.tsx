import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { EmployeeEditor } from "@/app/dashboard/employee-list/employee-form";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function NewEmployeePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/employee-list", ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const params = await searchParams;

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return (
      <div className="dashboard-content">
        <PageHeader title="Add Employee" description="Create an employee profile and login." />
        <FormFeedback error="Set SUPABASE_SERVICE_ROLE_KEY on the server to create employee accounts." />
      </div>
    );
  }

  const db = createSupabaseAdminClient();
  const { data: roles, error } = await db
    .from("roles")
    .select("id, name")
    .eq("company_id", profile.company_id)
    .order("name");
  throwIfSupabaseError(error, "Employee role list");

  return (
    <div className="dashboard-content">
      <PageHeader title="Add Employee" description="Create an employee profile and company login." />
      {!roles?.length && <FormFeedback error="Create a company role before adding an employee." />}
      <EmployeeEditor roles={roles ?? []} error={params.error} saved={params.saved} />
    </div>
  );
}
