import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { CompanyForm } from "@/app/dashboard/companies/company-form";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function NewCompanyPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireAppProfile(["superadmin"]);
  const supabase = await createSupabaseServerClient();
  const [{ data: organizations, error }, { data: organizationModules, error: modulesError }, { data: allModules, error: allModulesError }, params] =
    await Promise.all([
      supabase.from("organizations").select("id, name").eq("is_active", true).order("name"),
      supabase.from("organization_modules").select("organization_id, module_id"),
      supabase.from("modules").select("id, name"),
      searchParams,
    ]);
  throwIfSupabaseError(error, "Organization list");
  throwIfSupabaseError(modulesError, "Organization module lookup");
  throwIfSupabaseError(allModulesError, "Module list");
  const nameById = new Map((allModules ?? []).map((module) => [module.id, module.name]));
  const moduleOptions = (organizationModules ?? []).flatMap((item) => {
    const name = nameById.get(item.module_id);
    return name ? [{ id: item.module_id, name, organization_id: item.organization_id }] : [];
  });

  return (
    <div className="dashboard-content">
      <PageHeader title="Add Company" description="Enter the company details and choose modules enabled for its organization." />
      <FormFeedback error={params.error} />
      {organizations?.length ? (
        <CompanyForm organizations={organizations} modules={moduleOptions} />
      ) : (
        <section className="empty-state"><h2>Add an organization first</h2><p>A company must belong to an existing organization with enabled modules.</p></section>
      )}
    </div>
  );
}
