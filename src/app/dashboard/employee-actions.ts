"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const EMPLOYEE_ROUTE = "/dashboard/employee-list";
const PHOTO_BUCKET = "employee-photos";
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const EMPLOYMENT_TYPES = new Set(["Full Time", "Probation", "Part-time", "Intern"]);
const EMPLOYMENT_STATUSES = new Set(["Joined", "Relieved"]);
const PHOTO_PATH_PATTERN = /^[0-9a-f-]{36}\/pending\/[0-9a-f-]{36}\.(jpg|png|webp)$/i;

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function feedbackPath(path: string, key: "saved" | "error", message: string) {
  return `${path}?${key}=${encodeURIComponent(message)}`;
}

function getAdminClientOrRedirect(path: string) {
  try {
    return createSupabaseAdminClient();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Server administration is not configured.";
    redirect(feedbackPath(path, "error", message));
  }
}

function optionalDate(formData: FormData, key: string) {
  const date = value(formData, key);
  if (!date) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) {
    throw new Error(`Enter a valid ${key.replaceAll("_", " ")}.`);
  }
  return date;
}

function isPendingPhotoPath(path: string, companyId: string) {
  return path.startsWith(`${companyId}/pending/`) && PHOTO_PATH_PATTERN.test(path);
}

async function redirectEmployeeError(
  db: ReturnType<typeof createSupabaseAdminClient>,
  path: string,
  photoPath: string,
  companyId: string,
  message: string,
): Promise<never> {
  if (photoPath && isPendingPhotoPath(photoPath, companyId)) {
    const { error } = await db.storage.from(PHOTO_BUCKET).remove([photoPath]);
    if (error) console.error("SmartERP temporary employee photo cleanup failed", error.message);
  }
  redirect(feedbackPath(path, "error", message));
}

function errorText(error: unknown, fallback: string) {
  if (error instanceof Error && error.message.toLowerCase().includes("duplicate key")) {
    return "That employee ID or email address is already in use.";
  }
  if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
    return "That employee ID or email address is already in use.";
  }
  return error instanceof Error ? error.message : fallback;
}

