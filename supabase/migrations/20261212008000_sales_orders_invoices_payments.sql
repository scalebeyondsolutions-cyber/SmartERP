create sequence public.sales_order_number_seq;
create sequence public.invoice_number_seq;

create table public.sales_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  quotation_id uuid not null,
  quotation_version_id uuid not null,
  order_number text not null,
  quotation_number text not null,
  customer_id uuid not null,
  customer_name text not null,
  customer_state text not null,
  project_id uuid not null,
  project_name text not null,
  sales_person uuid not null,
  sales_person_name text not null,
  order_date date not null default current_date,
  order_value numeric(14, 2) not null check (order_value >= 0),
  advance_amount numeric(14, 2) not null default 0 check (advance_amount >= 0),
  balance_amount numeric(14, 2) not null default 0 check (balance_amount >= 0),
  payment_terms text not null,
  expected_delivery_date date,
  order_status text not null default 'Confirmed'
    check (order_status in ('Confirmed', 'Processing', 'Completed', 'Cancelled')),
  confirmation_notes text,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  unique (quotation_id),
  unique (company_id, order_number),
  foreign key (quotation_id, company_id)
    references public.quotations(id, company_id),
  foreign key (quotation_version_id, company_id)
    references public.quotation_versions(id, company_id),
  foreign key (customer_id, company_id)
    references public.customers(id, company_id),
  foreign key (project_id, company_id)
    references public.projects(id, company_id),
  foreign key (sales_person, company_id)
    references public.profiles(user_id, company_id),
  foreign key (created_by, company_id)
    references public.profiles(user_id, company_id),
  check (advance_amount <= order_value),
  check (balance_amount = order_value - advance_amount)
);

create index sales_orders_company_date_idx
  on public.sales_orders(company_id, order_date desc);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  sales_order_id uuid not null,
  quotation_id uuid not null,
  quotation_version_id uuid not null,
  sales_order_number text not null,
  quotation_number text not null,
  invoice_number text not null,
  invoice_date date not null default current_date,
  due_date date not null,
  customer_id uuid not null,
  customer_name text not null,
  customer_gstin text,
  customer_state text not null,
  project_name text not null,
  sales_person uuid not null,
  payment_terms text not null,
  billing_address text,
  subtotal numeric(14, 2) not null,
  discount_amount numeric(14, 2) not null,
  taxable_amount numeric(14, 2) not null,
  cgst numeric(14, 2) not null default 0,
  sgst numeric(14, 2) not null default 0,
  igst numeric(14, 2) not null default 0,
  grand_total numeric(14, 2) not null,
  paid_amount numeric(14, 2) not null default 0,
  balance_amount numeric(14, 2) not null,
  status text not null default 'Issued'
    check (status in ('Draft', 'Issued', 'Partially Paid', 'Paid', 'Overdue')),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  unique (sales_order_id),
  unique (company_id, invoice_number),
  foreign key (sales_order_id, company_id)
    references public.sales_orders(id, company_id),
  foreign key (quotation_id, company_id)
    references public.quotations(id, company_id),
  foreign key (quotation_version_id, company_id)
    references public.quotation_versions(id, company_id),
  foreign key (customer_id, company_id)
    references public.customers(id, company_id),
  foreign key (sales_person, company_id)
    references public.profiles(user_id, company_id),
  foreign key (created_by, company_id)
    references public.profiles(user_id, company_id),
  check (due_date >= invoice_date),
  check (paid_amount >= 0 and balance_amount >= 0),
  check (paid_amount + balance_amount = grand_total),
  check (cgst + sgst + igst = grand_total - taxable_amount)
);

create index invoices_company_due_date_idx
  on public.invoices(company_id, due_date, status);

