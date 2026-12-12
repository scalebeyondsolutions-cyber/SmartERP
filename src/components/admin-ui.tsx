import Link from "next/link";

export function PageHeader({
  eyebrow = "ADMINISTRATION",
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="page-heading admin-page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
      {action && (
        <Link className="primary-button admin-primary-link" href={action.href}>
          <span>{action.label}</span>
          <span aria-hidden="true">+</span>
        </Link>
      )}
    </div>
  );
}

export function FormFeedback({
  error,
  saved,
}: {
  error?: string | string[];
  saved?: string | string[];
}) {
  const errorMessage = Array.isArray(error) ? error[0] : error;
  const savedMessage = Array.isArray(saved) ? saved[0] : saved;
  if (errorMessage) {
    return <p className="admin-feedback admin-feedback-error" role="alert">{errorMessage}</p>;
  }
  if (savedMessage) {
    return <p className="admin-feedback admin-feedback-success" role="status">{savedMessage}</p>;
  }
  return null;
}

export function TextField({
  label,
  name,
  defaultValue,
  required = false,
  type = "text",
}: {
  label: string;
  name: string;
  defaultValue?: string | null;
  required?: boolean;
  type?: string;
}) {
  return (
    <label className="admin-field">
      <span>{label}{required && <b aria-hidden="true"> *</b>}</span>
      <input
        name={name}
        type={type}
        defaultValue={defaultValue ?? ""}
        required={required}
      />
    </label>
  );
}

export function Pagination({
  page,
  pageCount,
  query,
  path,
}: {
  page: number;
  pageCount: number;
  query: string;
  path: string;
}) {
  function href(nextPage: number) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    params.set("page", String(nextPage));
    return `${path}?${params.toString()}`;
  }

  return (
    <nav className="admin-pagination" aria-label="Pagination">
      <span>Page {page} of {Math.max(pageCount, 1)}</span>
      <div>
        {page > 1 && <Link href={href(page - 1)}>Previous</Link>}
        {page < pageCount && <Link href={href(page + 1)}>Next</Link>}
      </div>
    </nav>
  );
}
