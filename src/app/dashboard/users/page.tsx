import Link from "next/link";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; q?: string }>;
}) {
  const { profile } = await requireAppProfile(["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const params = await searchParams;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return (
      <div className="dashboard-content">
        <PageHeader title="Users" description="Manage user accounts and roles for this company." />
        <FormFeedback error="Set SUPABASE_SERVICE_ROLE_KEY on the server to manage company user accounts." />
      </div>
    );
  }
  const db = createSupabaseAdminClient();
  let profilesQuery = db
    .from("profiles")
    .select("user_id, username, business_role_id")
    .eq("company_id", profile.company_id)
    .order("username");
  if (params.q?.trim()) profilesQuery = profilesQuery.ilike("username", `%${params.q.trim()}%`);
  const [{ data: profiles, error }, { data: roles, error: rolesError }, usersResult] = await Promise.all([
    profilesQuery,
    db.from("roles").select("id, name").eq("company_id", profile.company_id),
    db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);
  throwIfSupabaseError(error, "User list");
  throwIfSupabaseError(rolesError, "Role list");
  if (usersResult.error) throw new Error(`Unable to load company user details: ${usersResult.error.message}`);

  const roleNames = new Map((roles ?? []).map((role) => [role.id, role.name]));
  const emails = new Map(usersResult.data.users.map((user) => [user.id, user.email ?? ""]));

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Users"
        description="Manage user accounts and roles for this company."
        action={{ href: "/dashboard/users/new", label: "Add New Users" }}
      />
      <FormFeedback saved={params.saved} />
      <section className="admin-panel">
        <form className="admin-search" action="/dashboard/users">
          <label htmlFor="user-search">Search by username</label>
          <input id="user-search" name="q" defaultValue={params.q ?? ""} placeholder="Search users" />
          <button className="secondary-button" type="submit">Search</button>
        </form>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Username</th><th>Role</th><th>Edit</th></tr></thead>
            <tbody>
              {(profiles ?? []).map((member) => (
                <tr key={member.user_id}>
                  <td>{member.username ?? emails.get(member.user_id) ?? "—"}</td>
                  <td>{roleNames.get(member.business_role_id ?? "") ?? "Unassigned"}</td>
                  <td><Link className="table-action" href={`/dashboard/users/${member.user_id}`}>Edit</Link></td>
                </tr>
              ))}
              {!profiles?.length && <tr><td className="admin-empty-cell" colSpan={3}>No users found.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