create view public.sales_orders_available_for_invoice
with (security_invoker = true)
as
select sales_order.*
from public.sales_orders as sales_order
where not exists (
  select 1
  from public.invoices as invoice
  where invoice.sales_order_id = sales_order.id
    and invoice.company_id = sales_order.company_id
);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null,
  company_id uuid not null,
  description text not null,
  quantity numeric(12, 3) not null check (quantity > 0),
  unit text not null,
  rate numeric(14, 2) not null check (rate >= 0),
  discount_amount numeric(14, 2) not null,
  gst_percentage numeric(5, 2) not null check (gst_percentage between 0 and 100),
  taxable_amount numeric(14, 2) not null,
  cgst numeric(14, 2) not null default 0,
  sgst numeric(14, 2) not null default 0,
  igst numeric(14, 2) not null default 0,
  total_amount numeric(14, 2) not null,
  created_at timestamptz not null default now(),
  foreign key (invoice_id, company_id)
    references public.invoices(id, company_id)
    on delete cascade,
  check (cgst + sgst + igst = total_amount - taxable_amount)
);

create index invoice_items_company_invoice_idx
  on public.invoice_items(company_id, invoice_id);

create table public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null,
  company_id uuid not null,
  payment_date date not null,
  payment_amount numeric(14, 2) not null check (payment_amount > 0),
  payment_mode text not null
    check (payment_mode in ('Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Advance')),
  transaction_reference text,
  received_by uuid not null,
  remarks text,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  foreign key (invoice_id, company_id)
    references public.invoices(id, company_id)
    on delete cascade,
  foreign key (received_by, company_id)
    references public.profiles(user_id, company_id),
  foreign key (created_by, company_id)
    references public.profiles(user_id, company_id)
);

create index invoice_payments_company_date_idx
  on public.invoice_payments(company_id, payment_date desc);

alter table public.sales_orders enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.invoice_payments enable row level security;

create policy "company users read assigned sales orders"
  on public.sales_orders for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/confirmed-orders')
      or public.current_user_has_page_access('/dashboard/generate-invoice')
      or public.current_user_has_page_access('/dashboard/invoice-list')
      or public.current_user_has_page_access('/dashboard/payment-collection')
      or public.current_user_has_page_access('/dashboard/outstanding-payments')
    )
    and (
      public.current_app_role() = 'company_admin'
      or sales_person = (select auth.uid())
    )
  );

create policy "company users read assigned invoices"
  on public.invoices for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/confirmed-orders')
      or public.current_user_has_page_access('/dashboard/generate-invoice')
      or public.current_user_has_page_access('/dashboard/invoice-list')
      or public.current_user_has_page_access('/dashboard/payment-collection')
      or public.current_user_has_page_access('/dashboard/outstanding-payments')
    )
    and (
      public.current_app_role() = 'company_admin'
      or sales_person = (select auth.uid())
    )
  );

create policy "company users read invoice items"
  on public.invoice_items for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and exists (
      select 1
      from public.invoices as invoice
      where invoice.id = invoice_items.invoice_id
        and invoice.company_id = invoice_items.company_id
    )
  );

create policy "company users read invoice payments"
  on public.invoice_payments for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and exists (
      select 1
      from public.invoices as invoice
      where invoice.id = invoice_payments.invoice_id
        and invoice.company_id = invoice_payments.company_id
    )
  );

grant select on public.sales_orders, public.invoices, public.invoice_items, public.invoice_payments to authenticated;
grant select on public.sales_orders_available_for_invoice to authenticated;
grant all on public.sales_orders, public.invoices, public.invoice_items, public.invoice_payments to service_role;

create policy "company users read employees for sales finance"
  on public.employees for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/confirmed-orders')
      or public.current_user_has_page_access('/dashboard/generate-invoice')
      or public.current_user_has_page_access('/dashboard/invoice-list')
      or public.current_user_has_page_access('/dashboard/payment-collection')
      or public.current_user_has_page_access('/dashboard/outstanding-payments')
    )
  );

insert into public.role_pages (role_id, page_id)
select role.id, page.id
from public.roles as role
join public.pages as page
  on page.route in (
    '/dashboard/confirmed-orders',
    '/dashboard/generate-invoice',
    '/dashboard/invoice-list',
    '/dashboard/payment-collection',
    '/dashboard/outstanding-payments'
  )
join public.company_modules as enabled_module
  on enabled_module.company_id = role.company_id
 and enabled_module.module_id = page.module_id
where role.name = 'Administrator'
  and role.is_system
on conflict (role_id, page_id) do nothing;