export async function createEmployeePhotoUpload(contentType: string, size: number) {
  const { profile } = await requireCompanyPageAccess(EMPLOYEE_ROUTE, ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  if (!PHOTO_TYPES.has(contentType) || !Number.isFinite(size) || size <= 0 || size > 5 * 1024 * 1024) {
    throw new Error("Choose a JPG, PNG, or WebP employee photo no larger than 5 MB.");
  }

  const extension = contentType === "image/jpeg" ? "jpg" : contentType.split("/")[1];
  const path = `${profile.company_id}/pending/${crypto.randomUUID()}.${extension}`;
  const db = createSupabaseAdminClient();
  const { data, error } = await db.storage.from(PHOTO_BUCKET).createSignedUploadUrl(path);
  throwIfSupabaseError(error, "Employee photo upload authorization");
  if (!data?.token) throw new Error("Unable to authorize the employee photo upload.");
  return { path, token: data.token };
}

export async function discardEmployeePhotoUpload(path: string) {
  const { profile } = await requireCompanyPageAccess(EMPLOYEE_ROUTE, ["company_admin"]);
  if (!profile.company_id || !isPendingPhotoPath(path, profile.company_id)) {
    throw new Error("The requested temporary photo does not belong to your company.");
  }
  const db = createSupabaseAdminClient();
  const { error } = await db.storage.from(PHOTO_BUCKET).remove([path]);
  throwIfSupabaseError(error, "Temporary employee photo cleanup");
}

export async function saveEmployee(formData: FormData) {
  const { profile } = await requireCompanyPageAccess(EMPLOYEE_ROUTE, ["company_admin"]);
  if (!profile.company_id || !profile.organization_id) {
    throw new Error("Your company administrator profile is incomplete.");
  }

  const employeeId = value(formData, "employee_id");
  const basePath = employeeId ? `${EMPLOYEE_ROUTE}/${employeeId}` : `${EMPLOYEE_ROUTE}/new`;
  const db = getAdminClientOrRedirect(basePath);
  const name = value(formData, "name");
  const empId = value(formData, "emp_id");
  const email = value(formData, "email").toLowerCase();
  const password = value(formData, "password");
  const roleId = value(formData, "employee_role");
  const mobile = value(formData, "mobile");
  const designation = value(formData, "designation");
  const department = value(formData, "department");
  const address = value(formData, "address");
  const employmentType = value(formData, "employment_type") || "Full Time";
  const employmentStatus = value(formData, "employment_status") || "Joined";
  const pendingPhotoPath = value(formData, "image_upload_path");
  if (pendingPhotoPath && !isPendingPhotoPath(pendingPhotoPath, profile.company_id)) {
    redirect(feedbackPath(basePath, "error", "The employee photo upload is invalid or belongs to another company."));
  }

  let dob: string | null = null;
  let joiningDate: string | null = null;
  try {
    dob = optionalDate(formData, "dob");
    joiningDate = optionalDate(formData, "joining_date");
  } catch (error) {
    await redirectEmployeeError(db, basePath, pendingPhotoPath, profile.company_id, errorText(error, "Enter valid employee dates."));
  }

  if (!name || name.length > 200 || !empId || empId.length > 50 || !email || email.length > 254) {
    await redirectEmployeeError(db, basePath, pendingPhotoPath, profile.company_id, "Name, employee ID, and a valid email address are required.");
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,49}$/.test(empId)) {
    await redirectEmployeeError(db, basePath, pendingPhotoPath, profile.company_id, "Employee ID may contain letters, numbers, dots, underscores, hyphens, and slashes.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    await redirectEmployeeError(db, basePath, pendingPhotoPath, profile.company_id, "Enter a valid employee email address.");
  }
  if ((!employeeId && password.length < 8) || (employeeId && password && password.length < 8)) {
    await redirectEmployeeError(db, basePath, pendingPhotoPath, profile.company_id, "Passwords must contain at least eight characters.");
  }
  if (!EMPLOYMENT_TYPES.has(employmentType) || !EMPLOYMENT_STATUSES.has(employmentStatus)) {
    await redirectEmployeeError(db, basePath, pendingPhotoPath, profile.company_id, "Select a valid employment type and status.");
  }

  let role: { id: string; is_system: boolean } | null = null;
  try {
    const result = await db
      .from("roles")
      .select("id, is_system")
      .eq("id", roleId)
      .eq("company_id", profile.company_id)
      .maybeSingle();
    throwIfSupabaseError(result.error, "Employee role validation");
    role = result.data;
  } catch (error) {
    await redirectEmployeeError(db, basePath, pendingPhotoPath, profile.company_id, errorText(error, "Unable to validate the employee role."));
  }
  if (!role) {
    await redirectEmployeeError(db, basePath, pendingPhotoPath, profile.company_id, "Select an application role belonging to your company.");
    return;
  }

  let currentEmployee: { id: string; user_id: string; image_path: string | null } | null = null;
  if (employeeId) {
    try {
      const { data, error } = await db
        .from("employees")
        .select("id, user_id, image_path")
        .eq("id", employeeId)
        .eq("company_id", profile.company_id)
        .maybeSingle();
      throwIfSupabaseError(error, "Employee lookup");
      currentEmployee = data;
    } catch (error) {
      await redirectEmployeeError(db, EMPLOYEE_ROUTE, pendingPhotoPath, profile.company_id, errorText(error, "Unable to load the employee."));
    }
    if (!currentEmployee) {
      await redirectEmployeeError(db, EMPLOYEE_ROUTE, pendingPhotoPath, profile.company_id, "The requested employee was not found.");
    }
  }

  const empIdPattern = empId.replace(/[\\%_]/g, "\\$&");
  const emailPattern = email.replace(/[\\%_]/g, "\\$&");
  let employeeIds: { id: string; emp_id: string }[] = [];
  let employeeEmails: { id: string; email: string }[] = [];
  try {
    const results = await Promise.all([
      db.from("employees").select("id, emp_id")
        .eq("company_id", profile.company_id)
        .ilike("emp_id", empIdPattern),
      db.from("employees").select("id, email")
        .eq("company_id", profile.company_id)
        .ilike("email", emailPattern),
    ]);
    throwIfSupabaseError(results[0].error, "Employee ID validation");
    throwIfSupabaseError(results[1].error, "Employee email validation");
    employeeIds = results[0].data ?? [];
    employeeEmails = results[1].data ?? [];
  } catch (error) {
    await redirectEmployeeError(db, basePath, pendingPhotoPath, profile.company_id, errorText(error, "Unable to validate employee details."));
  }
  if ((employeeIds ?? []).some((record) =>
    record.id !== employeeId && record.emp_id.toLowerCase() === empId.toLowerCase()
  )) {
    await redirectEmployeeError(db, basePath, pendingPhotoPath, profile.company_id, "That employee ID is already in use.");
  }
  if ((employeeEmails ?? []).some((record) =>
    record.id !== employeeId && record.email.toLowerCase() === email
  )) {
    await redirectEmployeeError(db, basePath, pendingPhotoPath, profile.company_id, "That email address is already assigned to an employee.");
  }

  let usernameOwner: { user_id: string } | null = null;
  try {
    const result = await db
      .from("profiles")
      .select("user_id")
      .eq("username", email)
      .maybeSingle();
    throwIfSupabaseError(result.error, "Employee login name validation");
    usernameOwner = result.data;
  } catch (error) {
    await redirectEmployeeError(db, basePath, pendingPhotoPath, profile.company_id, errorText(error, "Unable to validate the employee login name."));
  }
  if (usernameOwner && usernameOwner.user_id !== currentEmployee?.user_id) {
    await redirectEmployeeError(db, basePath, pendingPhotoPath, profile.company_id, "That email address is already in use as a login name.");
    return;
  }

  let uploadedPath: string | null = null;
  let photoMoved = false;
  let createdUserId: string | null = null;
  try {
    let userId = currentEmployee?.user_id;

    if (!employeeId) {
      const { data, error } = await db.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { username: email, full_name: name },
      });
      if (error) throw new Error(`Employee login creation failed: ${error.message}`);
      userId = data.user.id;
      createdUserId = data.user.id;
    } else {
      const { error } = await db.auth.admin.updateUserById(currentEmployee!.user_id, {
        email,
        email_confirm: true,
        ...(password ? { password } : {}),
        user_metadata: { username: email, full_name: name },
      });
      if (error) throw new Error(`Employee login update failed: ${error.message}`);
    }

    if (!userId) throw new Error("Unable to resolve the employee login account.");
    const { error: profileError } = await db.from("profiles").update({
      username: email,
      organization_id: profile.organization_id,
      company_id: profile.company_id,
      business_role_id: role.id,
      role: role.is_system ? "company_admin" : "member",
    }).eq("user_id", userId);
    throwIfSupabaseError(profileError, "Employee profile update");

    if (!employeeId) {
      const { data, error } = await db.from("employees").upsert({
        user_id: userId,
        company_id: profile.company_id,
        name,
        emp_id: empId,
        email,
        mobile: mobile || null,
        designation: designation || null,
        department: department || null,
        dob,
        address: address || null,
        joining_date: joiningDate,
        employment_type: employmentType,
        employment_status: employmentStatus,
      }, { onConflict: "user_id" }).select("id").single();
      throwIfSupabaseError(error, "Employee creation");
      if (!data) throw new Error("Employee creation returned no record.");
      currentEmployee = { id: data.id, user_id: userId, image_path: null };
    } else {
      const { error } = await db.from("employees").update({
        name,
        emp_id: empId,
        email,
        mobile: mobile || null,
        designation: designation || null,
        department: department || null,
        dob,
        address: address || null,
        joining_date: joiningDate,
        employment_type: employmentType,
        employment_status: employmentStatus,
        updated_at: new Date().toISOString(),
      }).eq("id", employeeId).eq("company_id", profile.company_id);
      throwIfSupabaseError(error, "Employee update");
    }

    if (pendingPhotoPath && currentEmployee) {
      const fileName = pendingPhotoPath.slice(pendingPhotoPath.lastIndexOf("/") + 1);
      const imagePath = `${profile.company_id}/${currentEmployee.id}/${fileName}`;
      const { error } = await db.storage.from(PHOTO_BUCKET).move(pendingPhotoPath, imagePath);
      throwIfSupabaseError(error, "Employee photo move");
      uploadedPath = imagePath;
      photoMoved = true;

      const { error: imageUpdateError } = await db
        .from("employees")
        .update({ image_path: imagePath, updated_at: new Date().toISOString() })
        .eq("id", currentEmployee.id)
        .eq("company_id", profile.company_id);
      throwIfSupabaseError(imageUpdateError, "Employee photo update");

      if (currentEmployee.image_path) {
        const { error: removeError } = await db.storage.from(PHOTO_BUCKET).remove([currentEmployee.image_path]);
        if (removeError) console.error("SmartERP old employee photo cleanup failed", removeError.message);
      }
    }
  } catch (error) {
    if (uploadedPath) {
      const { error: removeError } = await db.storage.from(PHOTO_BUCKET).remove([uploadedPath]);
      if (removeError) console.error("SmartERP employee photo rollback failed", removeError.message);
    }
    if (pendingPhotoPath && !photoMoved) {
      const { error: removeError } = await db.storage.from(PHOTO_BUCKET).remove([pendingPhotoPath]);
      if (removeError) console.error("SmartERP temporary employee photo cleanup failed", removeError.message);
    }
    if (createdUserId) {
      const { error: rollbackError } = await db.auth.admin.deleteUser(createdUserId);
      if (rollbackError) console.error("SmartERP employee account rollback failed", rollbackError.message);
    }
    redirect(feedbackPath(basePath, "error", errorText(error, "Unable to save the employee.")));
  }

  revalidatePath(EMPLOYEE_ROUTE);
  revalidatePath("/dashboard/add-customer");
  revalidatePath("/dashboard/add-new-lead");
  redirect(feedbackPath(EMPLOYEE_ROUTE, "saved", employeeId ? "Employee saved." : "Employee and login created."));
}

