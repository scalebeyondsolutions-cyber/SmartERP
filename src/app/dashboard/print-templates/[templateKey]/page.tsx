import Link from "next/link";
import { notFound } from "next/navigation";
import { FormFeedback, PageHeader } from "@/components/admin-ui";
import { requireCompanyPageAccess } from "@/lib/admin-auth";
import { getCompanyPrintTemplate, isPrintTemplateKey, PRINT_TEMPLATES } from "@/lib/print-templates";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { savePrintTemplate } from "@/app/dashboard/print-templates/actions";

export default async function EditPrintTemplatePage({
  params,
  searchParams,
}: {
  params: Promise<{ templateKey: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/print-templates", ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");
  const [{ templateKey }, query, supabase] = await Promise.all([
    params,
    searchParams,
    createSupabaseServerClient(),
  ]);
  if (!isPrintTemplateKey(templateKey)) notFound();
  const template = PRINT_TEMPLATES.find((item) => item.key === templateKey);
  if (!template) notFound();
  const html = await getCompanyPrintTemplate(supabase, profile.company_id, templateKey);

  return (
    <div className="dashboard-content">
      <PageHeader
        title={`Edit ${template.name} Template`}
        description="Update and save the HTML used by this print format."
      />
      <FormFeedback error={query.error} saved={query.saved} />
      <section className="admin-panel">
        <form className="admin-form" action={savePrintTemplate}>
          <input type="hidden" name="template_key" value={templateKey} />
          <label className="admin-field">
            <span>Template Name</span>
            <input readOnly value={template.name} />
          </label>
          <label className="admin-field">
            <span>HTML File</span>
            <textarea
              className="admin-textarea print-template-editor"
              name="template_html"
              rows={30}
              maxLength={200000}
              required
              defaultValue={html}
              spellCheck={false}
            />
          </label>
          {templateKey === "invoice" && (
            <p className="muted">
              Keep the <code>window.__SMARTERP_INVOICE_DATA__</code> hook in the invoice script so current invoice values are rendered.
            </p>
          )}
          <div className="admin-form-actions">
            <button className="primary-button" type="submit">Save Template</button>
            <Link className="secondary-button" href="/dashboard/print-templates">Back to Templates</Link>
          </div>
        </form>
      </section>
    </div>
  );
}