create function public.create_order_for_accepted_quotation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  accepted_version public.quotation_versions%rowtype;
  next_order_number text;
  selected_customer_name text;
  selected_customer_state text;
  selected_project_name text;
  selected_sales_person_name text;
begin
  if new.status <> 'Accepted' then
    return new;
  end if;

  if exists (
    select 1
    from public.sales_orders as existing_order
    where existing_order.quotation_id = new.id
  ) then
    return new;
  end if;

  select version.*
    into accepted_version
    from public.quotation_versions as version
    where version.quotation_id = new.id
      and version.company_id = new.company_id
    order by version.version_number desc
    limit 1;
  if not found then
    raise exception 'An accepted quotation must have a saved version.';
  end if;

  select coalesce(nullif(customer.company_institution_name, ''), customer.customer_name),
         customer.state
    into selected_customer_name, selected_customer_state
    from public.customers as customer
    where customer.id = accepted_version.customer_id
      and customer.company_id = new.company_id;
  if not found then
    raise exception 'The accepted quotation customer was not found.';
  end if;

  select project.name
    into selected_project_name
    from public.projects as project
    where project.id = accepted_version.project_id
      and project.company_id = new.company_id;
  if not found then
    raise exception 'The accepted quotation project was not found.';
  end if;

  select coalesce(employee.name, profile.username, 'Sales team')
    into selected_sales_person_name
    from public.profiles as profile
    left join public.employees as employee
      on employee.user_id = profile.user_id
     and employee.company_id = profile.company_id
    where profile.user_id = accepted_version.sales_person
      and profile.company_id = new.company_id;
  if not found then
    raise exception 'The accepted quotation salesperson was not found.';
  end if;

  next_order_number := 'SO-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('public.sales_order_number_seq')::text, 6, '0');

  insert into public.sales_orders (
    company_id, quotation_id, quotation_version_id, order_number,
    quotation_number, customer_id, customer_name, customer_state,
    project_id, project_name, sales_person, sales_person_name,
    order_date, order_value, advance_amount, balance_amount, payment_terms,
    created_by
  ) values (
    new.company_id, new.id, accepted_version.id, next_order_number,
    new.quotation_number, accepted_version.customer_id,
    selected_customer_name, selected_customer_state,
    accepted_version.project_id, selected_project_name,
    accepted_version.sales_person, selected_sales_person_name,
    current_date, accepted_version.grand_total, 0,
    accepted_version.grand_total, accepted_version.payment_terms_name,
    new.updated_by
  )
  on conflict (quotation_id) do nothing;

  return new;
end;
$$;

create constraint trigger quotation_accepted_create_order
  after insert or update on public.quotations
  deferrable initially deferred
  for each row
  execute function public.create_order_for_accepted_quotation();

revoke all on function public.create_order_for_accepted_quotation() from public;

