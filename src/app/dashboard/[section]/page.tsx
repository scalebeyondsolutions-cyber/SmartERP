import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin-ui";
import { requireAppProfile } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function DashboardSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const { profile } = await requireAppProfile();
  if (profile.role === "superadmin" || !profile.business_role_id) notFound();
  const supabase = await createSupabaseServerClient();
  const route = `/dashboard/${section}`;
  const { data: page, error: pageError } = await supabase
    .from("pages")
    .select("id, name, module_id")
    .eq("route", route)
    .eq("is_active", true)
    .maybeSingle();
  if (pageError) throw new Error("Unable to load this page.");
  if (!page) notFound();
  const { data: assignment, error: assignmentError } = await supabase
    .from("role_pages")
    .select("page_id")
    .eq("role_id", profile.business_role_id)
    .eq("page_id", page.id)
    .maybeSingle();
  if (assignmentError) throw new Error("Unable to verify your page permissions.");
  if (!assignment) notFound();

  return (
    <div className="dashboard-content">
      <PageHeader title={page.name} description="This page has been added to the application. Its functionality will be added in a later step." />
      <section className="empty-state">
        <span className="empty-state-icon" aria-hidden="true">✦</span>
        <h2>{page.name} is ready for its next step</h2>
        <p>
          The page and its role-based access are ready. Business functionality has intentionally not been added yet.
        </p>
      </section>
    </div>
  );
}
