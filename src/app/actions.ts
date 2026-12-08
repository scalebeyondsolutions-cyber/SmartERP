"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { parseDate, utcToday } from "@/lib/dates";
import { requireManager, requireUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { createClient as createSupabaseClient } from "@/utils/supabase/server";

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function go(path: string, key: "error" | "success", message: string): never {
  redirect(`${path}?${key}=${encodeURIComponent(message)}`);
}

function isUniqueConstraintError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

async function removeSupabaseUser(authUserId: string) {
  const supabaseAdmin = createSupabaseAdminClient();
  const { error } = await supabaseAdmin.auth.admin.deleteUser(authUserId);
  if (error) {
    throw new Error("Could not remove the Supabase Auth account after saving failed.", {
      cause: error,
    });
  }
}

const employmentTypes = ["FULL_TIME", "PROBATION", "PART_TIME", "INTERN"] as const;
const employmentStatuses = ["JOINED", "RELIEVED"] as const;

export async function signIn(formData: FormData) {
  const email = text(formData, "username").toLowerCase();
  const password = text(formData, "password");
  const supabase = await createSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    if (error.code === "invalid_credentials" || error.code === "email_not_confirmed") {
      go("/login", "error", "Email or password is incorrect.");
    }
    throw error;
  }
  if (!data.user?.email) {
    throw new Error("Supabase Auth returned a signed-in user without an email address.");
  }

  const user = await prisma.user.findUnique({
    where: { email: data.user.email.toLowerCase() },
    select: {
      id: true,
      email: true,
      authUserId: true,
      employeeId: true,
      role: { select: { name: true } },
    },
  });

  if (!user) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) throw signOutError;
    go("/login", "error", "This account is not set up in the MyOffice workspace.");
  }

  if (user.authUserId !== data.user.id) {
    await prisma.user.update({
      where: { id: user.id },
      data: { authUserId: data.user.id },
    });
  }
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createSupabaseClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
  redirect("/login");
}

export async function saveEmployee(formData: FormData) {
  const actor = await requireManager();
  const employeeId = text(formData, "employeeId");
  const name = text(formData, "name");
  const employeeNumber = text(formData, "emp_id");
  const email = text(formData, "email").toLowerCase();
  const password = text(formData, "password");
  const roleId = text(formData, "applicationRoleId");
  const joiningDate = parseDate(text(formData, "joining_date"));
  const dateOfBirthValue = text(formData, "dob");
  const dateOfBirth = dateOfBirthValue ? parseDate(dateOfBirthValue) : null;
  const employmentType = employmentTypes.find(
    (value) => value === text(formData, "employment_type"),
  );
  const employmentStatus = employmentStatuses.find(
    (value) => value === text(formData, "employment_status"),
  );
  const role = await prisma.role.findUnique({ where: { id: roleId } });

  if (!name || !employeeNumber || !email || !joiningDate || !role) {
    go("/employees", "error", "Complete all required employee fields.");
  }
  if (actor.role !== "ADMIN" && role.name !== "EMPLOYEE") {
    go("/employees", "error", "Only an administrator can assign manager or administrator roles.");
  }
  if (dateOfBirthValue && !dateOfBirth) {
    go("/employees", "error", "Enter a valid date of birth.");
  }
  if (!employmentType || !employmentStatus) {
    go("/employees", "error", "Select a valid employment type and status.");
  }

  const data = {
    name,
    employeeNumber,
    email,
    mobile: text(formData, "mobile") || null,
    designation: text(formData, "designation") || null,
    department: text(formData, "department") || null,
    dateOfBirth,
    address: text(formData, "address") || null,
    joiningDate,
    employmentType,
    employmentStatus,
    applicationRoleId: role.id,
  };

  if (employeeId) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      include: { user: true, applicationRole: { select: { name: true } } },
    });
    if (!employee) go("/employees", "error", "Employee record was not found.");
    if (actor.role !== "ADMIN" && employee.applicationRole.name !== "EMPLOYEE") {
      go("/employees", "error", "Only an administrator can manage manager or administrator accounts.");
    }
    if (password && password.length < 8) {
      go("/employees", "error", "Passwords must be at least eight characters.");
    }

    const linkedUser = employee.user;
    const supabaseAdmin = createSupabaseAdminClient();
    if (!linkedUser?.authUserId && password.length < 8) {
      go("/employees", "error", "Enter a temporary password to provision this employee's login.");
    }

    if (linkedUser?.authUserId) {
      try {
        await prisma.$transaction(async (transaction) => {
          await transaction.employee.update({ where: { id: employeeId }, data });
          await transaction.user.update({
            where: { id: linkedUser.id },
            data: { email, roleId: role.id },
          });
        });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          go("/employees", "error", "That employee ID or email is already in use.");
        }
        throw error;
      }

      const restoreProfile = () =>
        prisma.$transaction(async (transaction) => {
          await transaction.employee.update({
            where: { id: employeeId },
            data: {
              name: employee.name,
              employeeNumber: employee.employeeNumber,
              email: employee.email,
              mobile: employee.mobile,
              designation: employee.designation,
              department: employee.department,
              dateOfBirth: employee.dateOfBirth,
              address: employee.address,
              joiningDate: employee.joiningDate,
              employmentType: employee.employmentType,
              employmentStatus: employee.employmentStatus,
              applicationRoleId: employee.applicationRoleId,
            },
          });
          await transaction.user.update({
            where: { id: linkedUser.id },
            data: { email: linkedUser.email, roleId: linkedUser.roleId },
          });
        });

      let authUpdateError: Error | null;
      try {
        const result = await supabaseAdmin.auth.admin.updateUserById(
          linkedUser.authUserId,
          { email, email_confirm: true, ...(password ? { password } : {}) },
        );
        authUpdateError = result.error;
      } catch (error) {
        await restoreProfile();
        throw error;
      }
      if (authUpdateError) {
        await restoreProfile();
        go("/employees", "error", "Could not update the Supabase login. No profile changes were saved.");
      }
    } else {
      const { data: authData, error: authError } =
        await supabaseAdmin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
        });
      if (authError || !authData.user) {
        go("/employees", "error", "Could not provision a login for this email. Check whether it is already registered.");
      }

      try {
        await prisma.$transaction(async (transaction) => {
          await transaction.employee.update({ where: { id: employeeId }, data });
          if (employee.user) {
            await transaction.user.update({
              where: { id: employee.user.id },
              data: { email, roleId: role.id, authUserId: authData.user.id },
            });
          } else {
            await transaction.user.create({
              data: {
                email,
                roleId: role.id,
                employeeId,
                authUserId: authData.user.id,
              },
            });
          }
        });
      } catch (error) {
        await removeSupabaseUser(authData.user.id);
        if (isUniqueConstraintError(error)) {
          go("/employees", "error", "That employee ID or email is already in use.");
        }
        throw error;
      }
    }
  } else {
    if (password.length < 8) {
      go("/employees", "error", "A temporary password of at least eight characters is required.");
    }
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: authData, error: authError } =
      await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
    if (authError || !authData.user) {
      go("/employees", "error", "Could not provision a login for this email. Check whether it is already registered.");
    }

    try {
      await prisma.$transaction(async (transaction) => {
        const employee = await transaction.employee.create({ data });
        await transaction.user.create({
          data: {
            email,
            authUserId: authData.user.id,
            roleId: role.id,
            employeeId: employee.id,
          },
        });
      });
    } catch (error) {
      await removeSupabaseUser(authData.user.id);
      if (isUniqueConstraintError(error)) {
        go("/employees", "error", "That employee ID or email is already in use.");
      }
      throw error;
    }
  }

  revalidatePath("/employees");
  revalidatePath("/dashboard");
  go("/employees", "success", employeeId ? "Employee updated." : "Employee added.");
}

