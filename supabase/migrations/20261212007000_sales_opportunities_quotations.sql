create sequence if not exists public.quotation_number_seq;

create table if not exists public.products_services (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  code text not null,
  description text,
  unit text not null default 'Each',
  rate numeric(14, 2) not null default 0 check (rate >= 0),
  gst_percentage numeric(5, 2) not null default 0 check (gst_percentage between 0 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  unique (company_id, code)
);

create index if not exists products_services_company_name_idx
  on public.products_services(company_id, lower(name));

create table if not exists public.payment_terms (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  unique (company_id, name)
);

insert into public.payment_terms (company_id, name, description)
select company.id, seed.name, seed.description
from public.companies as company
cross join (values
  ('Due on Receipt', 'Payment is due when the invoice is received.'),
  ('50% Advance, 50% on Delivery', 'Half payment is due in advance; the balance is due on delivery.'),
  ('Net 15', 'Payment is due within 15 days.'),
  ('Net 30', 'Payment is due within 30 days.')
) as seed(name, description)
on conflict (company_id, name) do nothing;

create or replace function public.seed_company_payment_terms()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.payment_terms (company_id, name, description)
  values
    (new.id, 'Due on Receipt', 'Payment is due when the invoice is received.'),
    (new.id, '50% Advance, 50% on Delivery', 'Half payment is due in advance; the balance is due on delivery.'),
    (new.id, 'Net 15', 'Payment is due within 15 days.'),
    (new.id, 'Net 30', 'Payment is due within 30 days.')
  on conflict (company_id, name) do nothing;
  return new;
end;
$$;

drop trigger if exists seed_company_payment_terms on public.companies;

create trigger seed_company_payment_terms
  after insert on public.companies
  for each row execute function public.seed_company_payment_terms();

create table if not exists public.sales_opportunities (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  lead_id uuid not null,
  customer_id uuid not null,
  project_id uuid not null,
  opportunity_name text not null,
  requirement_summary text,
  estimated_deal_value numeric(14, 2) check (estimated_deal_value is null or estimated_deal_value >= 0),
  sales_person uuid not null,
  assigned_date date not null default current_date,
  expected_closing_date date,
  stage text not null default 'New'
    check (stage in ('New', 'Discussion', 'Negotiation', 'Quotation Sent', 'Won', 'Lost')),
  competitor_details text,
  remarks text,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  unique (company_id, lead_id),
  foreign key (lead_id, company_id)
    references public.leads(id, company_id),
  foreign key (customer_id, company_id)
    references public.customers(id, company_id),
  foreign key (project_id, company_id)
    references public.projects(id, company_id),
  foreign key (sales_person, company_id)
    references public.profiles(user_id, company_id),
  foreign key (created_by, company_id)
    references public.profiles(user_id, company_id)
);

create index if not exists sales_opportunities_company_person_idx
  on public.sales_opportunities(company_id, sales_person, stage);

create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  quotation_number text not null,
  quotation_date date not null,
  valid_until date not null,
  customer_id uuid not null,
  lead_id uuid,
  opportunity_id uuid,
  project_id uuid not null,
  contact_person text,
  mobile_number text,
  billing_address text,
  sales_person uuid not null,
  payment_terms_id uuid not null,
  delivery_terms text,
  notes text,
  terms_conditions text,
  subtotal numeric(14, 2) not null default 0,
  discount_amount numeric(14, 2) not null default 0,
  taxable_amount numeric(14, 2) not null default 0,
  gst_amount numeric(14, 2) not null default 0,
  grand_total numeric(14, 2) not null default 0,
  status text not null default 'Draft'
    check (status in ('Draft', 'Sent', 'Viewed', 'Accepted', 'Rejected', 'Expired')),
  latest_version integer not null default 0,
  created_by uuid not null,
  updated_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  unique (company_id, quotation_number),
  foreign key (customer_id, company_id)
    references public.customers(id, company_id),
  foreign key (lead_id, company_id)
    references public.leads(id, company_id),
  foreign key (opportunity_id, company_id)
    references public.sales_opportunities(id, company_id),
  foreign key (project_id, company_id)
    references public.projects(id, company_id),
  foreign key (sales_person, company_id)
    references public.profiles(user_id, company_id),
  foreign key (payment_terms_id, company_id)
    references public.payment_terms(id, company_id),
  foreign key (created_by, company_id)
    references public.profiles(user_id, company_id),
  foreign key (updated_by, company_id)
    references public.profiles(user_id, company_id),
  check (valid_until >= quotation_date)
);

