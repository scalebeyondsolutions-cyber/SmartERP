import Link from "next/link";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ModulesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requireAppProfile(["superadmin"]);
  const params = await searchParams;
  const supabase = await createSupabaseServerClient();
  const { data: modules, error } = await supabase
    .from("modules")
    .select("id, name")
    .order("sort_order");
  throwIfSupabaseError(error, "Module list");

  return (
    <div className="dashboard-content">
      <PageHeader title="Modules" description="Review modules and assign pages to each module." />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Module name</th><th /></tr></thead>
            <tbody>
              {(modules ?? []).map((module) => (
                <tr key={module.id}>
                  <td>{module.name}</td>
                  <td><Link className="table-action" href={`/dashboard/modules/${module.id}`}>Manage pages</Link></td>
                </tr>
              ))}
              {!modules?.length && <tr><td className="admin-empty-cell" colSpan={2}>No modules found.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
