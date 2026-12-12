create table public.employees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique,
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  emp_id text not null,
  email text not null,
  mobile text,
  designation text,
  department text,
  dob date,
  address text,
  joining_date date,
  employment_type text not null default 'Full Time'
    check (employment_type in ('Full Time', 'Probation', 'Part-time', 'Intern')),
  employment_status text not null default 'Joined'
    check (employment_status in ('Joined', 'Relieved')),
  image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  foreign key (user_id, company_id)
    references public.profiles(user_id, company_id)
    on delete cascade
);

create unique index employees_company_emp_id_unique
  on public.employees(company_id, lower(emp_id));

create unique index employees_email_unique
  on public.employees(lower(email));

create index employees_company_name_idx
  on public.employees(company_id, lower(name));

insert into public.employees (user_id, company_id, name, emp_id, email)
select
  profile.user_id,
  profile.company_id,
  coalesce(
    nullif(auth_user.raw_user_meta_data ->> 'full_name', ''),
    nullif(profile.username, ''),
    split_part(auth_user.email, '@', 1)
  ),
  'EMP-' || upper(substr(replace(profile.user_id::text, '-', ''), 1, 12)),
  auth_user.email
from public.profiles as profile
join auth.users as auth_user on auth_user.id = profile.user_id
where profile.company_id is not null
  and auth_user.email is not null
on conflict (user_id) do nothing;

create function public.ensure_company_employee_directory_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee_email text;
  employee_name text;
begin
  if new.company_id is null then
    return new;
  end if;

  select auth_user.email,
         coalesce(
           nullif(auth_user.raw_user_meta_data ->> 'full_name', ''),
           nullif(new.username, ''),
           split_part(auth_user.email, '@', 1)
         )
    into employee_email, employee_name
    from auth.users as auth_user
    where auth_user.id = new.user_id;

  if employee_email is null then
    return new;
  end if;

  insert into public.employees (user_id, company_id, name, emp_id, email)
  values (
    new.user_id,
    new.company_id,
    employee_name,
    'EMP-' || upper(substr(replace(new.user_id::text, '-', ''), 1, 12)),
    employee_email
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create trigger ensure_company_employee_directory_entry
  after insert or update of company_id on public.profiles
  for each row execute function public.ensure_company_employee_directory_entry();

create table public.employee_education (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null,
  company_id uuid not null,
  degree text not null,
  completion_year smallint not null
    check (completion_year between 1900 and 2200),
  percentage numeric(5, 2) not null
    check (percentage >= 0 and percentage <= 100),
  college text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (employee_id, company_id)
    references public.employees(id, company_id)
    on delete cascade
);

create index employee_education_employee_idx
  on public.employee_education(company_id, employee_id);

alter table public.employees enable row level security;
alter table public.employee_education enable row level security;

create policy "company users read employees for assigned workflows"
  on public.employees for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/employee-list')
      or public.current_user_has_page_access('/dashboard/add-customer')
      or public.current_user_has_page_access('/dashboard/add-new-lead')
      or public.current_user_has_page_access('/dashboard/lead-list')
      or public.current_user_has_page_access('/dashboard/todays-follow-ups')
      or public.current_user_has_page_access('/dashboard/pending-follow-ups')
      or public.current_user_has_page_access('/dashboard/follow-up-history')
      or public.current_user_has_page_access('/dashboard/call-reports')
    )
  );

create policy "company users read employee education"
  on public.employee_education for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/employee-list')
  );

grant select on public.employees, public.employee_education to authenticated;
grant all on public.employees, public.employee_education to service_role;

insert into public.role_pages (role_id, page_id)
select role.id, page.id
from public.roles as role
join public.pages as page
  on page.page_key = 'employee-list'
 and page.route = '/dashboard/employee-list'
join public.company_modules as enabled_module
  on enabled_module.company_id = role.company_id
 and enabled_module.module_id = page.module_id
where role.name = 'Administrator'
  and role.is_system
on conflict (role_id, page_id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'employee-photos',
  'employee-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
