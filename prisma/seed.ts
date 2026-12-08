import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { createSupabaseAdminClient } from "../src/lib/supabase-admin";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("Set DATABASE_URL before seeding.");

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

async function findAuthUserByEmail(
  supabaseAdmin: ReturnType<typeof createSupabaseAdminClient>,
  email: string,
) {
  const perPage = 1000;
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error) throw error;

    const user = data.users.find(
      (candidate) => candidate.email?.toLowerCase() === email,
    );
    if (user) return user;
    if (data.users.length < perPage) return null;
  }
}

async function main() {
  const [adminRole, managerRole, employeeRole] = await Promise.all(
    ["ADMIN", "MANAGER", "EMPLOYEE"].map((name) =>
      prisma.role.upsert({
        where: { name },
        update: {},
        create: { name },
      }),
    ),
  );

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password || password.length < 12) {
    throw new Error(
      "Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters before seeding.",
    );
  }

  const supabaseAdmin = createSupabaseAdminClient();
  const existingUser = await findAuthUserByEmail(supabaseAdmin, email);
  const authResult = existingUser
    ? await supabaseAdmin.auth.admin.updateUserById(existingUser.id, {
        email,
        password,
        email_confirm: true,
      })
    : await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });

  if (authResult.error) throw authResult.error;
  if (!authResult.data.user) {
    throw new Error("Supabase Auth did not return the administrator account.");
  }

  const linkedAccount = await prisma.user.findUnique({
    where: { authUserId: authResult.data.user.id },
  });
  if (linkedAccount) {
    await prisma.user.update({
      where: { id: linkedAccount.id },
      data: { email, roleId: adminRole.id },
    });
  } else {
    await prisma.user.upsert({
      where: { email },
      update: { authUserId: authResult.data.user.id, roleId: adminRole.id },
      create: {
        email,
        authUserId: authResult.data.user.id,
        roleId: adminRole.id,
      },
    });
  }

  console.info(
    `Seeded roles ${adminRole.name}, ${managerRole.name}, ${employeeRole.name} and Supabase administrator ${email}.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