export async function saveAttendance(formData: FormData) {
  await requireManager();
  const dateValue = text(formData, "attendance_date");
  const date = parseDate(dateValue);
  if (!date || dateValue > utcToday()) {
    go("/attendance", "error", "Choose a valid attendance date that is not in the future.");
  }

  const employees = await prisma.employee.findMany({
    where: { employmentStatus: "JOINED" },
    select: { id: true },
  });
  const updates = employees.map((employee) => {
    const prefix = `attendance[${employee.id}]`;
    const statusValue = text(formData, `${prefix}[status]`);
    const inTime = text(formData, `${prefix}[in_time]`);
    const outTime = text(formData, `${prefix}[out_time]`);
    if (statusValue !== "PRESENT" && statusValue !== "ABSENT") {
      go("/attendance", "error", "Each employee must have a valid attendance status.");
    }
    if (
      (inTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(inTime)) ||
      (outTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(outTime))
    ) {
      go("/attendance", "error", "Enter times in 24-hour HH:MM format.");
    }
    return prisma.attendance.upsert({
      where: { employeeId_date: { employeeId: employee.id, date } },
      create: {
        employeeId: employee.id,
        date,
        status: statusValue,
        inTime: statusValue === "PRESENT" ? inTime || "09:30" : null,
        outTime: statusValue === "PRESENT" ? outTime || "19:30" : null,
      },
      update: {
        status: statusValue,
        inTime: statusValue === "PRESENT" ? inTime || "09:30" : null,
        outTime: statusValue === "PRESENT" ? outTime || "19:30" : null,
      },
    });
  });

  await prisma.$transaction(updates);
  revalidatePath("/attendance");
  revalidatePath("/dashboard");
  go(`/attendance?date=${dateValue}`, "success", "Attendance saved.");
}

export async function submitLeave(formData: FormData) {
  const user = await requireUser();
  const startValue = text(formData, "start_date");
  const endValue = text(formData, "end_date");
  const startDate = parseDate(startValue);
  const endDate = parseDate(endValue);
  const reason = text(formData, "reason");

  if (!user.employeeId) {
    go("/leaves", "error", "Your account is not linked to an employee record.");
  }
  if (!startDate || !endDate || endDate < startDate || !reason) {
    go("/leaves", "error", "Enter valid leave dates and a reason.");
  }

  await prisma.leaveRequest.create({
    data: { employeeId: user.employeeId, startDate, endDate, reason },
  });
  revalidatePath("/leaves");
  revalidatePath("/dashboard");
  go("/leaves", "success", "Leave request submitted.");
}

export async function reviewLeave(formData: FormData) {
  await requireManager();
  const id = text(formData, "id");
  const statusValue = text(formData, "status");
  const managerNote = text(formData, "manager_note");
  if (!id || (statusValue !== "APPROVED" && statusValue !== "REJECTED")) {
    go("/leaves", "error", "Choose a valid leave decision.");
  }
  if (managerNote.length > 2000) {
    go("/leaves", "error", "Manager notes must be 2,000 characters or fewer.");
  }

  const result = await prisma.leaveRequest.updateMany({
    where: { id, status: "PENDING" },
    data: {
      status: statusValue,
      managerNote: managerNote || null,
      reviewedAt: new Date(),
    },
  });
  if (result.count === 0) {
    go("/leaves", "error", "This leave request was already reviewed or no longer exists.");
  }

  revalidatePath("/leaves");
  revalidatePath("/dashboard");
  go("/leaves", "success", "Leave request reviewed.");
}
