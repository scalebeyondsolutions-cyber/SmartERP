alter table public.profiles
  add constraint profiles_user_company_unique unique (user_id, company_id);

create table public.customer_categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (company_id, name),
  unique (id, company_id)
);

create table public.project_categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (company_id, name),
  unique (id, company_id)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  customer_type text not null check (customer_type in ('Individual', 'Business', 'Institution')),
  customer_name text not null,
  company_institution_name text,
  contact_person text,
  mobile_number text not null,
  alternate_mobile text,
  email_address text,
  address text,
  city text,
  district text,
  state text not null,
  pincode text,
  category_id uuid not null,
  lead_source text not null check (lead_source in ('Field Visit', 'Reference', 'Other')),
  visited_by uuid not null,
  visit_date date not null,
  visit_notes text,
  next_visit_date date,
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (id, company_id),
  foreign key (category_id, company_id)
    references public.customer_categories(id, company_id),
  foreign key (visited_by, company_id)
    references public.profiles(user_id, company_id),
  foreign key (created_by, company_id)
    references public.profiles(user_id, company_id)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  code text not null,
  description text,
  category_id uuid not null,
  estimated_value numeric(14, 2),
  start_date date,
  end_date date,
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  unique (company_id, code),
  foreign key (category_id, company_id)
    references public.project_categories(id, company_id),
  check (estimated_value is null or estimated_value >= 0),
  check (start_date is null or end_date is null or end_date >= start_date)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  customer_id uuid not null,
  project_id uuid not null,
  title text not null,
  description text,
  requirement_details text,
  estimated_budget numeric(14, 2),
  expected_closing_date date,
  priority text not null default 'Medium' check (priority in ('High', 'Medium', 'Low')),
  source text not null check (source in ('Field Visit', 'Reference', 'Other')),
  created_by uuid not null,
  assigned_to uuid not null,
  created_at timestamptz not null default now(),
  status text not null default 'Assigned'
    check (status in ('New', 'Assigned', 'Contacted', 'Qualified', 'Not Interested', 'Converted', 'Lost')),
  updated_at timestamptz not null default now(),
  foreign key (customer_id, company_id)
    references public.customers(id, company_id),
  foreign key (project_id, company_id)
    references public.projects(id, company_id),
  foreign key (created_by, company_id)
    references public.profiles(user_id, company_id),
  foreign key (assigned_to, company_id)
    references public.profiles(user_id, company_id),
  check (estimated_budget is null or estimated_budget >= 0)
);

create function public.current_user_has_page_access(target_route text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles profile
    join public.role_pages assignment
      on assignment.role_id = profile.business_role_id
    join public.pages page
      on page.id = assignment.page_id
    where profile.user_id = (select auth.uid())
      and profile.company_id = (select public.current_company_id())
      and page.route = target_route
      and page.is_active
  )
$$;

revoke all on function public.current_user_has_page_access(text) from public;
grant execute on function public.current_user_has_page_access(text) to authenticated;

create index customers_company_created_idx on public.customers(company_id, created_at desc);
create index projects_company_name_idx on public.projects(company_id, name);
create index leads_company_created_idx on public.leads(company_id, created_at desc);
create index leads_company_assigned_status_idx on public.leads(company_id, assigned_to, status);

alter table public.customer_categories enable row level security;
alter table public.project_categories enable row level security;
alter table public.customers enable row level security;
alter table public.projects enable row level security;
alter table public.leads enable row level security;

create policy "company users read customer categories"
  on public.customer_categories for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/add-customer')
      or public.current_user_has_page_access('/dashboard/customer-categories')
    )
  );

create policy "company admins manage customer categories"
  on public.customer_categories for all to authenticated
  using (
    public.current_app_role() = 'company_admin'
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/customer-categories')
  )
  with check (
    public.current_app_role() = 'company_admin'
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/customer-categories')
  );

create policy "company users read project categories"
  on public.project_categories for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/projects')
      or public.current_user_has_page_access('/dashboard/project-categories')
    )
  );

create policy "company admins manage project categories"
  on public.project_categories for all to authenticated
  using (
    public.current_app_role() = 'company_admin'
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/project-categories')
  )
  with check (
    public.current_app_role() = 'company_admin'
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/project-categories')
  );

create policy "company users read customers"
  on public.customers for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/add-customer')
      or public.current_user_has_page_access('/dashboard/add-new-lead')
      or public.current_user_has_page_access('/dashboard/lead-list')
    )
  );

create policy "company users register customers"
  on public.customers for insert to authenticated
  with check (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/add-customer')
  );

create policy "company users update customers"
  on public.customers for update to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/add-customer')
  )
  with check (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/add-customer')
  );

create policy "company users delete customers"
  on public.customers for delete to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/add-customer')
  );

