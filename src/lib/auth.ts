import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { createClient } from "@/utils/supabase/server";

export type SessionUser = {
  id: string;
  email: string;
  role: string;
  employeeId: string | null;
};

export async function getCurrentUser(): Promise<SessionUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") throw error;
  if (!data.user?.email) return null;

  const user =
    (await prisma.user.findUnique({
      where: { authUserId: data.user.id },
      select: {
        id: true,
        email: true,
        authUserId: true,
        employeeId: true,
        role: { select: { name: true } },
      },
    })) ??
    (await prisma.user.findUnique({
      where: { email: data.user.email.toLowerCase() },
      select: {
        id: true,
        email: true,
        authUserId: true,
        employeeId: true,
        role: { select: { name: true } },
      },
    }));

  if (!user) return null;
  if (user.authUserId !== data.user.id) {
    await prisma.user.update({
      where: { id: user.id },
      data: { authUserId: data.user.id },
    });
  }

  return {
    id: user.id,
    email: user.email,
    employeeId: user.employeeId,
    role: user.role.name,
  };
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireManager() {
  const user = await requireUser();
  if (!["ADMIN", "MANAGER"].includes(user.role)) redirect("/dashboard");
  return user;
}
