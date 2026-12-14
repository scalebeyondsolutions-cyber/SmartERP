create function public.create_direct_invoice_from_quotation(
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
  current_user_id uuid := auth.uid();
  current_company uuid := public.current_company_id();
  selected_quotation_number text;
  invoice_id uuid;
begin
  if current_user_id is null or current_company is null then
    raise exception 'A signed-in user from this company is required to create an invoice.';
  end if;

  select quotation.quotation_number
    into selected_quotation_number
    from public.quotations as quotation
    where quotation.id = selected_quotation_id
      and quotation.company_id = current_company
    for update;
  if not found then
    raise exception 'The quotation was not found in your company.';
  end if;
  if not exists (
    select 1
    from public.quotation_versions as version
    where version.id = selected_version_id
      and version.quotation_id = selected_quotation_id
      and version.company_id = current_company
  ) then
    raise exception 'The selected quotation version does not belong to this quotation.';
  end if;
  if exists (
    select 1
    from public.invoices as invoice
    where invoice.quotation_id = selected_quotation_id
      and invoice.company_id = current_company
  ) then
    raise exception 'An invoice already exists for this quotation.';
  end if;

  invoice_id := public.create_direct_invoice(payload);

  update public.invoices
    set quotation_id = selected_quotation_id,
        quotation_version_id = selected_version_id,
        quotation_number = selected_quotation_number
    where id = invoice_id
      and company_id = current_company;

  return invoice_id;
end;
$$;

revoke all on function public.create_direct_invoice_from_quotation(jsonb, uuid, uuid) from public, anon;
grant execute on function public.create_direct_invoice_from_quotation(jsonb, uuid, uuid) to authenticated;
