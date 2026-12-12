export function companyAdminUsername(companyCode: string) {
  return `admin.${companyCode.trim().toLowerCase()}`;
}

export function usernameToAuthEmail(username: string) {
  return `${username.trim().toLowerCase()}@login.smarterp.local`;
}

export function loginIdentityToEmail(identity: string) {
  const normalized = identity.trim().toLowerCase();
  return normalized.includes("@") ? normalized : usernameToAuthEmail(normalized);
}
