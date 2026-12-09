-- Fresh-install schema for MyOffice on Supabase PostgreSQL.
-- App data is accessed server-side through Prisma; no Supabase Data API
-- policies are defined, so browser clients cannot read these tables directly.

BEGIN;

CREATE TYPE public."EmploymentType" AS ENUM (
    'FULL_TIME',
    'PROBATION',
    'PART_TIME',
    'INTERN'
);

CREATE TYPE public."EmploymentStatus" AS ENUM ('JOINED', 'RELIEVED');
CREATE TYPE public."AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT');
CREATE TYPE public."LeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE public."Role" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."Employee" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "employeeNumber" TEXT NOT NULL,
    "mobile" TEXT,
    "designation" TEXT,
    "department" TEXT,
    "dateOfBirth" DATE,
    "address" TEXT,
    "joiningDate" DATE NOT NULL,
    "employmentType" public."EmploymentType" NOT NULL DEFAULT 'FULL_TIME',
    "employmentStatus" public."EmploymentStatus" NOT NULL DEFAULT 'JOINED',
    "email" TEXT NOT NULL,
    "applicationRoleId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."User" (
    "id" TEXT NOT NULL,
    "authUserId" TEXT,
    "email" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "employeeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."Attendance" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "status" public."AttendanceStatus" NOT NULL,
    "inTime" TEXT,
    "outTime" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."LeaveRequest" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "status" public."LeaveStatus" NOT NULL DEFAULT 'PENDING',
    "managerNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LeaveRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Role_name_key" ON public."Role"("name");
CREATE UNIQUE INDEX "Employee_employeeNumber_key" ON public."Employee"("employeeNumber");
CREATE UNIQUE INDEX "Employee_email_key" ON public."Employee"("email");
CREATE INDEX "Employee_name_idx" ON public."Employee"("name");
CREATE INDEX "Employee_department_idx" ON public."Employee"("department");
CREATE UNIQUE INDEX "User_authUserId_key" ON public."User"("authUserId");
CREATE UNIQUE INDEX "User_email_key" ON public."User"("email");
CREATE UNIQUE INDEX "User_employeeId_key" ON public."User"("employeeId");
CREATE UNIQUE INDEX "Attendance_employeeId_date_key"
    ON public."Attendance"("employeeId", "date");
CREATE INDEX "Attendance_date_idx" ON public."Attendance"("date");
CREATE INDEX "LeaveRequest_employeeId_createdAt_idx"
    ON public."LeaveRequest"("employeeId", "createdAt");
CREATE INDEX "LeaveRequest_status_startDate_idx"
    ON public."LeaveRequest"("status", "startDate");

ALTER TABLE public."Employee"
    ADD CONSTRAINT "Employee_applicationRoleId_fkey"
    FOREIGN KEY ("applicationRoleId") REFERENCES public."Role"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE public."User"
    ADD CONSTRAINT "User_roleId_fkey"
    FOREIGN KEY ("roleId") REFERENCES public."Role"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE public."User"
    ADD CONSTRAINT "User_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES public."Employee"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public."Attendance"
    ADD CONSTRAINT "Attendance_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES public."Employee"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."LeaveRequest"
    ADD CONSTRAINT "LeaveRequest_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES public."Employee"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public."Role" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Employee" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Attendance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."LeaveRequest" ENABLE ROW LEVEL SECURITY;

INSERT INTO public."Role" ("id", "name", "createdAt", "updatedAt")
VALUES
    ('role_admin', 'ADMIN', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('role_manager', 'MANAGER', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('role_employee', 'EMPLOYEE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;

COMMIT;
