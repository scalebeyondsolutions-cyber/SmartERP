import { FormFeedback, PageHeader, TextField } from "@/components/admin-ui";
import { saveRole } from "@/app/dashboard/admin-actions";
import { requireAppProfile } from "@/lib/admin-auth";

export default async function NewRolePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireAppProfile(["company_admin"]);
  const params = await searchParams;

  return (
    <div className="dashboard-content">
      <PageHeader title="Add Role" description="Create a role for users in your company." />
      <FormFeedback error={params.error} />
      <form className="admin-form" action={saveRole}>
        <TextField label="Role Name" name="name" required />
        <div className="admin-form-actions">
          <button className="primary-button" type="submit">Create Role</button>
          <a className="secondary-button" href="/dashboard/roles">Cancel</a>
        </div>
      </form>
    </div>
  );
}