export async function saveEmployeeEducation(formData: FormData) {
  const { profile } = await requireCompanyPageAccess(EMPLOYEE_ROUTE, ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const employeeId = value(formData, "employee_id");
  const educationId = value(formData, "education_id");
  const basePath = `${EMPLOYEE_ROUTE}/${employeeId}?tab=education`;
  const db = getAdminClientOrRedirect(basePath);
  const degree = value(formData, "degree");
  const college = value(formData, "college");
  const rawCompletionYear = value(formData, "completion_year");
  const rawPercentage = value(formData, "percentage");
  const completionYear = Number(rawCompletionYear);
  const percentage = Number(rawPercentage);
  const currentYear = new Date().getFullYear();

  if (!employeeId || !degree || degree.length > 200 || !college || college.length > 250 || !rawCompletionYear || !rawPercentage) {
    redirect(feedbackPath(basePath, "error", "Degree, completion year, percentage, and college are required."));
  }
  if (!Number.isInteger(completionYear) || completionYear < 1900 || completionYear > currentYear) {
    redirect(feedbackPath(basePath, "error", "Enter a valid education completion year."));
  }
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
    redirect(feedbackPath(basePath, "error", "Percentage must be between 0 and 100."));
  }

  const { data: employee, error: employeeError } = await db
    .from("employees")
    .select("id")
    .eq("id", employeeId)
    .eq("company_id", profile.company_id)
    .maybeSingle();
  throwIfSupabaseError(employeeError, "Education employee validation");
  if (!employee) redirect(feedbackPath(EMPLOYEE_ROUTE, "error", "The requested employee was not found."));

  const values = {
    employee_id: employeeId,
    company_id: profile.company_id,
    degree,
    completion_year: completionYear,
    percentage,
    college,
    updated_at: new Date().toISOString(),
  };
  if (educationId) {
    const { data, error } = await db.from("employee_education").update(values)
      .eq("id", educationId)
      .eq("employee_id", employeeId)
      .eq("company_id", profile.company_id)
      .select("id")
      .maybeSingle();
    throwIfSupabaseError(error, "Education record save");
    if (!data) redirect(feedbackPath(basePath, "error", "The education record was not found."));
  } else {
    const { error } = await db.from("employee_education").insert(values);
    throwIfSupabaseError(error, "Education record save");
  }

  revalidatePath(`${EMPLOYEE_ROUTE}/${employeeId}`);
  redirect(feedbackPath(basePath, "saved", "Education record saved."));
}

export async function deleteEmployeeEducation(formData: FormData) {
  const { profile } = await requireCompanyPageAccess(EMPLOYEE_ROUTE, ["company_admin"]);
  if (!profile.company_id) throw new Error("Your company administrator profile is incomplete.");
  const employeeId = value(formData, "employee_id");
  const educationId = value(formData, "education_id");
  const basePath = `${EMPLOYEE_ROUTE}/${employeeId}?tab=education`;
  const db = getAdminClientOrRedirect(basePath);
  const { data, error } = await db
    .from("employee_education")
    .delete()
    .eq("id", educationId)
    .eq("employee_id", employeeId)
    .eq("company_id", profile.company_id)
    .select("id")
    .maybeSingle();
  throwIfSupabaseError(error, "Education record delete");
  if (!data) redirect(feedbackPath(basePath, "error", "The education record was not found."));
  revalidatePath(`${EMPLOYEE_ROUTE}/${employeeId}`);
  redirect(feedbackPath(basePath, "saved", "Education record removed."));
}