create policy "company users read projects"
  on public.projects for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/projects')
      or public.current_user_has_page_access('/dashboard/add-new-lead')
      or public.current_user_has_page_access('/dashboard/lead-list')
    )
  );

create policy "company users create projects"
  on public.projects for insert to authenticated
  with check (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/projects')
  );

create policy "company users update projects"
  on public.projects for update to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/projects')
  )
  with check (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/projects')
  );

create policy "company users delete projects"
  on public.projects for delete to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/projects')
  );

create policy "company users read leads"
  on public.leads for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/lead-list')
      or public.current_user_has_page_access('/dashboard/add-new-lead')
    )
  );

create policy "company users create leads"
  on public.leads for insert to authenticated
  with check (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/add-new-lead')
  );

create policy "company users update leads"
  on public.leads for update to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/add-new-lead')
  )
  with check (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/add-new-lead')
  );

create policy "company users delete leads"
  on public.leads for delete to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/add-new-lead')
  );

create policy "company users read company profile directory"
  on public.profiles for select to authenticated
  using (company_id = (select public.current_company_id()));

grant select, insert, update, delete
  on public.customer_categories,
     public.project_categories,
     public.customers,
     public.projects,
     public.leads
  to authenticated;

insert into public.customer_categories (company_id, name, sort_order)
select c.id, seed.name, seed.sort_order
from public.companies c
cross join (values
  ('General', 10),
  ('Prospect', 20),
  ('Existing Customer', 30),
  ('VIP', 40)
) as seed(name, sort_order)
on conflict (company_id, name) do nothing;

insert into public.project_categories (company_id, name, sort_order)
select c.id, seed.name, seed.sort_order
from public.companies c
cross join (values
  ('Marketing', 10),
  ('Web Development', 20),
  ('Software Development', 30),
  ('Education ERP', 40),
  ('Branding & Design', 50)
) as seed(name, sort_order)
on conflict (company_id, name) do nothing;

insert into public.projects (company_id, name, code, category_id)
select c.id, seed.name, seed.code, category.id
from public.companies c
cross join (values
  ('Digital Marketing', 'DIG-MKT', 'Marketing'),
  ('Website Development', 'WEB-DEV', 'Web Development'),
  ('Software Development', 'SOFT-DEV', 'Software Development'),
  ('School ERP', 'SCHOOL-ERP', 'Education ERP'),
  ('College ERP', 'COLLEGE-ERP', 'Education ERP'),
  ('Branding & Design', 'BRANDING', 'Branding & Design'),
  ('Social Media Marketing', 'SOCIAL-MKT', 'Marketing')
) as seed(name, code, category_name)
join public.project_categories category
  on category.company_id = c.id
 and category.name = seed.category_name
on conflict (company_id, code) do nothing;

create function public.seed_company_crm_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.customer_categories (company_id, name, sort_order) values
    (new.id, 'General', 10),
    (new.id, 'Prospect', 20),
    (new.id, 'Existing Customer', 30),
    (new.id, 'VIP', 40);

  insert into public.project_categories (company_id, name, sort_order) values
    (new.id, 'Marketing', 10),
    (new.id, 'Web Development', 20),
    (new.id, 'Software Development', 30),
    (new.id, 'Education ERP', 40),
    (new.id, 'Branding & Design', 50);

  insert into public.projects (company_id, name, code, category_id)
  select new.id, seed.name, seed.code, category.id
  from (values
    ('Digital Marketing', 'DIG-MKT', 'Marketing'),
    ('Website Development', 'WEB-DEV', 'Web Development'),
    ('Software Development', 'SOFT-DEV', 'Software Development'),
    ('School ERP', 'SCHOOL-ERP', 'Education ERP'),
    ('College ERP', 'COLLEGE-ERP', 'Education ERP'),
    ('Branding & Design', 'BRANDING', 'Branding & Design'),
    ('Social Media Marketing', 'SOCIAL-MKT', 'Marketing')
  ) as seed(name, code, category_name)
  join public.project_categories category
    on category.company_id = new.id
   and category.name = seed.category_name;
  return new;
end;
$$;

create trigger seed_company_crm_categories_after_insert
  after insert on public.companies
  for each row execute procedure public.seed_company_crm_categories();

insert into public.pages (module_id, page_key, name, route, sort_order)
select m.id, 'project-categories', 'Project Categories', '/dashboard/project-categories', 35
from public.modules m
where m.module_key = 'crm-management'
on conflict (page_key) do update
set module_id = excluded.module_id,
    name = excluded.name,
    route = excluded.route,
    sort_order = excluded.sort_order,
    is_active = true;

insert into public.role_pages (role_id, page_id)
select r.id, p.id
from public.roles r
join public.company_modules cm
  on cm.company_id = r.company_id
 and cm.organization_id = r.organization_id
join public.pages p on p.module_id = cm.module_id and p.is_active
where r.is_system
on conflict (role_id, page_id) do nothing;
