ALTER TABLE "User"
    ADD COLUMN "authUserId" TEXT,
    DROP COLUMN "passwordHash";

CREATE UNIQUE INDEX "User_authUserId_key" ON "User"("authUserId");
