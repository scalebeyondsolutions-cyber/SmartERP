alter table public.organizations
  add column if not exists msme text,
  add column if not exists logo_path text;

alter table public.profiles
  add column if not exists username text unique;

create table if not exists public.organization_modules (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  module_id uuid not null references public.modules(id) on delete restrict,
  enabled_at timestamptz not null default now(),
  primary key (organization_id, module_id)
);

alter table public.organization_modules enable row level security;

create policy "superadmins manage organization modules"
  on public.organization_modules for all to authenticated
  using (public.is_superadmin())
  with check (public.is_superadmin());

create policy "users read their organization modules"
  on public.organization_modules for select to authenticated
  using (organization_id = (select public.current_organization_id()));

grant select, insert, update, delete on public.organization_modules to authenticated;

insert into public.modules (module_key, name, sort_order) values
  ('settings', 'Settings', 10),
  ('system-settings', 'System Settings', 20),
  ('employee-assignment', 'Employee & Assignment', 30),
  ('crm-management', 'CRM Management', 60),
  ('lead-management', 'Lead Management', 70),
  ('telecalling-follow-up', 'Telecalling & Follow-up', 80),
  ('sales-management', 'Sales Management', 90),
  ('crm-reports', 'CRM Reports', 100)
on conflict (module_key) do update
set name = excluded.name, sort_order = excluded.sort_order;

update public.modules
set name = 'Sales', sort_order = 50
where module_key = 'sales-crm';

update public.modules
set name = 'HR & Payroll', sort_order = 40
where module_key = 'hr-payroll';