create table if not exists public.quotation_versions (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null,
  company_id uuid not null,
  version_number integer not null,
  quotation_date date not null,
  valid_until date not null,
  customer_id uuid not null,
  lead_id uuid,
  opportunity_id uuid,
  project_id uuid not null,
  contact_person text,
  mobile_number text,
  billing_address text,
  sales_person uuid not null,
  payment_terms_id uuid not null,
  payment_terms_name text not null,
  delivery_terms text,
  notes text,
  terms_conditions text,
  subtotal numeric(14, 2) not null,
  discount_amount numeric(14, 2) not null,
  taxable_amount numeric(14, 2) not null,
  gst_amount numeric(14, 2) not null,
  grand_total numeric(14, 2) not null,
  status text not null check (status in ('Draft', 'Sent', 'Viewed', 'Accepted', 'Rejected', 'Expired')),
  pdf_path text,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (id, company_id),
  unique (quotation_id, version_number),
  foreign key (quotation_id, company_id)
    references public.quotations(id, company_id)
    on delete cascade,
  foreign key (customer_id, company_id)
    references public.customers(id, company_id),
  foreign key (lead_id, company_id)
    references public.leads(id, company_id),
  foreign key (opportunity_id, company_id)
    references public.sales_opportunities(id, company_id),
  foreign key (project_id, company_id)
    references public.projects(id, company_id),
  foreign key (sales_person, company_id)
    references public.profiles(user_id, company_id),
  foreign key (payment_terms_id, company_id)
    references public.payment_terms(id, company_id),
  foreign key (created_by, company_id)
    references public.profiles(user_id, company_id)
);

create index if not exists quotation_versions_company_date_idx
  on public.quotation_versions(company_id, created_at desc);

create table if not exists public.quotation_items (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null,
  company_id uuid not null,
  product_service_id uuid,
  description text not null,
  quantity numeric(12, 3) not null check (quantity > 0),
  unit text not null,
  rate numeric(14, 2) not null check (rate >= 0),
  discount_type text not null check (discount_type in ('amount', 'percentage')),
  discount_value numeric(14, 2) not null check (discount_value >= 0),
  discount_amount numeric(14, 2) not null,
  gst_percentage numeric(5, 2) not null check (gst_percentage between 0 and 100),
  taxable_amount numeric(14, 2) not null,
  tax_amount numeric(14, 2) not null,
  total_amount numeric(14, 2) not null,
  created_at timestamptz not null default now(),
  foreign key (version_id, company_id)
    references public.quotation_versions(id, company_id)
    on delete cascade,
  foreign key (product_service_id, company_id)
    references public.products_services(id, company_id)
);

create index if not exists quotation_items_version_idx
  on public.quotation_items(company_id, version_id);

alter table public.products_services enable row level security;
alter table public.payment_terms enable row level security;
alter table public.sales_opportunities enable row level security;
alter table public.quotations enable row level security;
alter table public.quotation_versions enable row level security;
alter table public.quotation_items enable row level security;

drop policy if exists "company users read products for catalog and quotations" on public.products_services;
create policy "company users read products for catalog and quotations"
  on public.products_services for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/products-services')
      or public.current_user_has_page_access('/dashboard/quotation')
    )
  );

drop policy if exists "company admins manage products" on public.products_services;
create policy "company admins manage products"
  on public.products_services for all to authenticated
  using (
    public.current_app_role() = 'company_admin'
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/products-services')
  )
  with check (
    public.current_app_role() = 'company_admin'
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/products-services')
  );

drop policy if exists "company users read payment terms" on public.payment_terms;
create policy "company users read payment terms"
  on public.payment_terms for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/payment-terms')
      or public.current_user_has_page_access('/dashboard/quotation')
    )
  );

drop policy if exists "company admins manage payment terms" on public.payment_terms;
create policy "company admins manage payment terms"
  on public.payment_terms for all to authenticated
  using (
    public.current_app_role() = 'company_admin'
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/payment-terms')
  )
  with check (
    public.current_app_role() = 'company_admin'
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/payment-terms')
  );

