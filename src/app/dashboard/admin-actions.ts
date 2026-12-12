"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { companyAdminUsername, usernameToAuthEmail } from "@/lib/auth-identity";
import { requireAppProfile, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const INITIAL_ADMIN_PASSWORD = "admin@123";
const LOGO_BUCKET = "organization-logos";
const LOGO_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const LOGIN_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/;

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function ids(formData: FormData, key: string) {
  return formData
    .getAll(key)
    .map(String)
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id));
}

function feedbackPath(path: string, key: "saved" | "error", value: string) {
  return `${path}?${key}=${encodeURIComponent(value)}`;
}

function getAdminClientOrRedirect(path: string) {
  try {
    return createSupabaseAdminClient();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Server administration is not configured.";
    redirect(feedbackPath(path, "error", message));
  }
}

function throwOrganizationWriteError(
  error: { code?: string; message: string } | null,
  operation: string,
) {
  if (error?.code === "23505") {
    throw new Error("That organization code is already in use. Enter a unique code.");
  }
  throwIfSupabaseError(error, operation);
}

function imageFile(formData: FormData) {
  const file = formData.get("logo");
  return file instanceof File && file.size > 0 ? file : null;
}

async function uploadLogo(
  db: ReturnType<typeof createSupabaseAdminClient>,
  folderId: string,
  file: File,
) {
  if (!LOGO_TYPES.has(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error("Choose a PNG, JPEG, or WebP logo no larger than 5 MB.");
  }

  const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const path = `${folderId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await db.storage.from(LOGO_BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  throwIfSupabaseError(error, "Logo upload");
  return path;
}

async function validateModuleIds(
  db: ReturnType<typeof createSupabaseAdminClient>,
  moduleIds: string[],
) {
  const uniqueIds = [...new Set(moduleIds)];
  if (!uniqueIds.length) return uniqueIds;

  const { data, error } = await db.from("modules").select("id").in("id", uniqueIds);
  throwIfSupabaseError(error, "Module validation");
  if ((data ?? []).length !== uniqueIds.length) {
    throw new Error("One or more selected modules do not exist.");
  }
  return uniqueIds;
}

export async function saveOrganization(formData: FormData) {
  await requireAppProfile(["superadmin"]);
  const id = text(formData, "id");
  const basePath = id ? `/dashboard/organizations/${id}` : "/dashboard/organizations/new";
  const db = getAdminClientOrRedirect(basePath);
  const code = text(formData, "code");
  const name = text(formData, "name");
  if (!code || !name) {
    redirect(feedbackPath(basePath, "error", "Code and name are required."));
  }

  const { data: organizationWithCode, error: codeLookupError } = await db
    .from("organizations")
    .select("id")
    .eq("code", code)
    .maybeSingle();
  throwIfSupabaseError(codeLookupError, "Organization code validation");
  if (organizationWithCode && organizationWithCode.id !== id) {
    redirect(feedbackPath(basePath, "error", "That organization code is already in use. Enter a unique code."));
  }

  const moduleIds = await validateModuleIds(db, ids(formData, "module_ids"));
  const values = {
    code,
    name,
    address_line_1: text(formData, "address_line_1") || null,
    address_line_2: text(formData, "address_line_2") || null,
    location: text(formData, "location") || null,
    country: text(formData, "country") || null,
    state: text(formData, "state") || null,
    district: text(formData, "district") || null,
    pincode: text(formData, "pincode") || null,
    mobile_no: text(formData, "mobile_no") || null,
    email: text(formData, "email") || null,
    contact_person: text(formData, "contact_person") || null,
    contact_no: text(formData, "contact_no") || null,
    gst: text(formData, "gst") || null,
    pan: text(formData, "pan") || null,
    msme: text(formData, "msme") || null,
    is_active: formData.get("is_active") === "on",
  };
  let savedId = id;
  try {
    if (id) {
      const { data: updated, error } = await db.from("organizations").update(values).eq("id", id).select("id").maybeSingle();
      throwOrganizationWriteError(error, "Organization update");
      if (!updated) throw new Error("The requested organization was not found.");
    } else {
      const { data, error } = await db.from("organizations").insert(values).select("id").single();
      throwOrganizationWriteError(error, "Organization creation");
      if (!data) throw new Error("Organization creation returned no record.");
      savedId = data.id;
    }

    const file = imageFile(formData);
    if (file) {
      const logoPath = await uploadLogo(db, savedId, file);
      const { error } = await db.from("organizations").update({ logo_path: logoPath }).eq("id", savedId);
      throwIfSupabaseError(error, "Organization logo update");
    }

    const { data: companyModules, error: companyModulesError } = await db
      .from("company_modules")
      .select("module_id")
      .eq("organization_id", savedId);
    throwIfSupabaseError(companyModulesError, "Company module lookup");
    if ((companyModules ?? []).some((module) => !moduleIds.includes(module.module_id))) {
      throw new Error("Remove a module from its companies before disabling it for this organization.");
    }

    const { error: deleteError } = await db
      .from("organization_modules")
      .delete()
      .eq("organization_id", savedId);
    throwIfSupabaseError(deleteError, "Organization module update");
    if (moduleIds.length) {
      const { error } = await db.from("organization_modules").insert(
        moduleIds.map((module_id) => ({ organization_id: savedId, module_id })),
      );
      throwIfSupabaseError(error, "Organization module update");
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save the organization.";
    redirect(feedbackPath(basePath, "error", message));
  }

  revalidatePath("/dashboard/organizations");
  redirect(feedbackPath(id ? `/dashboard/organizations/${id}` : "/dashboard/organizations", "saved", "Organization saved."));
}

async function assignDefaultRolePages(
  db: ReturnType<typeof createSupabaseAdminClient>,
  companyId: string,
  moduleIds: string[],
  roleId: string,
) {
  const { data: systemModule, error: systemError } = await db
    .from("modules")
    .select("id")
    .eq("module_key", "system-settings")
    .single();
  throwIfSupabaseError(systemError, "System module lookup");
  if (!systemModule) throw new Error("System Settings module is missing.");

  const allowedModuleIds = [...new Set([...moduleIds, systemModule.id])];
  const { data: pages, error: pagesError } = await db
    .from("pages")
    .select("id")
    .eq("is_active", true)
    .in("module_id", allowedModuleIds);
  throwIfSupabaseError(pagesError, "Administrator page lookup");

  const { error: removeError } = await db.from("role_pages").delete().eq("role_id", roleId);
  throwIfSupabaseError(removeError, "Administrator page assignment");
  const pageIds = (pages ?? []).map((page) => page.id);
  if (pageIds.length) {
    const { error } = await db.from("role_pages").insert(
      pageIds.map((page_id) => ({ role_id: roleId, page_id })),
    );
    throwIfSupabaseError(error, "Administrator page assignment");
  }
  return pageIds;
}

async function setCompanyModules(
  db: ReturnType<typeof createSupabaseAdminClient>,
  companyId: string,
  organizationId: string,
  moduleIds: string[],
) {
  const { data: allowed, error: allowedError } = await db
    .from("organization_modules")
    .select("module_id")
    .eq("organization_id", organizationId);
  throwIfSupabaseError(allowedError, "Organization module lookup");
  const allowedIds = new Set((allowed ?? []).map((row) => row.module_id));
  if (moduleIds.some((moduleId) => !allowedIds.has(moduleId))) {
    throw new Error("Select only modules enabled for this organization.");
  }

  const { data: current, error: currentError } = await db
    .from("company_modules")
    .select("module_id")
    .eq("company_id", companyId);
  throwIfSupabaseError(currentError, "Company module lookup");
  const removedModuleIds = (current ?? [])
    .map((item) => item.module_id)
    .filter((moduleId) => !moduleIds.includes(moduleId));

  const { error: removeError } = await db.from("company_modules").delete().eq("company_id", companyId);
  throwIfSupabaseError(removeError, "Company module update");
  if (moduleIds.length) {
    const { error } = await db.from("company_modules").insert(
      moduleIds.map((module_id) => ({
        company_id: companyId,
        organization_id: organizationId,
        module_id,
      })),
    );
    throwIfSupabaseError(error, "Company module update");
  }

  if (removedModuleIds.length) {
    const { data: removedPages, error: removedPagesError } = await db
      .from("pages")
      .select("id")
      .in("module_id", removedModuleIds);
    throwIfSupabaseError(removedPagesError, "Removed company page lookup");
    const { data: roles, error: rolesError } = await db
      .from("roles")
      .select("id")
      .eq("company_id", companyId);
    throwIfSupabaseError(rolesError, "Company role lookup");
    const pageIds = (removedPages ?? []).map((page) => page.id);
    const roleIds = (roles ?? []).map((role) => role.id);
    if (pageIds.length && roleIds.length) {
      const { error } = await db.from("role_pages").delete().in("role_id", roleIds).in("page_id", pageIds);
      throwIfSupabaseError(error, "Removed role page cleanup");
    }
  }

  const { data: role, error: roleError } = await db
    .from("roles")
    .select("id")
    .eq("company_id", companyId)
    .eq("name", "Administrator")
    .maybeSingle();
  throwIfSupabaseError(roleError, "Administrator role lookup");
  if (role) {
    await assignDefaultRolePages(db, companyId, moduleIds, role.id);
  }
}

export async function saveCompany(formData: FormData) {
  await requireAppProfile(["superadmin"]);
  const id = text(formData, "id");
  const basePath = id ? `/dashboard/companies/${id}` : "/dashboard/companies/new";
  const db = getAdminClientOrRedirect(basePath);
  const organizationId = text(formData, "organization_id");
  const code = text(formData, "code");
  const name = text(formData, "name");
  const moduleIds = await validateModuleIds(db, ids(formData, "module_ids"));
  const values = {
    organization_id: organizationId,
    code,
    name,
    address_line_1: text(formData, "address_line_1") || null,
    address_line_2: text(formData, "address_line_2") || null,
    location: text(formData, "location") || null,
    country: text(formData, "country") || null,
    state: text(formData, "state") || null,
    district: text(formData, "district") || null,
    pincode: text(formData, "pincode") || null,
    mobile_no: text(formData, "mobile_no") || null,
    email: text(formData, "email") || null,
    contact_person: text(formData, "contact_person") || null,
    contact_no: text(formData, "contact_no") || null,
    gst: text(formData, "gst") || null,
    pan: text(formData, "pan") || null,
    msme: text(formData, "msme") || null,
    license_valid_from: text(formData, "license_valid_from") || null,
    license_valid_to: text(formData, "license_valid_to") || null,
    is_active: formData.get("is_active") === "on",
  };
  if (!organizationId || !code || !name) {
    redirect(feedbackPath(id ? `/dashboard/companies/${id}` : "/dashboard/companies/new", "error", "Organization, code, and name are required."));
  }
  if (!LOGIN_NAME_PATTERN.test(code.toLowerCase())) {
    redirect(feedbackPath(id ? `/dashboard/companies/${id}` : "/dashboard/companies/new", "error", "Company code must use only letters, numbers, dots, underscores, or hyphens."));
  }

  let companyId = id;
  let createdUserId: string | null = null;
  try {
    const { data: organization, error: organizationError } = await db
      .from("organizations")
      .select("id")
      .eq("id", organizationId)
      .maybeSingle();
    throwIfSupabaseError(organizationError, "Organization validation");
    if (!organization) throw new Error("Choose a valid organization.");

    if (id) {
      const { data: existingCompany, error: existingCompanyError } = await db
        .from("companies")
        .select("id, code, organization_id")
        .eq("id", id)
        .maybeSingle();
      throwIfSupabaseError(existingCompanyError, "Company lookup");
      if (!existingCompany) throw new Error("The requested company was not found.");
      if (existingCompany.organization_id !== organizationId) {
        throw new Error("A company's organization cannot be changed after creation.");
      }
      if (existingCompany.code.toLowerCase() !== code.toLowerCase()) {
        throw new Error("A company's code cannot be changed after its administrator login is created.");
      }
      const { data: updated, error } = await db.from("companies").update(values).eq("id", id).select("id").maybeSingle();
      throwIfSupabaseError(error, "Company update");
      if (!updated) throw new Error("Company update returned no record.");
    } else {
      const { data, error } = await db.from("companies").insert(values).select("id").single();
      throwIfSupabaseError(error, "Company creation");
      if (!data) throw new Error("Company creation returned no record.");
      companyId = data.id;
    }

    const file = imageFile(formData);
    if (file) {
      const logoPath = await uploadLogo(db, companyId, file);
      const { error } = await db.from("companies").update({ logo_path: logoPath }).eq("id", companyId);
      throwIfSupabaseError(error, "Company logo update");
    }

    await setCompanyModules(db, companyId, organizationId, moduleIds);

    if (!id) {
      const { data: role, error: roleError } = await db
        .from("roles")
        .insert({
          organization_id: organizationId,
          company_id: companyId,
          name: "Administrator",
          description: "Default company administrator",
          is_system: true,
        })
        .select("id")
        .single();
      throwIfSupabaseError(roleError, "Administrator role creation");
      if (!role) throw new Error("Administrator role creation returned no record.");
      const pageIds = await assignDefaultRolePages(db, companyId, moduleIds, role.id);
      const username = companyAdminUsername(code);
      const { data: authData, error: authError } = await db.auth.admin.createUser({
        email: usernameToAuthEmail(username),
        password: INITIAL_ADMIN_PASSWORD,
        email_confirm: true,
        user_metadata: { username },
      });
      if (authError) throw new Error(`Company administrator account creation failed: ${authError.message}`);
      createdUserId = authData.user.id;

      const { error: profileError } = await db.from("profiles").update({
        username,
        organization_id: organizationId,
        company_id: companyId,
        business_role_id: role.id,
        role: "company_admin",
      }).eq("user_id", createdUserId);
      throwIfSupabaseError(profileError, "Company administrator profile setup");
      if (!pageIds.length) {
        console.info(`Company ${companyId} administrator has no active pages assigned.`);
      }
    }
  } catch (error) {
    if (!id) {
      if (createdUserId) {
        const { error } = await db.auth.admin.deleteUser(createdUserId);
        if (error) console.error("SmartERP rollback of company administrator failed", error.message);
      }
      if (companyId) {
        const { error } = await db.from("companies").delete().eq("id", companyId);
        if (error) console.error("SmartERP rollback of company failed", error.message);
      }
    }
    const message = error instanceof Error ? error.message : "Unable to save the company.";
    redirect(feedbackPath(basePath, "error", message));
  }

  revalidatePath("/dashboard/companies");
  revalidatePath("/dashboard/roles");
  revalidatePath("/dashboard/users");
  redirect(feedbackPath(id ? `/dashboard/companies/${id}` : "/dashboard/companies", "saved", id ? "Company saved." : "Company and Administrator login created."));
}

export async function saveModulePages(formData: FormData) {
  await requireAppProfile(["superadmin"]);
  const moduleId = text(formData, "module_id");
  const db = getAdminClientOrRedirect(`/dashboard/modules/${moduleId}`);
  const selectedIds = ids(formData, "page_ids");
  const { data: pages, error: pagesError } = await db.from("pages").select("id");
  throwIfSupabaseError(pagesError, "Page validation");
  const { data: module, error: moduleError } = await db
    .from("modules")
    .select("id")
    .eq("id", moduleId)
    .maybeSingle();
  throwIfSupabaseError(moduleError, "Module validation");
  if (!module) redirect(feedbackPath("/dashboard/modules", "error", "The requested module was not found."));
  const existing = new Set((pages ?? []).map((page) => page.id));
  if (selectedIds.some((pageId) => !existing.has(pageId))) {
    redirect(feedbackPath(`/dashboard/modules/${moduleId}`, "error", "One or more selected pages no longer exist."));
  }

  const { data: current, error: currentError } = await db
    .from("pages")
    .select("id")
    .eq("module_id", moduleId);
  throwIfSupabaseError(currentError, "Module page lookup");
  const selected = new Set(selectedIds);
  const unassignIds = (current ?? []).map((page) => page.id).filter((pageId) => !selected.has(pageId));

  let message: string | null = null;
  try {
    if (unassignIds.length) {
      const { error } = await db.from("pages").update({ module_id: null }).in("id", unassignIds);
      throwIfSupabaseError(error, "Module page update");
    }
    if (selectedIds.length) {
      const { error } = await db.from("pages").update({ module_id: moduleId }).in("id", selectedIds);
      throwIfSupabaseError(error, "Module page update");
    }
  } catch (error) {
    message = error instanceof Error ? error.message : "Unable to update module pages.";
  }
  if (message) redirect(feedbackPath(`/dashboard/modules/${moduleId}`, "error", message));
  revalidatePath("/dashboard/modules");
  redirect(feedbackPath(`/dashboard/modules/${moduleId}`, "saved", "Module pages updated."));
}

async function companyPageIds(
  db: ReturnType<typeof createSupabaseAdminClient>,
  companyId: string,
) {
  const { data: companyModules, error: modulesError } = await db
    .from("company_modules")
    .select("module_id")
    .eq("company_id", companyId);
  throwIfSupabaseError(modulesError, "Company module lookup");
  const { data: system, error: systemError } = await db
    .from("modules")
    .select("id")
    .eq("module_key", "system-settings")
    .single();
  throwIfSupabaseError(systemError, "System module lookup");
  if (!system) throw new Error("System Settings module is missing.");
  const moduleIds = [...new Set([...(companyModules ?? []).map((item) => item.module_id), system.id])];
  const { data: pages, error: pagesError } = await db
    .from("pages")
    .select("id")
    .eq("is_active", true)
    .in("module_id", moduleIds);
  throwIfSupabaseError(pagesError, "Company page lookup");
  return (pages ?? []).map((page) => page.id);
}

export async function saveRole(formData: FormData) {
  const { profile } = await requireAppProfile(["company_admin"]);
  if (!profile.company_id || !profile.organization_id) {
    throw new Error("Your company administrator profile is incomplete.");
  }
  const id = text(formData, "id");
  const path = id ? `/dashboard/roles/${id}` : "/dashboard/roles/new";
  const db = getAdminClientOrRedirect(path);
  const name = text(formData, "name");
  if (!name) {
    redirect(feedbackPath(id ? `/dashboard/roles/${id}` : "/dashboard/roles/new", "error", "Role name is required."));
  }
  const allowedIds = new Set(await companyPageIds(db, profile.company_id));
  const selectedIds = [...new Set(ids(formData, "page_ids"))];
  if (selectedIds.some((pageId) => !allowedIds.has(pageId))) {
    redirect(feedbackPath(path, "error", "Select pages that are enabled for your company."));
  }

  let roleId = id;
  let message: string | null = null;
  try {
    if (id) {
      const { data: existing, error: existingError } = await db
        .from("roles")
        .select("id")
        .eq("id", id)
        .eq("company_id", profile.company_id)
        .maybeSingle();
      throwIfSupabaseError(existingError, "Role lookup");
      if (!existing) throw new Error("The requested role was not found for this company.");
      const { error } = await db.from("roles").update({ name }).eq("id", id);
      throwIfSupabaseError(error, "Role update");
    } else {
      const { data, error } = await db.from("roles").insert({
        name,
        organization_id: profile.organization_id,
        company_id: profile.company_id,
        is_system: false,
      }).select("id").single();
      throwIfSupabaseError(error, "Role creation");
      if (!data) throw new Error("Role creation returned no record.");
      roleId = data.id;
    }

    const { error: removeError } = await db.from("role_pages").delete().eq("role_id", roleId);
    throwIfSupabaseError(removeError, "Role page update");
    if (selectedIds.length) {
      const { error } = await db.from("role_pages").insert(
        selectedIds.map((page_id) => ({ role_id: roleId, page_id })),
      );
      throwIfSupabaseError(error, "Role page update");
    }
  } catch (error) {
    message = error instanceof Error ? error.message : "Unable to save the role.";
  }
  if (message) redirect(feedbackPath(path, "error", message));
  revalidatePath("/dashboard/roles");
  redirect(feedbackPath(id ? `/dashboard/roles/${id}` : "/dashboard/roles", "saved", "Role saved."));
}

async function saveCompanyUser(formData: FormData, userId?: string) {
  const { profile } = await requireAppProfile(["company_admin"]);
  if (!profile.company_id || !profile.organization_id) {
    throw new Error("Your company administrator profile is incomplete.");
  }
  const username = text(formData, "username").toLowerCase();
  const password = text(formData, "password");
  const businessRoleId = text(formData, "business_role_id");
  const basePath = userId ? `/dashboard/users/${userId}` : "/dashboard/users/new";
  const db = getAdminClientOrRedirect(basePath);
  if (!LOGIN_NAME_PATTERN.test(username) || (!userId && !password)) {
    redirect(feedbackPath(basePath, "error", "Enter a valid username and password. Usernames can contain letters, numbers, dots, underscores, and hyphens."));
  }

  const { data: role, error: roleError } = await db
    .from("roles")
    .select("id, name, is_system")
    .eq("id", businessRoleId)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(roleError, "User role validation");
  if (!role) redirect(feedbackPath(basePath, "error", "Select a role belonging to your company."));

  const loginEmail = usernameToAuthEmail(username);
  let message: string | null = null;
  try {
    if (userId) {
      const { data: member, error: memberError } = await db
        .from("profiles")
        .select("user_id")
        .eq("user_id", userId)
        .eq("company_id", profile.company_id)
        .maybeSingle();
      throwIfSupabaseError(memberError, "User lookup");
      if (!member) throw new Error("The requested user does not belong to this company.");

      const { error: authError } = await db.auth.admin.updateUserById(userId, {
        email: loginEmail,
        email_confirm: true,
        ...(password ? { password } : {}),
        user_metadata: { username },
      });
      if (authError) throw new Error(`User account update failed: ${authError.message}`);

      const { error } = await db.from("profiles").update({
        username,
        business_role_id: role.id,
        role: role.is_system ? "company_admin" : "member",
      }).eq("user_id", userId);
      throwIfSupabaseError(error, "User profile update");
    } else {
      const { data, error: authError } = await db.auth.admin.createUser({
        email: loginEmail,
        password,
        email_confirm: true,
        user_metadata: { username },
      });
      if (authError) throw new Error(`User account creation failed: ${authError.message}`);
      const { error } = await db.from("profiles").update({
        username,
        organization_id: profile.organization_id,
        company_id: profile.company_id,
        business_role_id: role.id,
        role: role.is_system ? "company_admin" : "member",
      }).eq("user_id", data.user.id);
      if (error) {
        await db.auth.admin.deleteUser(data.user.id);
        throwIfSupabaseError(error, "User profile setup");
      }
    }
  } catch (error) {
    message = error instanceof Error ? error.message : "Unable to save the user.";
  }
  if (message) redirect(feedbackPath(basePath, "error", message));
  revalidatePath("/dashboard/users");
  redirect(feedbackPath("/dashboard/users", "saved", "User saved."));
}

export async function createCompanyUser(formData: FormData) {
  return saveCompanyUser(formData);
}

export async function updateCompanyUser(formData: FormData) {
  const userId = text(formData, "user_id");
  if (!userId) throw new Error("User ID is required.");
  return saveCompanyUser(formData, userId);
}
