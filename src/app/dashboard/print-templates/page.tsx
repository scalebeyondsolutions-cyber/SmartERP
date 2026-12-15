import Link from "next/link";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireCompanyPageAccess } from "@/lib/admin-auth";
import { PRINT_TEMPLATES } from "@/lib/print-templates";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function PrintTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/print-templates", ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [params, supabase] = await Promise.all([searchParams, createSupabaseServerClient()]);
  const { data: savedTemplates, error } = await supabase.from("print_templates")
    .select("template_key")
    .eq("company_id", profile.company_id);
  if (error) {
    console.error("SmartERP print template list failed", { code: error.code, message: error.message });
    throw new Error("Unable to load your print templates.");
  }
  const customizedKeys = new Set((savedTemplates ?? []).map((template) => template.template_key));

  return (
    <div className="dashboard-content">
      <PageHeader
        title="Print Templates"
        description="Edit the HTML formats used for invoices, quotations, and payment receipts."
      />
      <FormFeedback error={params.error} saved={params.saved} />
      <section className="admin-panel">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Template Name</th><th>Status</th><th>Edit</th></tr></thead>
            <tbody>
              {PRINT_TEMPLATES.map((template) => (
                <tr key={template.key}>
                  <td>{template.name}</td>
                  <td>{customizedKeys.has(template.key) ? "Customized" : "Default"}</td>
                  <td><Link className="table-action" href={`/dashboard/print-templates/${template.key}`}>Edit</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