drop policy if exists "company users read assigned opportunities" on public.sales_opportunities;
create policy "company users read assigned opportunities"
  on public.sales_opportunities for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/sales-opportunities')
      or public.current_user_has_page_access('/dashboard/quotation')
    )
    and (
      public.current_app_role() = 'company_admin'
      or sales_person = (select auth.uid())
    )
  );

drop policy if exists "company users read assigned quotations" on public.quotations;
create policy "company users read assigned quotations"
  on public.quotations for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/quotation')
      or public.current_user_has_page_access('/dashboard/quotation-history')
    )
    and (
      public.current_app_role() = 'company_admin'
      or sales_person = (select auth.uid())
    )
  );

drop policy if exists "company users read quotation versions" on public.quotation_versions;
create policy "company users read quotation versions"
  on public.quotation_versions for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and exists (
      select 1
      from public.quotations as quotation
      where quotation.id = quotation_versions.quotation_id
        and quotation.company_id = quotation_versions.company_id
    )
  );

drop policy if exists "company users read quotation items" on public.quotation_items;
create policy "company users read quotation items"
  on public.quotation_items for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and exists (
      select 1
      from public.quotation_versions as version
      join public.quotations as quotation
        on quotation.id = version.quotation_id
       and quotation.company_id = version.company_id
      where version.id = quotation_items.version_id
        and version.company_id = quotation_items.company_id
    )
  );

grant select, insert, update on public.products_services, public.payment_terms to authenticated;
grant select on public.sales_opportunities, public.quotations, public.quotation_versions, public.quotation_items to authenticated;
grant all on public.products_services, public.payment_terms, public.sales_opportunities,
  public.quotations, public.quotation_versions, public.quotation_items to service_role;

drop policy if exists "company users read sales employees" on public.employees;
create policy "company users read sales employees"
  on public.employees for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/sales-opportunities')
      or public.current_user_has_page_access('/dashboard/quotation')
      or public.current_user_has_page_access('/dashboard/quotation-history')
    )
  );

drop policy if exists "company users read sales leads" on public.leads;
create policy "company users read sales leads"
  on public.leads for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/sales-opportunities')
      or public.current_user_has_page_access('/dashboard/quotation')
    )
    and (
      public.current_app_role() = 'company_admin'
      or assigned_to = (select auth.uid())
      or created_by = (select auth.uid())
    )
  );

drop policy if exists "company users read sales customers" on public.customers;
create policy "company users read sales customers"
  on public.customers for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/sales-opportunities')
      or public.current_user_has_page_access('/dashboard/quotation')
    )
  );

drop policy if exists "company users read sales projects" on public.projects;
create policy "company users read sales projects"
  on public.projects for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/sales-opportunities')
      or public.current_user_has_page_access('/dashboard/quotation')
    )
  );

insert into public.role_pages (role_id, page_id)
select role.id, page.id
from public.roles as role
join public.pages as page
  on page.route in (
    '/dashboard/sales-opportunities',
    '/dashboard/quotation',
    '/dashboard/quotation-history',
    '/dashboard/products-services',
    '/dashboard/payment-terms'
  )
join public.company_modules as enabled_module
  on enabled_module.company_id = role.company_id
 and enabled_module.module_id = page.module_id
where role.name = 'Administrator'
  and role.is_system
on conflict (role_id, page_id) do nothing;

