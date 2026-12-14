create function public.prepare_quotation_for_invoice(selected_quotation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_company uuid := public.current_company_id();
  quotation_record public.quotations%rowtype;
  version_record public.quotation_versions%rowtype;
  existing_order_id uuid;
  existing_order_status text;
  selected_customer_name text;
  selected_customer_state text;
  selected_project_name text;
  selected_sales_person_name text;
  next_order_number text;
  sales_order_id uuid := gen_random_uuid();
begin
  if current_user_id is null or current_company is null then
    raise exception 'A signed-in user from this company is required to generate an invoice.';
  end if;

  select quotation.*
    into quotation_record
    from public.quotations as quotation
    where quotation.id = selected_quotation_id
      and quotation.company_id = current_company
    for update;
  if not found then
    raise exception 'The quotation was not found in your company.';
  end if;
  if quotation_record.status = 'Rejected' then
    raise exception 'A rejected quotation cannot be invoiced.';
  end if;

  select sales_order.id, sales_order.order_status
    into existing_order_id, existing_order_status
    from public.sales_orders as sales_order
    where sales_order.quotation_id = quotation_record.id
      and sales_order.company_id = current_company;
  if found then
    if existing_order_status = 'Cancelled' then
      raise exception 'A cancelled sales order cannot be invoiced.';
    end if;
    return existing_order_id;
  end if;

  select version.*
    into version_record
    from public.quotation_versions as version
    where version.quotation_id = quotation_record.id
      and version.company_id = current_company
    order by version.version_number desc
    limit 1;
  if not found then
    raise exception 'This quotation has no saved version to invoice.';
  end if;

  select coalesce(nullif(customer.company_institution_name, ''), customer.customer_name),
         customer.state
    into selected_customer_name, selected_customer_state
    from public.customers as customer
    where customer.id = version_record.customer_id
      and customer.company_id = current_company;
  if not found then
    raise exception 'The quotation customer was not found in your company.';
  end if;

  select project.name
    into selected_project_name
    from public.projects as project
    where project.id = version_record.project_id
      and project.company_id = current_company;
  if not found then
    raise exception 'The quotation project was not found in your company.';
  end if;

  select coalesce(employee.name, profile.username, 'Sales team')
    into selected_sales_person_name
    from public.profiles as profile
    left join public.employees as employee
      on employee.user_id = profile.user_id
     and employee.company_id = profile.company_id
    where profile.user_id = version_record.sales_person
      and profile.company_id = current_company;
  if not found then
    raise exception 'The quotation salesperson was not found in your company.';
  end if;

  next_order_number := 'SO-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('public.sales_order_number_seq')::text, 6, '0');

  insert into public.sales_orders (
    id, company_id, quotation_id, quotation_version_id, order_number,
    quotation_number, customer_id, customer_name, customer_state,
    project_id, project_name, sales_person, sales_person_name,
    order_date, order_value, advance_amount, balance_amount, payment_terms,
    created_by
  ) values (
    sales_order_id, current_company, quotation_record.id, version_record.id,
    next_order_number, quotation_record.quotation_number,
    version_record.customer_id, selected_customer_name, selected_customer_state,
    version_record.project_id, selected_project_name,
    version_record.sales_person, selected_sales_person_name,
    current_date, version_record.grand_total, 0, version_record.grand_total,
    version_record.payment_terms_name, current_user_id
  );

  update public.quotations
    set status = 'Accepted',
        updated_by = current_user_id,
        updated_at = now()
    where id = quotation_record.id
      and company_id = current_company;

  return sales_order_id;
end;
$$;

revoke all on function public.prepare_quotation_for_invoice(uuid) from public, anon;
grant execute on function public.prepare_quotation_for_invoice(uuid) to authenticated;
