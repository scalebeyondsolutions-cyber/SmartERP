export function FlashMessage({
  error,
  success,
}: {
  error?: string;
  success?: string;
}) {
  if (!error && !success) return null;
  return (
    <p className={`notice ${error ? "error-notice" : "success-notice"}`} role="status">
      {error || success}
    </p>
  );
}
