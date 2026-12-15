create or replace function public.record_invoice_payment(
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
  if current_user_id is null or current_company is null then
    raise exception 'A signed-in user from this company is required to record invoice payments.';
  end if;
  if current_role is null or current_role not in ('company_admin', 'member') then
    raise exception 'Your account role cannot record invoice payments.';
  end if;
  if not (
    public.current_user_has_page_access('/dashboard/payment-collection')
    or public.current_user_has_page_access('/dashboard/outstanding-payments')
  ) then
    raise exception 'Your role does not have access to payment collection or outstanding payments.';
  end if;
  if selected_payment_date is null or selected_payment_date > current_date then
    raise exception 'Enter a valid payment date.';
  end if;
  if selected_payment_amount is null or selected_payment_amount <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;
  if selected_payment_mode is null
     or selected_payment_mode not in ('Cash', 'Card', 'UPI', 'NEFT', 'Others') then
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