create function public.update_sales_order(
  selected_order_id uuid,
  selected_advance_amount numeric,
  selected_expected_delivery_date date,
  selected_order_status text,
  selected_confirmation_notes text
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
  order_person uuid;
  selected_order_value numeric(14, 2);
  current_advance_amount numeric(14, 2);
  invoice_exists boolean;
begin
  if current_user_id is null
     or current_company is null
     or current_role not in ('company_admin', 'member')
     or not public.current_user_has_page_access('/dashboard/confirmed-orders') then
    raise exception 'You are not allowed to update sales orders.';
  end if;

  select sales_order.sales_person, sales_order.order_value, sales_order.advance_amount
    into order_person, selected_order_value, current_advance_amount
    from public.sales_orders as sales_order
    where sales_order.id = selected_order_id
      and sales_order.company_id = current_company
    for update;
  if not found then
    raise exception 'The sales order was not found in your company.';
  end if;
  if current_role <> 'company_admin' and order_person <> current_user_id then
    raise exception 'You can update only orders assigned to you.';
  end if;
  if selected_advance_amount is null
     or selected_advance_amount < 0
     or selected_advance_amount > selected_order_value then
    raise exception 'Advance amount must be between zero and the order value.';
  end if;
  if selected_order_status is null
     or selected_order_status not in ('Confirmed', 'Processing', 'Completed', 'Cancelled') then
    raise exception 'Choose a valid order status.';
  end if;
  select exists (
    select 1
    from public.invoices as invoice
    where invoice.sales_order_id = selected_order_id
      and invoice.company_id = current_company
  ) into invoice_exists;
  if invoice_exists and round(selected_advance_amount, 2) <> current_advance_amount then
    raise exception 'The advance cannot be changed after an invoice has been generated.';
  end if;
  if invoice_exists and selected_order_status = 'Cancelled' then
    raise exception 'An order with an invoice cannot be cancelled.';
  end if;

  update public.sales_orders
    set advance_amount = round(selected_advance_amount, 2),
        balance_amount = selected_order_value - round(selected_advance_amount, 2),
        expected_delivery_date = selected_expected_delivery_date,
        order_status = selected_order_status,
        confirmation_notes = nullif(trim(selected_confirmation_notes), ''),
        updated_at = now()
    where id = selected_order_id
      and company_id = current_company;
end;
$$;

revoke all on function public.update_sales_order(uuid, numeric, date, text, text) from public;
grant execute on function public.update_sales_order(uuid, numeric, date, text, text) to authenticated;

create function public.generate_invoice(
  selected_sales_order_id uuid,
  selected_invoice_date date,
  selected_due_date date,
  selected_initial_status text,
  selected_customer_gstin text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_company uuid := public.current_company_id();
  current_role text := public.current_app_role();
  order_record public.sales_orders%rowtype;
  quote_version public.quotation_versions%rowtype;
  company_state text;
  same_state boolean;
  invoice_id uuid := gen_random_uuid();
  invoice_number text;
  cgst_total numeric(14, 2);
  sgst_total numeric(14, 2);
  igst_total numeric(14, 2);
  advance_applied numeric(14, 2);
  initial_status text;
begin
  if current_user_id is null
     or current_company is null
     or current_role not in ('company_admin', 'member')
     or not public.current_user_has_page_access('/dashboard/generate-invoice') then
    raise exception 'You are not allowed to generate invoices.';
  end if;
  if selected_invoice_date is null or selected_invoice_date > current_date then
    raise exception 'The invoice date must be today or earlier.';
  end if;
  if selected_due_date is null or selected_due_date < selected_invoice_date then
    raise exception 'The invoice due date cannot be before its invoice date.';
  end if;
  if selected_initial_status is null or selected_initial_status not in ('Draft', 'Issued') then
    raise exception 'Choose Draft or Issued as the initial invoice status.';
  end if;
  if nullif(trim(selected_customer_gstin), '') is not null
     and upper(trim(selected_customer_gstin)) !~ '^[A-Z0-9]{15}$' then
    raise exception 'Customer GSTIN must be 15 letters or numbers.';
  end if;

  select sales_order.*
    into order_record
    from public.sales_orders as sales_order
    where sales_order.id = selected_sales_order_id
      and sales_order.company_id = current_company
    for update;
  if not found then
    raise exception 'The sales order was not found in your company.';
  end if;
  if current_role <> 'company_admin' and order_record.sales_person <> current_user_id then
    raise exception 'You can invoice only orders assigned to you.';
  end if;
  if order_record.order_status = 'Cancelled' then
    raise exception 'A cancelled sales order cannot be invoiced.';
  end if;
  if exists (
    select 1 from public.invoices as existing_invoice
    where existing_invoice.sales_order_id = order_record.id
      and existing_invoice.company_id = current_company
  ) then
    raise exception 'An invoice already exists for this sales order.';
  end if;

  select version.*
    into quote_version
    from public.quotation_versions as version
    where version.id = order_record.quotation_version_id
      and version.company_id = current_company;
  if not found then
    raise exception 'The accepted quotation version was not found.';
  end if;

  select company.state
    into company_state
    from public.companies as company
    where company.id = current_company;
  if nullif(trim(company_state), '') is null
     or nullif(trim(order_record.customer_state), '') is null then
    raise exception 'Set the company and customer states before generating an invoice.';
  end if;
  same_state := lower(trim(company_state)) = lower(trim(order_record.customer_state));

  select
    coalesce(sum(case when same_state then round(item.tax_amount / 2, 2) else 0 end), 0),
    coalesce(sum(case when same_state then item.tax_amount - round(item.tax_amount / 2, 2) else 0 end), 0),
    coalesce(sum(case when not same_state then item.tax_amount else 0 end), 0)
    into cgst_total, sgst_total, igst_total
    from public.quotation_items as item
    where item.version_id = quote_version.id
      and item.company_id = current_company;

  invoice_number := 'INV-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('public.invoice_number_seq')::text, 6, '0');
  advance_applied := least(order_record.advance_amount, quote_version.grand_total);
  initial_status := case
    when selected_initial_status = 'Draft' then 'Draft'
    when advance_applied >= quote_version.grand_total then 'Paid'
    when selected_due_date < current_date then 'Overdue'
    when advance_applied > 0 then 'Partially Paid'
    else 'Issued'
  end;

  insert into public.invoices (
    id, company_id, sales_order_id, quotation_id, quotation_version_id,
    sales_order_number, quotation_number, invoice_number, invoice_date, due_date, customer_id, customer_name,
    customer_gstin, customer_state, project_name, sales_person,
    payment_terms, billing_address, subtotal, discount_amount, taxable_amount,
    cgst, sgst, igst, grand_total, paid_amount, balance_amount, status, created_by
  ) values (
    invoice_id, current_company, order_record.id, order_record.quotation_id,
    quote_version.id, order_record.order_number, order_record.quotation_number,
    invoice_number, selected_invoice_date, selected_due_date,
    order_record.customer_id, order_record.customer_name,
    upper(nullif(trim(selected_customer_gstin), '')), order_record.customer_state,
    order_record.project_name, order_record.sales_person,
    quote_version.payment_terms_name, quote_version.billing_address,
    quote_version.subtotal, quote_version.discount_amount,
    quote_version.taxable_amount, cgst_total, sgst_total, igst_total,
    quote_version.grand_total, advance_applied,
    quote_version.grand_total - advance_applied, initial_status, current_user_id
  );

  insert into public.invoice_items (
    invoice_id, company_id, description, quantity, unit, rate,
    discount_amount, gst_percentage, taxable_amount, cgst, sgst, igst, total_amount
  )
  select
    invoice_id, current_company, item.description, item.quantity, item.unit, item.rate,
    item.discount_amount, item.gst_percentage, item.taxable_amount,
    case when same_state then round(item.tax_amount / 2, 2) else 0 end,
    case when same_state then item.tax_amount - round(item.tax_amount / 2, 2) else 0 end,
    case when same_state then 0 else item.tax_amount end,
    item.total_amount
  from public.quotation_items as item
  where item.version_id = quote_version.id
    and item.company_id = current_company;

  if advance_applied > 0 then
    insert into public.invoice_payments (
      invoice_id, company_id, payment_date, payment_amount, payment_mode,
      transaction_reference, received_by, remarks, created_by
    ) values (
      invoice_id, current_company, order_record.order_date, advance_applied,
      'Advance', 'Advance from order ' || order_record.order_number,
      order_record.sales_person, 'Advance carried forward from the confirmed order.',
      current_user_id
    );
  end if;

  return invoice_id;
end;
$$;

revoke all on function public.generate_invoice(uuid, date, date, text, text) from public;
grant execute on function public.generate_invoice(uuid, date, date, text, text) to authenticated;

create function public.issue_invoice(selected_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_company uuid := public.current_company_id();
  current_role text := public.current_app_role();
  invoice_record public.invoices%rowtype;
  next_status text;
begin
  if current_user_id is null
     or current_company is null
     or current_role not in ('company_admin', 'member')
     or not public.current_user_has_page_access('/dashboard/invoice-list') then
    raise exception 'You are not allowed to issue invoices.';
  end if;

  select invoice.*
    into invoice_record
    from public.invoices as invoice
    where invoice.id = selected_invoice_id
      and invoice.company_id = current_company
    for update;
  if not found then
    raise exception 'The invoice was not found in your company.';
  end if;
  if current_role <> 'company_admin' and invoice_record.sales_person <> current_user_id then
    raise exception 'You can issue only invoices assigned to you.';
  end if;
  if invoice_record.status <> 'Draft' then
    raise exception 'Only draft invoices can be issued.';
  end if;

  next_status := case
    when invoice_record.balance_amount = 0 then 'Paid'
    when invoice_record.due_date < current_date then 'Overdue'
    when invoice_record.paid_amount > 0 then 'Partially Paid'
    else 'Issued'
  end;
  update public.invoices
    set status = next_status,
        updated_at = now()
    where id = selected_invoice_id
      and company_id = current_company;
end;
$$;

revoke all on function public.issue_invoice(uuid) from public;
grant execute on function public.issue_invoice(uuid) to authenticated;

create function public.record_invoice_payment(
  selected_invoice_id uuid,
  selected_payment_date date,
  selected_payment_amount numeric,
  selected_payment_mode text,
  selected_transaction_reference text,
  selected_received_by uuid,
  selected_remarks text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_company uuid := public.current_company_id();
  current_role text := public.current_app_role();
  invoice_record public.invoices%rowtype;
  updated_paid numeric(14, 2);
  updated_balance numeric(14, 2);
  updated_status text;
  payment_id uuid := gen_random_uuid();
begin
  if current_user_id is null
     or current_company is null
     or current_role not in ('company_admin', 'member')
     or not public.current_user_has_page_access('/dashboard/payment-collection') then
    raise exception 'You are not allowed to record invoice payments.';
  end if;
  if selected_payment_date is null or selected_payment_date > current_date then
    raise exception 'Enter a valid payment date.';
  end if;
  if selected_payment_amount is null or selected_payment_amount <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;
  if selected_payment_mode is null
     or selected_payment_mode not in ('Cash', 'UPI', 'Bank Transfer', 'Cheque') then
    raise exception 'Choose a valid payment mode.';
  end if;

  select invoice.*
    into invoice_record
    from public.invoices as invoice
    where invoice.id = selected_invoice_id
      and invoice.company_id = current_company
    for update;
  if not found then
    raise exception 'The invoice was not found in your company.';
  end if;
  if current_role <> 'company_admin' and invoice_record.sales_person <> current_user_id then
    raise exception 'You can collect payments only for invoices assigned to you.';
  end if;
  if invoice_record.status = 'Draft' then
    raise exception 'Issue the draft invoice before recording payments.';
  end if;
  if invoice_record.balance_amount <= 0 then
    raise exception 'This invoice has no remaining balance.';
  end if;
  if selected_payment_amount > invoice_record.balance_amount then
    raise exception 'Payment amount cannot exceed the invoice balance.';
  end if;
  if not exists (
    select 1
    from public.employees as employee
    where employee.user_id = selected_received_by
      and employee.company_id = current_company
      and employee.employment_status = 'Joined'
  ) then
    raise exception 'Choose an active employee to record the payment.';
  end if;

  updated_paid := invoice_record.paid_amount + round(selected_payment_amount, 2);
  updated_balance := invoice_record.grand_total - updated_paid;
  updated_status := case
    when updated_balance = 0 then 'Paid'
    when invoice_record.due_date < current_date then 'Overdue'
    when updated_paid > 0 then 'Partially Paid'
    else 'Issued'
  end;

  insert into public.invoice_payments (
    id, invoice_id, company_id, payment_date, payment_amount, payment_mode,
    transaction_reference, received_by, remarks, created_by
  ) values (
    payment_id, selected_invoice_id, current_company, selected_payment_date,
    round(selected_payment_amount, 2), selected_payment_mode,
    nullif(trim(selected_transaction_reference), ''), selected_received_by,
    nullif(trim(selected_remarks), ''), current_user_id
  );

  update public.invoices
    set paid_amount = updated_paid,
        balance_amount = updated_balance,
        status = updated_status,
        updated_at = now()
    where id = selected_invoice_id
      and company_id = current_company;

  return payment_id;
end;
$$;

revoke all on function public.record_invoice_payment(uuid, date, numeric, text, text, uuid, text) from public;
grant execute on function public.record_invoice_payment(uuid, date, numeric, text, text, uuid, text) to authenticated;
