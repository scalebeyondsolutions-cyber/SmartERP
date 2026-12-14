insert into public.pages (module_id, page_key, name, route, sort_order)
select module.id, 'customer-list', 'Customer List', '/dashboard/customers', 85
from public.modules module
where module.module_key = 'crm-management'
on conflict (page_key) do update
set module_id = excluded.module_id,
    name = excluded.name,
    route = excluded.route,
    sort_order = excluded.sort_order,
    is_active = true;

insert into public.role_pages (role_id, page_id)
select assignment.role_id, customer_page.id
from public.role_pages assignment
join public.pages add_customer_page
  on add_customer_page.id = assignment.page_id
 and add_customer_page.route = '/dashboard/add-customer'
join public.pages customer_page
  on customer_page.page_key = 'customer-list'
 and customer_page.route = '/dashboard/customers'
on conflict (role_id, page_id) do nothing;

create policy "company users read customers list"
  on public.customers for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/customers')
  );

create policy "company users read customer categories list"
  on public.customer_categories for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/customers')
  );
