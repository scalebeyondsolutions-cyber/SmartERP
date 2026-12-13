export function loginIdentityToEmail(identity: string) {
  const normalized = identity.trim().toLowerCase();
  return normalized.includes("@")
    ? normalized
    : `${normalized}@login.smarterp.local`;
}
