alter table public.invoices
  alter column sales_order_id drop not null,
  alter column quotation_id drop not null,
  alter column quotation_version_id drop not null,
  alter column sales_order_number drop not null,
  alter column quotation_number drop not null;

create function public.create_direct_invoice(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_company uuid := public.current_company_id();
  selected_customer_id uuid := nullif(payload ->> 'customer_id', '')::uuid;
  selected_project_id uuid := nullif(payload ->> 'project_id', '')::uuid;
  selected_sales_person uuid := nullif(payload ->> 'sales_person', '')::uuid;
  selected_payment_terms_id uuid := nullif(payload ->> 'payment_terms_id', '')::uuid;
  selected_invoice_date date := nullif(payload ->> 'invoice_date', '')::date;
  selected_due_date date := nullif(payload ->> 'due_date', '')::date;
  selected_customer_gstin text := upper(nullif(trim(payload ->> 'customer_gstin'), ''));
  selected_customer_name text;
  selected_customer_state text;
  selected_billing_address text;
  selected_project_name text;
  selected_sales_person_name text;
  selected_payment_terms text;
  company_state text;
  same_state boolean;
  invoice_id uuid := gen_random_uuid();
  invoice_number text;
  invoice_items jsonb := payload -> 'items';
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
  cgst_total numeric(14, 2) := 0;
  sgst_total numeric(14, 2) := 0;
  igst_total numeric(14, 2) := 0;
  grand_total_value numeric(14, 2) := 0;
begin
  if current_user_id is null or current_company is null then
    raise exception 'A signed-in user from this company is required to create an invoice.';
  end if;
  if selected_customer_id is null
     or selected_project_id is null
     or selected_sales_person is null
     or selected_payment_terms_id is null
     or selected_invoice_date is null
     or selected_due_date is null then
    raise exception 'Customer, project, salesperson, payment terms, and invoice dates are required.';
  end if;
  if selected_invoice_date > current_date or selected_due_date < selected_invoice_date then
    raise exception 'Enter a valid invoice date and a due date on or after the invoice date.';
  end if;
  if selected_customer_gstin is not null
     and selected_customer_gstin !~ '^[A-Z0-9]{15}$' then
    raise exception 'Customer GSTIN must be 15 letters or numbers.';
  end if;
  if jsonb_typeof(invoice_items) is distinct from 'array' then
    raise exception 'Invoice items must be provided as a list.';
  end if;
  if jsonb_array_length(invoice_items) < 1
     or jsonb_array_length(invoice_items) > 100 then
    raise exception 'An invoice must contain between 1 and 100 items.';
  end if;

  select coalesce(nullif(customer.company_institution_name, ''), customer.customer_name),
         customer.state,
         customer.address
    into selected_customer_name, selected_customer_state, selected_billing_address
    from public.customers as customer
    where customer.id = selected_customer_id
      and customer.company_id = current_company
      and customer.status = 'Active';
  if not found then
    raise exception 'Choose an active customer from your company.';
  end if;

  select project.name
    into selected_project_name
    from public.projects as project
    where project.id = selected_project_id
      and project.company_id = current_company
      and project.status = 'Active';
  if not found then
    raise exception 'Choose an active project from your company.';
  end if;

  select coalesce(employee.name, profile.username, 'Sales team')
    into selected_sales_person_name
    from public.employees as employee
    join public.profiles as profile
      on profile.user_id = employee.user_id
     and profile.company_id = employee.company_id
    where employee.user_id = selected_sales_person
      and employee.company_id = current_company
      and employee.employment_status = 'Joined';
  if not found then
    raise exception 'Choose an active salesperson from your company.';
  end if;

  select terms.name
    into selected_payment_terms
    from public.payment_terms as terms
    where terms.id = selected_payment_terms_id
      and terms.company_id = current_company
      and terms.is_active;
  if not found then
    raise exception 'Choose active payment terms from your company.';
  end if;

  select company.state
    into company_state
    from public.companies as company
    where company.id = current_company;
  if nullif(trim(company_state), '') is null
     or nullif(trim(selected_customer_state), '') is null then
    raise exception 'Set the company and customer states before creating an invoice.';
  end if;
  same_state := lower(trim(company_state)) = lower(trim(selected_customer_state));

  for item in select value from jsonb_array_elements(invoice_items) as rows(value)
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
      raise exception 'Check each invoice item description, unit, quantity, rate, and GST.';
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
    if same_state then
      cgst_total := cgst_total + round(line_tax / 2, 2);
      sgst_total := sgst_total + line_tax - round(line_tax / 2, 2);
    else
      igst_total := igst_total + line_tax;
    end if;
  end loop;
  grand_total_value := taxable_total + gst_total;
  if grand_total_value <= 0 then
    raise exception 'The invoice total must be greater than zero.';
  end if;

  invoice_number := 'INV-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('public.invoice_number_seq')::text, 6, '0');

  insert into public.invoices (
    id, company_id, sales_order_id, quotation_id, quotation_version_id,
    sales_order_number, quotation_number, invoice_number, invoice_date, due_date,
    customer_id, customer_name, customer_gstin, customer_state, project_name,
    sales_person, payment_terms, billing_address, subtotal, discount_amount,
    taxable_amount, cgst, sgst, igst, grand_total, paid_amount, balance_amount,
    status, created_by
  ) values (
    invoice_id, current_company, null, null, null,
    null, null, invoice_number, selected_invoice_date, selected_due_date,
    selected_customer_id, selected_customer_name, selected_customer_gstin,
    selected_customer_state, selected_project_name, selected_sales_person,
    selected_payment_terms, selected_billing_address, subtotal_value,
    discount_total, taxable_total, cgst_total, sgst_total, igst_total,
    grand_total_value, 0, grand_total_value, 'Issued', current_user_id
  );

  for item in select value from jsonb_array_elements(invoice_items) as rows(value)
  loop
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

    insert into public.invoice_items (
      invoice_id, company_id, description, quantity, unit, rate,
      discount_amount, gst_percentage, taxable_amount, cgst, sgst, igst, total_amount
    ) values (
      invoice_id, current_company, trim(item ->> 'description'), quantity_value,
      trim(item ->> 'unit'), rate_value, line_discount, gst_value, line_taxable,
      case when same_state then round(line_tax / 2, 2) else 0 end,
      case when same_state then line_tax - round(line_tax / 2, 2) else 0 end,
      case when same_state then 0 else line_tax end,
      line_total
    );
  end loop;

  return invoice_id;
end;
$$;

revoke all on function public.create_direct_invoice(jsonb) from public, anon;
grant execute on function public.create_direct_invoice(jsonb) to authenticated;
