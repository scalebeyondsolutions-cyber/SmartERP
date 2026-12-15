alter table public.invoices
  add column if not exists delivery_terms text,
  add column if not exists terms_conditions text;

create table if not exists public.print_templates (
  company_id uuid not null references public.companies(id) on delete cascade,
  template_key text not null check (template_key in ('invoice', 'quotation', 'payment_receipt')),
  template_html text not null,
  updated_at timestamptz not null default now(),
  primary key (company_id, template_key)
);

alter table public.print_templates enable row level security;

create policy "company users read print templates"
  on public.print_templates for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/invoice-list')
      or public.current_user_has_page_access('/dashboard/print-templates')
    )
  );

create policy "company admins manage print templates"
  on public.print_templates for all to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_app_role() = 'company_admin'
    and public.current_user_has_page_access('/dashboard/print-templates')
  )
  with check (
    company_id = (select public.current_company_id())
    and public.current_app_role() = 'company_admin'
    and public.current_user_has_page_access('/dashboard/print-templates')
  );

grant select, insert, update, delete on public.print_templates to authenticated;

insert into public.pages (module_id, page_key, name, route, sort_order)
select module.id, 'print-templates', 'Print Templates', '/dashboard/print-templates', 40
from public.modules as module
where module.module_key = 'system-settings'
on conflict (page_key) do update
set module_id = excluded.module_id,
    name = excluded.name,
    route = excluded.route,
    sort_order = excluded.sort_order,
    is_active = true;

insert into public.role_pages (role_id, page_id)
select role.id, page.id
from public.roles as role
join public.pages as page
  on page.route = '/dashboard/print-templates'
join public.company_modules as enabled_module
  on enabled_module.company_id = role.company_id
 and enabled_module.module_id = page.module_id
where role.name = 'Administrator'
  and role.is_system
on conflict (role_id, page_id) do nothing;

create function public.create_direct_invoice_with_terms(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_company uuid := public.current_company_id();
  invoice_id uuid;
  selected_delivery_terms text := nullif(trim(payload ->> 'delivery_terms'), '');
  selected_terms_conditions text := nullif(trim(payload ->> 'terms_conditions'), '');
begin
  if auth.uid() is null or current_company is null
     or not public.current_user_has_page_access('/dashboard/generate-invoice') then
    raise exception 'You are not allowed to create invoices.';
  end if;
  if length(selected_delivery_terms) > 5000 or length(selected_terms_conditions) > 5000 then
    raise exception 'Delivery terms and terms & conditions must each be 5000 characters or fewer.';
  end if;

  invoice_id := public.create_direct_invoice(payload);
  update public.invoices
    set delivery_terms = selected_delivery_terms,
        terms_conditions = selected_terms_conditions
    where id = invoice_id and company_id = current_company;
  if not found then
    raise exception 'The created invoice could not be updated with its terms.';
  end if;
  return invoice_id;
end;
$$;

revoke all on function public.create_direct_invoice_with_terms(jsonb) from public, anon;
grant execute on function public.create_direct_invoice_with_terms(jsonb) to authenticated;

create function public.create_direct_invoice_from_quotation_with_terms(
  payload jsonb,
  selected_quotation_id uuid,
  selected_version_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_company uuid := public.current_company_id();
  invoice_id uuid;
  selected_delivery_terms text := nullif(trim(payload ->> 'delivery_terms'), '');
  selected_terms_conditions text := nullif(trim(payload ->> 'terms_conditions'), '');
begin
  if auth.uid() is null or current_company is null
     or not public.current_user_has_page_access('/dashboard/generate-invoice') then
    raise exception 'You are not allowed to create invoices.';
  end if;
  if length(selected_delivery_terms) > 5000 or length(selected_terms_conditions) > 5000 then
    raise exception 'Delivery terms and terms & conditions must each be 5000 characters or fewer.';
  end if;

  invoice_id := public.create_direct_invoice_from_quotation(
    payload, selected_quotation_id, selected_version_id
  );
  update public.invoices
    set delivery_terms = selected_delivery_terms,
        terms_conditions = selected_terms_conditions
    where id = invoice_id and company_id = current_company;
  if not found then
    raise exception 'The created invoice could not be updated with its terms.';
  end if;
  return invoice_id;
end;
$$;

revoke all on function public.create_direct_invoice_from_quotation_with_terms(jsonb, uuid, uuid) from public, anon;
grant execute on function public.create_direct_invoice_from_quotation_with_terms(jsonb, uuid, uuid) to authenticated;

create function public.generate_invoice_with_terms(
  selected_sales_order_id uuid,
  selected_invoice_date date,
  selected_due_date date,
  selected_initial_status text,
  selected_customer_gstin text,
  selected_delivery_terms text,
  selected_terms_conditions text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_company uuid := public.current_company_id();
  invoice_id uuid;
begin
  if auth.uid() is null or current_company is null
     or not public.current_user_has_page_access('/dashboard/generate-invoice') then
    raise exception 'You are not allowed to generate invoices.';
  end if;
  if length(selected_delivery_terms) > 5000 or length(selected_terms_conditions) > 5000 then
    raise exception 'Delivery terms and terms & conditions must each be 5000 characters or fewer.';
  end if;

  invoice_id := public.generate_invoice(
    selected_sales_order_id,
    selected_invoice_date,
    selected_due_date,
    selected_initial_status,
    selected_customer_gstin
  );
  update public.invoices
    set delivery_terms = nullif(trim(selected_delivery_terms), ''),
        terms_conditions = nullif(trim(selected_terms_conditions), '')
    where id = invoice_id and company_id = current_company;
  if not found then
    raise exception 'The created invoice could not be updated with its terms.';
  end if;
  return invoice_id;
end;
$$;

revoke all on function public.generate_invoice_with_terms(uuid, date, date, text, text, text, text) from public, anon;
grant execute on function public.generate_invoice_with_terms(uuid, date, date, text, text, text, text) to authenticated;
