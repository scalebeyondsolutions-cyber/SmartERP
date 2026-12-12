import { notFound } from "next/navigation";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { CompanyForm } from "@/app/dashboard/companies/company-form";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function EditCompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requireAppProfile(["superadmin"]);
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const [{ data: company, error }, { data: organizations, error: organizationsError }, { data: organizationModules, error: modulesError }, { data: selected, error: selectedError }, { data: allModules, error: allModulesError }, feedback] =
    await Promise.all([
      supabase.from("companies").select("*").eq("id", id).maybeSingle(),
      supabase.from("organizations").select("id, name").eq("is_active", true).order("name"),
      supabase.from("organization_modules").select("organization_id, module_id"),
      supabase.from("company_modules").select("module_id").eq("company_id", id),
      supabase.from("modules").select("id, name"),
      searchParams,
    ]);
  throwIfSupabaseError(error, "Company lookup");
  throwIfSupabaseError(organizationsError, "Organization list");
  throwIfSupabaseError(modulesError, "Organization module lookup");
  throwIfSupabaseError(selectedError, "Company module lookup");
  throwIfSupabaseError(allModulesError, "Module list");
  if (!company) notFound();

  const nameById = new Map((allModules ?? []).map((module) => [module.id, module.name]));
  const moduleOptions = (organizationModules ?? []).flatMap((item) => {
    const name = nameById.get(item.module_id);
    return name ? [{ id: item.module_id, name, organization_id: item.organization_id }] : [];
  });
  const values = {
    ...company,
    license_valid_from: company.license_valid_from ?? null,
    license_valid_to: company.license_valid_to ?? null,
  };

  return (
    <div className="dashboard-content">
      <PageHeader title="Edit Company" description={`Update ${company.name} and its enabled modules.`} />
      <FormFeedback error={feedback.error} saved={feedback.saved} />
      <CompanyForm
        company={values}
        organizations={organizations ?? []}
        modules={moduleOptions}
        selectedModuleIds={(selected ?? []).map((item) => item.module_id)}
      />
    </div>
  );
}