create or replace function public.save_sales_opportunity(
  selected_opportunity_id uuid,
  selected_sales_person uuid,
  selected_name text,
  selected_requirement_summary text,
  selected_estimated_deal_value numeric,
  selected_assigned_date date,
  selected_expected_closing_date date,
  selected_stage text,
  selected_competitor_details text,
  selected_remarks text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_company uuid := public.current_company_id();
  current_role text := public.current_app_role();
  previous_sales_person uuid;
  linked_lead uuid;
begin
  if current_user_id is null
     or current_company is null
     or current_role not in ('company_admin', 'member')
     or not public.current_user_has_page_access('/dashboard/sales-opportunities') then
    raise exception 'You are not allowed to update sales opportunities.';
  end if;

  select opportunity.sales_person, opportunity.lead_id
    into previous_sales_person, linked_lead
    from public.sales_opportunities as opportunity
    where opportunity.id = selected_opportunity_id
      and opportunity.company_id = current_company
    for update;
  if not found then
    raise exception 'The sales opportunity was not found in your company.';
  end if;
  if current_role <> 'company_admin' and previous_sales_person <> current_user_id then
    raise exception 'You can update only opportunities assigned to you.';
  end if;
  if not exists (
    select 1
    from public.employees as employee
    where employee.user_id = selected_sales_person
      and employee.company_id = current_company
      and employee.employment_status = 'Joined'
  ) then
    raise exception 'Choose an active sales employee from your company.';
  end if;
  if selected_name is null or length(trim(selected_name)) = 0 then
    raise exception 'Opportunity name is required.';
  end if;
  if selected_stage not in ('New', 'Discussion', 'Negotiation', 'Quotation Sent', 'Won', 'Lost') then
    raise exception 'Choose a valid opportunity stage.';
  end if;
  if selected_estimated_deal_value is not null and selected_estimated_deal_value < 0 then
    raise exception 'Estimated deal value cannot be negative.';
  end if;

  update public.sales_opportunities
    set opportunity_name = trim(selected_name),
        requirement_summary = nullif(trim(selected_requirement_summary), ''),
        estimated_deal_value = selected_estimated_deal_value,
        sales_person = selected_sales_person,
        assigned_date = coalesce(selected_assigned_date, assigned_date),
        expected_closing_date = selected_expected_closing_date,
        stage = selected_stage,
        competitor_details = nullif(trim(selected_competitor_details), ''),
        remarks = nullif(trim(selected_remarks), ''),
        updated_at = now()
    where id = selected_opportunity_id
      and company_id = current_company;

  if previous_sales_person <> selected_sales_person then
    update public.leads
      set assigned_to = selected_sales_person,
          updated_at = now()
      where id = linked_lead
        and company_id = current_company;

    insert into public.lead_assignment_history (
      company_id, lead_id, from_user_id, to_user_id, changed_by, remarks
    ) values (
      current_company, linked_lead, previous_sales_person, selected_sales_person,
      current_user_id, 'Sales opportunity reassignment'
    );
  end if;
end;
$$;

revoke all on function public.save_sales_opportunity(uuid, uuid, text, text, numeric, date, date, text, text, text) from public;
grant execute on function public.save_sales_opportunity(uuid, uuid, text, text, numeric, date, date, text, text, text) to authenticated;

create or replace function public.transfer_qualified_lead(
  selected_lead_id uuid,
  sales_user_id uuid,
  transfer_remarks text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_company uuid := public.current_company_id();
  current_role text := public.current_app_role();
  previous_assignee uuid;
  lead_status text;
  lead_name text;
  lead_summary text;
  lead_value numeric(14, 2);
  lead_closing_date date;
  lead_customer_id uuid;
  lead_project_id uuid;
begin
  if current_user_id is null
     or current_company is null
     or current_role not in ('company_admin', 'member')
     or not public.current_user_has_page_access('/dashboard/todays-follow-ups') then
    raise exception 'You are not allowed to transfer this lead.';
  end if;

  select lead.assigned_to, lead.status, lead.title,
         coalesce(lead.requirement_details, lead.description),
         lead.estimated_budget, lead.expected_closing_date,
         lead.customer_id, lead.project_id
    into previous_assignee, lead_status, lead_name, lead_summary,
         lead_value, lead_closing_date, lead_customer_id, lead_project_id
    from public.leads as lead
    where lead.id = selected_lead_id
      and lead.company_id = current_company
    for update;

  if not found then
    raise exception 'The lead was not found in your company.';
  end if;
  if lead_status <> 'Qualified' then
    raise exception 'Only qualified leads can be transferred to sales.';
  end if;
  if current_role <> 'company_admin' and previous_assignee <> current_user_id then
    raise exception 'You can transfer only leads assigned to you.';
  end if;
  if sales_user_id = previous_assignee then
    raise exception 'Choose a different sales person.';
  end if;
  if not exists (
    select 1 from public.employees as employee
    where employee.user_id = sales_user_id
      and employee.company_id = current_company
      and employee.employment_status = 'Joined'
  ) then
    raise exception 'Choose an active sales employee from your company.';
  end if;

  update public.leads
    set assigned_to = sales_user_id,
        updated_at = now()
    where id = selected_lead_id
      and company_id = current_company;

  insert into public.sales_opportunities (
    company_id, lead_id, customer_id, project_id, opportunity_name,
    requirement_summary, estimated_deal_value, sales_person, assigned_date,
    expected_closing_date, stage, created_by
  ) values (
    current_company, selected_lead_id, lead_customer_id, lead_project_id,
    lead_name, lead_summary, lead_value, sales_user_id, current_date,
    lead_closing_date, 'New', current_user_id
  )
  on conflict (company_id, lead_id) do update
    set sales_person = excluded.sales_person,
        assigned_date = current_date,
        updated_at = now();

  insert into public.lead_assignment_history (
    company_id, lead_id, from_user_id, to_user_id, changed_by, remarks
  ) values (
    current_company,
    selected_lead_id,
    previous_assignee,
    sales_user_id,
    current_user_id,
    nullif(transfer_remarks, '')
  );
end;
$$;

create or replace function public.save_quotation(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_company uuid := public.current_company_id();
  current_role text := public.current_app_role();
  quotation_id uuid := nullif(payload ->> 'id', '')::uuid;
  selected_customer_id uuid := nullif(payload ->> 'customer_id', '')::uuid;
  selected_lead_id uuid := nullif(payload ->> 'lead_id', '')::uuid;
  selected_opportunity_id uuid := nullif(payload ->> 'opportunity_id', '')::uuid;
  selected_project_id uuid := nullif(payload ->> 'project_id', '')::uuid;
  selected_sales_person uuid := nullif(payload ->> 'sales_person', '')::uuid;
  selected_payment_terms_id uuid := nullif(payload ->> 'payment_terms_id', '')::uuid;
  selected_date date := nullif(payload ->> 'quotation_date', '')::date;
  selected_valid_until date := nullif(payload ->> 'valid_until', '')::date;
  selected_status text := coalesce(nullif(payload ->> 'status', ''), 'Draft');
  selected_contact_person text;
  selected_mobile text;
  selected_billing_address text;
  selected_payment_terms_name text;
  existing_sales_person uuid;
  version_number integer;
  version_id uuid := gen_random_uuid();
  quotation_number text;
  quotation_items jsonb := payload -> 'items';
  item jsonb;
  selected_product_id uuid;
  selected_description text;
  selected_unit text;
  selected_discount_type text;
  quantity_value numeric(12, 3);
  rate_value numeric(14, 2);
  discount_value numeric(14, 2);
  gst_value numeric(5, 2);
  gross_value numeric(14, 2);
  line_discount numeric(14, 2);
  line_taxable numeric(14, 2);
  line_tax numeric(14, 2);
  line_total numeric(14, 2);
  subtotal_value numeric(14, 2) := 0;
  discount_total numeric(14, 2) := 0;
  taxable_total numeric(14, 2) := 0;
  gst_total numeric(14, 2) := 0;
  grand_total_value numeric(14, 2) := 0;
begin
  if current_user_id is null
     or current_company is null
     or current_role not in ('company_admin', 'member')
     or not public.current_user_has_page_access('/dashboard/quotation') then
    raise exception 'You are not allowed to save quotations.';
  end if;

  if selected_customer_id is null
     or selected_project_id is null
     or selected_sales_person is null
     or selected_payment_terms_id is null
     or selected_date is null
     or selected_valid_until is null then
    raise exception 'Customer, project, salesperson, payment terms, and quotation dates are required.';
  end if;
  if selected_valid_until < selected_date then
    raise exception 'The quotation validity date cannot be before its quotation date.';
  end if;
  if selected_status not in ('Draft', 'Sent', 'Viewed', 'Accepted', 'Rejected', 'Expired') then
    raise exception 'Choose a valid quotation status.';
  end if;
  if jsonb_typeof(quotation_items) is distinct from 'array' then
    raise exception 'Quotation items must be provided as a list.';
  end if;
  if jsonb_array_length(quotation_items) = 0
     or jsonb_array_length(quotation_items) > 100 then
    raise exception 'A quotation must contain between 1 and 100 items.';
  end if;
  if current_role <> 'company_admin' and selected_sales_person <> current_user_id then
    raise exception 'You can create quotations only for yourself.';
  end if;

  select coalesce(nullif(customer.contact_person, ''), customer.customer_name),
         customer.mobile_number,
         customer.address
    into selected_contact_person, selected_mobile, selected_billing_address
    from public.customers as customer
    where customer.id = selected_customer_id
      and customer.company_id = current_company;
  if not found then
    raise exception 'Choose a customer from your company.';
  end if;
  if not exists (
    select 1 from public.projects as project
    where project.id = selected_project_id
      and project.company_id = current_company
      and project.status = 'Active'
  ) then
    raise exception 'Choose an active project from your company.';
  end if;
  if not exists (
    select 1 from public.employees as employee
    where employee.user_id = selected_sales_person
      and employee.company_id = current_company
      and employee.employment_status = 'Joined'
  ) then
    raise exception 'Choose an active salesperson from your company.';
  end if;
  select terms.name into selected_payment_terms_name
    from public.payment_terms as terms
    where terms.id = selected_payment_terms_id
      and terms.company_id = current_company
      and terms.is_active;
  if not found then
    raise exception 'Choose active payment terms from your company.';
  end if;

  if selected_lead_id is not null and not exists (
    select 1 from public.leads as lead
    where lead.id = selected_lead_id
      and lead.company_id = current_company
      and lead.customer_id = selected_customer_id
      and lead.project_id = selected_project_id
  ) then
    raise exception 'The selected lead must match the customer and project.';
  end if;
  if selected_opportunity_id is not null and not exists (
    select 1 from public.sales_opportunities as opportunity
    where opportunity.id = selected_opportunity_id
      and opportunity.company_id = current_company
      and opportunity.customer_id = selected_customer_id
      and opportunity.project_id = selected_project_id
      and (selected_lead_id is null or opportunity.lead_id = selected_lead_id)
  ) then
    raise exception 'The selected opportunity must match the customer, project, and lead.';
  end if;

  if current_role <> 'company_admin' and quotation_id is not null then
    select quotation.sales_person into existing_sales_person
      from public.quotations as quotation
      where quotation.id = quotation_id
        and quotation.company_id = current_company
      for update;
    if not found or existing_sales_person <> current_user_id then
      raise exception 'You can edit only quotations assigned to you.';
    end if;
  end if;

  for item in select value from jsonb_array_elements(quotation_items) as rows(value)
  loop
    selected_product_id := nullif(item ->> 'product_service_id', '')::uuid;
    selected_description := nullif(trim(item ->> 'description'), '');
    selected_unit := nullif(trim(item ->> 'unit'), '');
    selected_discount_type := coalesce(nullif(item ->> 'discount_type', ''), 'amount');
    quantity_value := (item ->> 'quantity')::numeric;
    rate_value := (item ->> 'rate')::numeric;
    discount_value := coalesce(nullif(item ->> 'discount_value', '')::numeric, 0);
    gst_value := (item ->> 'gst_percentage')::numeric;

    if selected_description is null or selected_unit is null
       or quantity_value is null or rate_value is null or gst_value is null
       or quantity_value <= 0 or rate_value < 0
       or gst_value < 0 or gst_value > 100 then
      raise exception 'Check each quotation item description, unit, quantity, rate, and GST.';
    end if;
    if selected_discount_type not in ('amount', 'percentage')
       or discount_value < 0
       or (selected_discount_type = 'percentage' and discount_value > 100) then
      raise exception 'Enter a valid item discount.';
    end if;
    if selected_product_id is not null and not exists (
      select 1 from public.products_services as product
      where product.id = selected_product_id
        and product.company_id = current_company
        and product.is_active
    ) then
      raise exception 'Choose an active product or service from your company.';
    end if;

    gross_value := round(quantity_value * rate_value, 2);
    line_discount := case
      when selected_discount_type = 'percentage'
        then round(gross_value * discount_value / 100, 2)
      else round(discount_value, 2)
    end;
    if line_discount > gross_value then
      raise exception 'An item discount cannot exceed its line amount.';
    end if;
    line_taxable := gross_value - line_discount;
    line_tax := round(line_taxable * gst_value / 100, 2);
    line_total := line_taxable + line_tax;

    subtotal_value := subtotal_value + gross_value;
    discount_total := discount_total + line_discount;
    taxable_total := taxable_total + line_taxable;
    gst_total := gst_total + line_tax;
  end loop;
  grand_total_value := taxable_total + gst_total;

  if quotation_id is null then
    quotation_id := gen_random_uuid();
    quotation_number := 'QTN-' || to_char(selected_date, 'YYYY') || '-' ||
      lpad(nextval('public.quotation_number_seq')::text, 6, '0');
    version_number := 1;
    insert into public.quotations (
      id, company_id, quotation_number, quotation_date, valid_until,
      customer_id, lead_id, opportunity_id, project_id, contact_person,
      mobile_number, billing_address, sales_person, payment_terms_id,
      delivery_terms, notes, terms_conditions, subtotal, discount_amount,
      taxable_amount, gst_amount, grand_total, status, latest_version,
      created_by, updated_by
    ) values (
      quotation_id, current_company, quotation_number, selected_date, selected_valid_until,
      selected_customer_id, selected_lead_id, selected_opportunity_id, selected_project_id,
      selected_contact_person, selected_mobile, selected_billing_address,
      selected_sales_person, selected_payment_terms_id,
      nullif(trim(payload ->> 'delivery_terms'), ''),
      nullif(trim(payload ->> 'notes'), ''),
      nullif(trim(payload ->> 'terms_conditions'), ''),
      subtotal_value, discount_total, taxable_total, gst_total, grand_total_value,
      selected_status, version_number, current_user_id, current_user_id
    );
  else
    select quotation.latest_version, quotation.sales_person, quotation.quotation_number
      into version_number, existing_sales_person, quotation_number
      from public.quotations as quotation
      where quotation.id = quotation_id
        and quotation.company_id = current_company
      for update;
    if not found then
      raise exception 'The quotation was not found in your company.';
    end if;
    if current_role <> 'company_admin' and existing_sales_person <> current_user_id then
      raise exception 'You can edit only quotations assigned to you.';
    end if;
    version_number := version_number + 1;
    update public.quotations
      set quotation_date = selected_date,
          valid_until = selected_valid_until,
          customer_id = selected_customer_id,
          lead_id = selected_lead_id,
          opportunity_id = selected_opportunity_id,
          project_id = selected_project_id,
          contact_person = selected_contact_person,
          mobile_number = selected_mobile,
          billing_address = selected_billing_address,
          sales_person = selected_sales_person,
          payment_terms_id = selected_payment_terms_id,
          delivery_terms = nullif(trim(payload ->> 'delivery_terms'), ''),
          notes = nullif(trim(payload ->> 'notes'), ''),
          terms_conditions = nullif(trim(payload ->> 'terms_conditions'), ''),
          subtotal = subtotal_value,
          discount_amount = discount_total,
          taxable_amount = taxable_total,
          gst_amount = gst_total,
          grand_total = grand_total_value,
          status = selected_status,
          latest_version = version_number,
          updated_by = current_user_id,
          updated_at = now()
      where id = quotation_id
        and company_id = current_company;
  end if;

  insert into public.quotation_versions (
    id, quotation_id, company_id, version_number, quotation_date, valid_until,
    customer_id, lead_id, opportunity_id, project_id, contact_person,
    mobile_number, billing_address, sales_person, payment_terms_id,
    payment_terms_name, delivery_terms, notes, terms_conditions, subtotal,
    discount_amount, taxable_amount, gst_amount, grand_total, status, created_by
  ) values (
    version_id, quotation_id, current_company, version_number, selected_date,
    selected_valid_until, selected_customer_id, selected_lead_id,
    selected_opportunity_id, selected_project_id, selected_contact_person,
    selected_mobile, selected_billing_address, selected_sales_person,
    selected_payment_terms_id, selected_payment_terms_name,
    nullif(trim(payload ->> 'delivery_terms'), ''),
    nullif(trim(payload ->> 'notes'), ''),
    nullif(trim(payload ->> 'terms_conditions'), ''),
    subtotal_value, discount_total, taxable_total, gst_total,
    grand_total_value, selected_status, current_user_id
  );

  for item in select value from jsonb_array_elements(quotation_items) as rows(value)
  loop
    selected_product_id := nullif(item ->> 'product_service_id', '')::uuid;
    selected_description := nullif(trim(item ->> 'description'), '');
    selected_unit := nullif(trim(item ->> 'unit'), '');
    selected_discount_type := coalesce(nullif(item ->> 'discount_type', ''), 'amount');
    quantity_value := (item ->> 'quantity')::numeric;
    rate_value := (item ->> 'rate')::numeric;
    discount_value := coalesce(nullif(item ->> 'discount_value', '')::numeric, 0);
    gst_value := (item ->> 'gst_percentage')::numeric;
    gross_value := round(quantity_value * rate_value, 2);
    line_discount := case
      when selected_discount_type = 'percentage'
        then round(gross_value * discount_value / 100, 2)
      else round(discount_value, 2)
    end;
    line_taxable := gross_value - line_discount;
    line_tax := round(line_taxable * gst_value / 100, 2);
    line_total := line_taxable + line_tax;

    insert into public.quotation_items (
      version_id, company_id, product_service_id, description,
      quantity, unit, rate, discount_type, discount_value,
      discount_amount, gst_percentage, taxable_amount, tax_amount, total_amount
    ) values (
      version_id, current_company, selected_product_id, selected_description,
      quantity_value, selected_unit, rate_value, selected_discount_type,
      discount_value, line_discount, gst_value, line_taxable, line_tax, line_total
    );
  end loop;

  return quotation_id;
end;
$$;

revoke all on function public.save_quotation(jsonb) from public;
grant execute on function public.save_quotation(jsonb) to authenticated;

create or replace function public.transfer_qualified_lead(
  selected_lead_id uuid,
  sales_user_id uuid,
  transfer_remarks text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_company uuid := public.current_company_id();
  current_role text := public.current_app_role();
  previous_assignee uuid;
  lead_status text;
  lead_name text;
  lead_summary text;
  lead_value numeric(14, 2);
  lead_closing_date date;
  lead_customer_id uuid;
  lead_project_id uuid;
begin
  if current_user_id is null
     or current_company is null
     or current_role not in ('company_admin', 'member')
     or not public.current_user_has_page_access('/dashboard/todays-follow-ups') then
    raise exception 'You are not allowed to transfer this lead.';
  end if;

  select lead.assigned_to, lead.status, lead.title,
         coalesce(lead.requirement_details, lead.description),
         lead.estimated_budget, lead.expected_closing_date,
         lead.customer_id, lead.project_id
    into previous_assignee, lead_status, lead_name, lead_summary,
         lead_value, lead_closing_date, lead_customer_id, lead_project_id
    from public.leads as lead
    where lead.id = selected_lead_id
      and lead.company_id = current_company
    for update;

  if not found then
    raise exception 'The lead was not found in your company.';
  end if;
  if lead_status <> 'Qualified' then
    raise exception 'Only qualified leads can be transferred to sales.';
  end if;
  if current_role <> 'company_admin' and previous_assignee <> current_user_id then
    raise exception 'You can transfer only leads assigned to you.';
  end if;
  if sales_user_id = previous_assignee then
    raise exception 'Choose a different sales person.';
  end if;
  if not exists (
    select 1 from public.employees as employee
    where employee.user_id = sales_user_id
      and employee.company_id = current_company
      and employee.employment_status = 'Joined'
  ) then
    raise exception 'Choose an active sales employee from your company.';
  end if;

  update public.leads
    set assigned_to = sales_user_id,
        updated_at = now()
    where id = selected_lead_id
      and company_id = current_company;

  insert into public.sales_opportunities (
    company_id, lead_id, customer_id, project_id, opportunity_name,
    requirement_summary, estimated_deal_value, sales_person, assigned_date,
    expected_closing_date, stage, created_by
  ) values (
    current_company, selected_lead_id, lead_customer_id, lead_project_id,
    lead_name, lead_summary, lead_value, sales_user_id, current_date,
    lead_closing_date, 'New', current_user_id
  )
  on conflict (company_id, lead_id) do update
    set sales_person = excluded.sales_person,
        assigned_date = current_date,
        updated_at = now();

  insert into public.lead_assignment_history (
    company_id, lead_id, from_user_id, to_user_id, changed_by, remarks
  ) values (
    current_company,
    selected_lead_id,
    previous_assignee,
    sales_user_id,
    current_user_id,
    nullif(transfer_remarks, '')
  );
end;
$$;

revoke all on function public.transfer_qualified_lead(uuid, uuid, text) from public;
grant execute on function public.transfer_qualified_lead(uuid, uuid, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'quotation-pdfs',
  'quotation-pdfs',
  false,
  10485760,
  array['application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
