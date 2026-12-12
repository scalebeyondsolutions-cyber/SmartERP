import { notFound } from "next/navigation";
import { ProjectFormPage } from "@/app/dashboard/projects/project-form";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function EditProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/projects");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const [{ data: project, error }, feedback] = await Promise.all([
    supabase.from("projects").select("*").eq("id", id).eq("company_id", profile.company_id).maybeSingle(),
    searchParams,
  ]);
  throwIfSupabaseError(error, "Project lookup");
  if (!project) notFound();
  return <ProjectFormPage project={project} error={feedback.error} saved={feedback.saved} />;
}
