import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { readSession, type SessionUser } from "@/lib/session";

export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await readSession();
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: {
      id: true,
      email: true,
      employeeId: true,
      role: { select: { name: true } },
    },
  });

  if (!user) return null;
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
