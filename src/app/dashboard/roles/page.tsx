import Link from "next/link";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function RolesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const { profile } = await requireAppProfile(["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const supabase = await createSupabaseServerClient();
  const [{ data: roles, error }, feedback] = await Promise.all([
    supabase.from("roles").select("id, name, is_system").eq("company_id", profile.company_id).order("name"),
    searchParams,
  ]);
  throwIfSupabaseError(error, "Role list");

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Roles"
        description="Manage company roles and control which pages each role can access."
        action={{ href: "/dashboard/roles/new", label: "Add Roles" }}
      />
      <FormFeedback saved={feedback.saved} />
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Role Name</th><th>Manage Roles</th><th>Edit</th></tr></thead>
            <tbody>
              {(roles ?? []).map((role) => (
                <tr key={role.id}>
                  <td>{role.name}</td>
                  <td><Link className="table-action" href={`/dashboard/roles/${role.id}`}>Manage Roles</Link></td>
                  <td><Link className="table-action" href={`/dashboard/roles/${role.id}`}>Edit</Link></td>
                </tr>
              ))}
              {!roles?.length && <tr><td className="admin-empty-cell" colSpan={3}>No roles found.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