insert into public.pages (module_id, page_key, name, route, sort_order)
select m.id, seed.page_key, seed.name, seed.route, seed.sort_order
from (values
  ('settings', 'master-data', 'Master data', '/dashboard/master-data', 10),
  ('system-settings', 'roles', 'Roles', '/dashboard/roles', 10),
  ('system-settings', 'users', 'Users', '/dashboard/users', 20),
  ('system-settings', 'financial-year', 'Financial Year', '/dashboard/financial-year', 30),
  ('employee-assignment', 'employee-list', 'Employee List', '/dashboard/employee-list', 10),
  ('employee-assignment', 'team-management', 'Team Management', '/dashboard/team-management', 20),
  ('employee-assignment', 'lead-assignment', 'Lead Assignment', '/dashboard/lead-assignment', 30),
  ('employee-assignment', 'target-management', 'Target Management', '/dashboard/target-management', 40),
  ('hr-payroll', 'employee-dashboard', 'Employee Dashboard', '/dashboard/employee-dashboard', 10),
  ('hr-payroll', 'employees', 'Employees', '/dashboard/employees', 20),
  ('hr-payroll', 'payroll', 'Payroll', '/dashboard/payroll', 30),
  ('hr-payroll', 'salary-slip', 'Salary Slip', '/dashboard/salary-slip', 40),
  ('hr-payroll', 'hr-report', 'Report', '/dashboard/hr-report', 50),
  ('sales-crm', 'sales-dashboard', 'Sales Dashboard', '/dashboard/sales-dashboard', 10),
  ('sales-crm', 'generate-invoice', 'Generate Invoice', '/dashboard/generate-invoice', 20),
  ('sales-crm', 'invoice-list', 'Invoice List', '/dashboard/invoice-list', 30),
  ('sales-crm', 'payment-collection', 'Payment Collection', '/dashboard/payment-collection', 40),
  ('sales-crm', 'outstanding-payments', 'Outstanding Payments', '/dashboard/outstanding-payments', 50),
  ('crm-management', 'projects', 'Projects', '/dashboard/projects', 10),
  ('crm-management', 'products-services', 'Products / Services', '/dashboard/products-services', 20),
  ('crm-management', 'customer-categories', 'Customer Categories', '/dashboard/customer-categories', 30),
  ('crm-management', 'lead-sources', 'Lead Sources', '/dashboard/lead-sources', 40),
  ('crm-management', 'lead-status', 'Lead Status', '/dashboard/lead-status', 50),
  ('crm-management', 'follow-up-types', 'Follow-up Types', '/dashboard/follow-up-types', 60),
  ('crm-management', 'payment-terms', 'Payment Terms', '/dashboard/payment-terms', 70),
  ('crm-management', 'add-customer', 'Add Customer', '/dashboard/add-customer', 80),
  ('lead-management', 'lead-dashboard', 'Lead Dashboard', '/dashboard/lead-dashboard', 10),
  ('lead-management', 'add-new-lead', 'Add New Lead', '/dashboard/add-new-lead', 20),
  ('lead-management', 'lead-list', 'Lead List', '/dashboard/lead-list', 30),
  ('lead-management', 'my-leads', 'My Leads', '/dashboard/my-leads', 40),
  ('lead-management', 'unassigned-leads', 'Unassigned Leads', '/dashboard/unassigned-leads', 50),
  ('lead-management', 'lead-transfer', 'Lead Transfer', '/dashboard/lead-transfer', 60),
  ('telecalling-follow-up', 'telecalling-dashboard', 'Telecalling Dashboard', '/dashboard/telecalling-dashboard', 10),
  ('telecalling-follow-up', 'todays-follow-ups', 'Today''s Follow-ups', '/dashboard/todays-follow-ups', 20),
  ('telecalling-follow-up', 'pending-follow-ups', 'Pending Follow-ups', '/dashboard/pending-follow-ups', 30),
  ('telecalling-follow-up', 'follow-up-history', 'Follow-up History', '/dashboard/follow-up-history', 40),
  ('telecalling-follow-up', 'call-reports', 'Call Reports', '/dashboard/call-reports', 50),
  ('sales-management', 'sales-management-dashboard', 'Sales Dashboard', '/dashboard/sales-management-dashboard', 10),
  ('sales-management', 'sales-opportunities', 'Sales Opportunities', '/dashboard/sales-opportunities', 20),
  ('sales-management', 'sales-pipeline', 'Sales Pipeline', '/dashboard/sales-pipeline', 30),
  ('sales-management', 'quotation', 'Quotation', '/dashboard/quotation', 40),
  ('sales-management', 'quotation-history', 'Quotation History', '/dashboard/quotation-history', 50),
  ('sales-management', 'confirmed-orders', 'Confirmed Orders', '/dashboard/confirmed-orders', 60),
  ('crm-reports', 'marketing-performance', 'Marketing Performance', '/dashboard/marketing-performance', 10),
  ('crm-reports', 'customer-reports', 'Customer Reports', '/dashboard/customer-reports', 20),
  ('crm-reports', 'lead-conversion-reports', 'Lead Conversion Reports', '/dashboard/lead-conversion-reports', 30),
  ('crm-reports', 'telecaller-performance', 'Telecaller Performance', '/dashboard/telecaller-performance', 40),
  ('crm-reports', 'sales-reports', 'Sales Reports', '/dashboard/sales-reports', 50),
  ('crm-reports', 'quotation-reports', 'Quotation Reports', '/dashboard/quotation-reports', 60),
  ('crm-reports', 'invoice-reports', 'Invoice Reports', '/dashboard/invoice-reports', 70),
  ('crm-reports', 'payment-reports', 'Payment Reports', '/dashboard/payment-reports', 80)
) as seed(module_key, page_key, name, route, sort_order)
join public.modules as m on m.module_key = seed.module_key
on conflict (page_key) do update
set module_id = excluded.module_id,
    name = excluded.name,
    route = excluded.route,
    sort_order = excluded.sort_order,
    is_active = true;

update public.pages
set module_id = (select id from public.modules where module_key = 'system-settings')
where page_key = 'roles';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'organization-logos',
  'organization-logos',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do nothing;
