create extension if not exists pgcrypto;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  address_line_1 text,
  address_line_2 text,
  location text,
  country text,
  state text,
  district text,
  pincode text,
  mobile_no text,
  email text,
  gst text,
  pan text,
  contact_person text,
  contact_no text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  name text not null,
  address_line_1 text,
  address_line_2 text,
  location text,
  country text,
  state text,
  district text,
  pincode text,
  mobile_no text,
  email text,
  contact_person text,
  contact_no text,
  gst text,
  pan text,
  msme text,
  license_valid_from date,
  license_valid_to date,
  logo_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, code),
  unique (id, organization_id)
);

create table public.modules (
  id uuid primary key default gen_random_uuid(),
  module_key text not null unique,
  name text not null,
  description text,
  is_active boolean not null default true,
  sort_order integer not null default 0
);

create table public.company_modules (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  company_id uuid not null,
  module_id uuid not null references public.modules(id) on delete restrict,
  enabled_at timestamptz not null default now(),
  primary key (company_id, module_id),
  foreign key (company_id, organization_id)
    references public.companies(id, organization_id)
    on delete cascade
);

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  module_id uuid references public.modules(id) on delete restrict,
  page_key text not null unique,
  name text not null,
  route text not null unique,
  is_active boolean not null default true,
  sort_order integer not null default 0
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  company_id uuid not null,
  name text not null,
  description text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, name),
  unique (id, organization_id, company_id),
  foreign key (company_id, organization_id)
    references public.companies(id, organization_id)
    on delete cascade
);

create table public.role_pages (
  role_id uuid not null references public.roles(id) on delete cascade,
  page_id uuid not null references public.pages(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (role_id, page_id)
);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete restrict,
  company_id uuid,
  business_role_id uuid,
  role text not null default 'unassigned'
    check (role in ('superadmin', 'company_admin', 'member', 'unassigned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((company_id is null) or (organization_id is not null)),
  foreign key (company_id, organization_id)
    references public.companies(id, organization_id)
    on delete restrict,
  foreign key (business_role_id, organization_id, company_id)
    references public.roles(id, organization_id, company_id)
);

create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();

insert into public.profiles (user_id)
select id
from auth.users
on conflict (user_id) do nothing;

create function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles as p
  where p.user_id = (select auth.uid())
$$;

create function public.current_organization_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.organization_id
  from public.profiles as p
  where p.user_id = (select auth.uid())
$$;

create function public.current_company_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.company_id
  from public.profiles as p
  where p.user_id = (select auth.uid())
$$;

create function public.is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_app_role() = 'superadmin', false)
$$;

alter table public.organizations enable row level security;
alter table public.companies enable row level security;
alter table public.modules enable row level security;
alter table public.company_modules enable row level security;
alter table public.pages enable row level security;
alter table public.roles enable row level security;
alter table public.role_pages enable row level security;
alter table public.profiles enable row level security;

create policy "superadmins manage organizations"
  on public.organizations for all to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy "users read their organization"
  on public.organizations for select to authenticated
  using (id = (select public.current_organization_id()));

create policy "superadmins manage companies"
  on public.companies for all to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy "users read their company"
  on public.companies for select to authenticated
  using (
    id = (select public.current_company_id())
    and organization_id = (select public.current_organization_id())
  );

create policy "authenticated users read modules"
  on public.modules for select to authenticated
  using (true);

create policy "superadmins manage modules"
  on public.modules for all to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy "users read their company modules"
  on public.company_modules for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and company_id = (select public.current_company_id())
  );

create policy "superadmins manage company modules"
  on public.company_modules for all to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy "authenticated users read pages"
  on public.pages for select to authenticated
  using (true);

create policy "superadmins manage pages"
  on public.pages for all to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy "users read tenant roles"
  on public.roles for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and company_id = (select public.current_company_id())
  );

create policy "superadmins manage all roles"
  on public.roles for all to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy "company admins manage tenant roles"
  on public.roles for all to authenticated
  using (
    public.current_app_role() = 'company_admin'
    and organization_id = (select public.current_organization_id())
    and company_id = (select public.current_company_id())
  )
  with check (
    public.current_app_role() = 'company_admin'
    and organization_id = (select public.current_organization_id())
    and company_id = (select public.current_company_id())
  );

create policy "users read tenant role pages"
  on public.role_pages for select to authenticated
  using (
    exists (
      select 1
      from public.roles as r
      where r.id = role_id
        and r.organization_id = (select public.current_organization_id())
        and r.company_id = (select public.current_company_id())
    )
  );

create policy "superadmins manage all role pages"
  on public.role_pages for all to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy "company admins manage tenant role pages"
  on public.role_pages for all to authenticated
  using (
    public.current_app_role() = 'company_admin'
    and exists (
      select 1
      from public.roles as r
      where r.id = role_id
        and r.organization_id = (select public.current_organization_id())
        and r.company_id = (select public.current_company_id())
    )
  )
  with check (
    public.current_app_role() = 'company_admin'
    and exists (
      select 1
      from public.roles as r
      where r.id = role_id
        and r.organization_id = (select public.current_organization_id())
        and r.company_id = (select public.current_company_id())
    )
  );

create policy "users read their own profile"
  on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));

create policy "superadmins read all profiles"
  on public.profiles for select to authenticated
  using (public.is_superadmin());

grant select, insert, update, delete
  on public.organizations,
     public.companies,
     public.modules,
     public.company_modules,
     public.pages,
     public.roles,
     public.role_pages
  to authenticated;

grant select on public.profiles to authenticated;

insert into public.modules (module_key, name, sort_order) values
  ('hr-payroll', 'HR & Payroll', 10),
  ('sales-crm', 'Sales & CRM', 20),
  ('accounts', 'Accounts', 30),
  ('inventory', 'Inventory', 40),
  ('manufacturing', 'Manufacturing', 50),
  ('logistics', 'Logistics', 60);

insert into public.pages (module_id, page_key, name, route, sort_order)
select m.id, seed.page_key, seed.name, seed.route, seed.sort_order
from (values
  ('platform', 'dashboard', 'Overview', '/dashboard', 1),
  ('platform', 'platform-organizations', 'Organizations', '/dashboard/organizations', 10),
  ('platform', 'platform-companies', 'Companies', '/dashboard/companies', 20),
  ('platform', 'roles', 'Roles', '/dashboard/roles', 30),
  ('platform', 'platform-modules', 'Modules', '/dashboard/modules', 40),
  ('platform', 'platform-pages', 'Pages', '/dashboard/pages', 50),
  ('platform', 'settings', 'Settings', '/dashboard/settings', 60),
  ('hr-payroll', 'hr-payroll-home', 'HR & Payroll', '/dashboard/hr-payroll', 100),
  ('sales-crm', 'sales-crm-home', 'Sales & CRM', '/dashboard/sales-crm', 200),
  ('accounts', 'accounts-home', 'Accounts', '/dashboard/accounts', 300),
  ('inventory', 'inventory-home', 'Inventory', '/dashboard/inventory', 400),
  ('manufacturing', 'manufacturing-home', 'Manufacturing', '/dashboard/manufacturing', 500),
  ('logistics', 'logistics-home', 'Logistics', '/dashboard/logistics', 600)
) as seed(module_key, page_key, name, route, sort_order)
left join public.modules as m on m.module_key = seed.module_key;
