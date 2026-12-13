insert into public.modules (module_key, name, sort_order, is_active)
values ('mobile-app', 'Mobile App', 70, true)
on conflict (module_key) do update
set name = excluded.name,
    sort_order = excluded.sort_order,
    is_active = true;

insert into public.pages (module_id, page_key, name, route, sort_order, is_active)
select mobile_module.id, seed.page_key, seed.name, seed.route, seed.sort_order, true
from public.modules as mobile_module
cross join (values
  ('mobile-add-lead', 'Add Lead', '/mobile/add-lead', 10),
  ('mobile-add-customer', 'Add Customer', '/mobile/add-customer', 20),
  ('mobile-add-invoice', 'Add Invoice', '/mobile/add-invoice', 30),
  ('mobile-invoice', 'Invoice', '/mobile/invoice', 40),
  ('mobile-add-payment', 'Add Payment', '/mobile/add-payment', 50),
  ('mobile-receipt', 'Receipt', '/mobile/receipt', 60),
  ('mobile-account-statement', 'Account Statement', '/mobile/account-statement', 70),
  ('mobile-balance-payment', 'Balance Payment', '/mobile/balance-payment', 80),
  ('mobile-add-crm-call', 'Add CRM Call', '/mobile/add-crm-call', 90),
  ('mobile-my-attendance', 'My Attendance', '/mobile/my-attendance', 100),
  ('mobile-leave-request', 'Leave Request', '/mobile/leave-request', 110),
  ('mobile-leave-approval', 'Leave Approval', '/mobile/leave-approval', 120),
  ('mobile-salary-slip', 'Salary Slip', '/mobile/salary-slip', 130)
) as seed(page_key, name, route, sort_order)
where mobile_module.module_key = 'mobile-app'
on conflict (page_key) do update
set module_id = excluded.module_id,
    name = excluded.name,
    route = excluded.route,
    sort_order = excluded.sort_order,
    is_active = true;
