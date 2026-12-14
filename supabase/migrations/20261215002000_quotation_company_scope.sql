do $$
declare
  function_definition text := pg_get_functiondef('public.save_quotation(jsonb)'::regprocedure);
  old_fragment text;
begin
  old_fragment := $fragment$     or current_role not in ('company_admin', 'member')
     or not public.current_user_has_page_access('/dashboard/quotation')$fragment$;
  if position(old_fragment in function_definition) = 0 then
    raise exception 'Could not locate quotation role and page access checks.';
  end if;
  function_definition := replace(function_definition, old_fragment, '');

  old_fragment := $fragment$if current_role <> 'company_admin' and selected_sales_person <> current_user_id then
    raise exception 'You can create quotations only for yourself.';
  end if;$fragment$;
  if position(old_fragment in function_definition) = 0 then
    raise exception 'Could not locate quotation salesperson restriction.';
  end if;
  function_definition := replace(function_definition, old_fragment, '');

  old_fragment := $fragment$if current_role <> 'company_admin' and quotation_id is not null then
    select quotation.sales_person into existing_sales_person
      from public.quotations as quotation
      where quotation.id = quotation_id
        and quotation.company_id = current_company
      for update;
    if not found or existing_sales_person <> current_user_id then
      raise exception 'You can edit only quotations assigned to you.';
    end if;
  end if;$fragment$;
  if position(old_fragment in function_definition) = 0 then
    raise exception 'Could not locate quotation edit ownership restriction.';
  end if;
  function_definition := replace(function_definition, old_fragment, '');

  old_fragment := $fragment$if current_role <> 'company_admin' and existing_sales_person <> current_user_id then
      raise exception 'You can edit only quotations assigned to you.';
    end if;$fragment$;
  if position(old_fragment in function_definition) = 0 then
    raise exception 'Could not locate quotation revision ownership restriction.';
  end if;
  function_definition := replace(function_definition, old_fragment, '');

  execute function_definition;
end;
$$;
