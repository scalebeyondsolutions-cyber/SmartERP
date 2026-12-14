update public.pages
set module_id = (
  select module.id
  from public.modules as module
  where module.module_key = 'lead-management'
)
where page_key = 'lead-assignment'
  and exists (
    select 1
    from public.modules as module
    where module.module_key = 'lead-management'
  );

drop policy if exists "company users read all leads for telecalling entry" on public.leads;
create policy "company users read all leads for telecalling entry"
  on public.leads for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/todays-follow-ups')
  );

drop policy if exists "telecallers read linked customers for company call entry" on public.customers;
create policy "telecallers read linked customers for company call entry"
  on public.customers for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/todays-follow-ups')
    and exists (
      select 1
      from public.leads as lead
      where lead.company_id = public.customers.company_id
        and lead.customer_id = public.customers.id
    )
  );

drop policy if exists "telecallers read linked projects for company call entry" on public.projects;
create policy "telecallers read linked projects for company call entry"
  on public.projects for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/todays-follow-ups')
    and exists (
      select 1
      from public.leads as lead
      where lead.company_id = public.projects.company_id
        and lead.project_id = public.projects.id
    )
  );

drop policy if exists "company users read leads for employee lead assignment" on public.leads;
create policy "company users read leads for employee lead assignment"
  on public.leads for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/lead-assignment')
  );

drop policy if exists "company users read customers for employee lead assignment" on public.customers;
create policy "company users read customers for employee lead assignment"
  on public.customers for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/lead-assignment')
  );

drop policy if exists "company users read employees for employee lead assignment" on public.employees;
create policy "company users read employees for employee lead assignment"
  on public.employees for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/lead-assignment')
  );

drop policy if exists "company users read sales leads for quotation" on public.leads;
create policy "company users read sales leads for quotation"
  on public.leads for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/quotation')
  );

drop policy if exists "company users read sales opportunities for quotation" on public.sales_opportunities;
create policy "company users read sales opportunities for quotation"
  on public.sales_opportunities for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/quotation')
  );

create or replace function public.record_telecalling_follow_up(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_company uuid := public.current_company_id();
  current_role text := public.current_app_role();
  selected_lead_id uuid := nullif(payload ->> 'lead_id', '')::uuid;
  selected_telecaller_id uuid := coalesce(
    nullif(payload ->> 'telecaller_id', '')::uuid,
    auth.uid()
  );
  follow_up_id uuid;
begin
  if current_user_id is null
     or current_company is null
     or current_role not in ('company_admin', 'member')
     or not public.current_user_has_page_access('/dashboard/todays-follow-ups') then
    raise exception 'You are not allowed to record this follow-up.';
  end if;

  if current_role <> 'company_admin' and selected_telecaller_id <> current_user_id then
    raise exception 'Telecallers can record follow-ups only for themselves.';
  end if;

  if not exists (
    select 1
    from public.leads as lead
    where lead.id = selected_lead_id
      and lead.company_id = current_company
  ) then
    raise exception 'Choose a lead from your company.';
  end if;

  if not exists (
    select 1
    from public.profiles as employee
    where employee.user_id = selected_telecaller_id
      and employee.company_id = current_company
  ) then
    raise exception 'Choose a telecaller from your company.';
  end if;

  insert into public.telecalling_followups (
    company_id,
    lead_id,
    telecaller_id,
    follow_up_date,
    follow_up_time,
    follow_up_mode,
    contact_status,
    customer_response,
    discussion_notes,
    next_follow_up_date,
    next_follow_up_time,
    follow_up_status,
    lead_status,
    remarks,
    created_by
  ) values (
    current_company,
    selected_lead_id,
    selected_telecaller_id,
    (payload ->> 'follow_up_date')::date,
    (payload ->> 'follow_up_time')::time,
    payload ->> 'follow_up_mode',
    payload ->> 'contact_status',
    payload ->> 'customer_response',
    nullif(payload ->> 'discussion_notes', ''),
    nullif(payload ->> 'next_follow_up_date', '')::date,
    nullif(payload ->> 'next_follow_up_time', '')::time,
    payload ->> 'follow_up_status',
    payload ->> 'lead_status',
    nullif(payload ->> 'remarks', ''),
    current_user_id
  )
  returning id into follow_up_id;

  update public.leads
    set status = payload ->> 'lead_status',
        updated_at = now()
    where id = selected_lead_id
      and company_id = current_company;

  return follow_up_id;
end;
$$;

create or replace function public.record_telecalling_follow_up_for_user(
  payload jsonb,
  requested_user_id uuid,
  requested_company_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_lead_id uuid := nullif(payload ->> 'lead_id', '')::uuid;
  selected_telecaller_id uuid := coalesce(
    nullif(payload ->> 'telecaller_id', '')::uuid,
    requested_user_id
  );
  follow_up_id uuid;
begin
  if requested_user_id is null or requested_company_id is null then
    raise exception 'A signed-in company user is required to record follow-ups.';
  end if;

  -- This service_role-only procedure is called after the server action checks page access and role.
  if not exists (
    select 1
    from public.leads as lead
    where lead.id = selected_lead_id
      and lead.company_id = requested_company_id
  ) then
    raise exception 'Choose a lead from your company.';
  end if;

  if not exists (
    select 1
    from public.profiles as employee
    where employee.user_id = selected_telecaller_id
      and employee.company_id = requested_company_id
  ) then
    raise exception 'Choose a telecaller from your company.';
  end if;

  insert into public.telecalling_followups (
    company_id,
    lead_id,
    telecaller_id,
    follow_up_date,
    follow_up_time,
    follow_up_mode,
    contact_status,
    customer_response,
    discussion_notes,
    next_follow_up_date,
    next_follow_up_time,
    follow_up_status,
    lead_status,
    remarks,
    created_by
  ) values (
    requested_company_id,
    selected_lead_id,
    selected_telecaller_id,
    (payload ->> 'follow_up_date')::date,
    (payload ->> 'follow_up_time')::time,
    payload ->> 'follow_up_mode',
    payload ->> 'contact_status',
    payload ->> 'customer_response',
    nullif(payload ->> 'discussion_notes', ''),
    nullif(payload ->> 'next_follow_up_date', '')::date,
    nullif(payload ->> 'next_follow_up_time', '')::time,
    payload ->> 'follow_up_status',
    payload ->> 'lead_status',
    nullif(payload ->> 'remarks', ''),
    requested_user_id
  )
  returning id into follow_up_id;

  update public.leads
    set status = payload ->> 'lead_status',
        updated_at = now()
    where id = selected_lead_id
      and company_id = requested_company_id;

  return follow_up_id;
end;
$$;

revoke all on function public.record_telecalling_follow_up_for_user(jsonb, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.record_telecalling_follow_up_for_user(jsonb, uuid, uuid)
  to service_role;

create or replace function public.save_quotation_for_user(
  payload jsonb,
  requested_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  effective_user_id uuid;
  effective_company_id uuid;
  effective_role text;
begin
  if requested_user_id is null then
    raise exception 'A signed-in company user is required to save quotations.';
  end if;

  perform set_config('request.jwt.claim.sub', requested_user_id::text, true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', requested_user_id, 'role', 'authenticated')::text,
    true
  );
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  effective_user_id := auth.uid();
  if effective_user_id is distinct from requested_user_id then
    raise exception 'Quotation save could not establish the signed-in user context.';
  end if;

  effective_company_id := public.current_company_id();
  if effective_company_id is null then
    raise exception 'Quotation save requires a company profile for the signed-in user.';
  end if;

  effective_role := public.current_app_role();
  if effective_role is null or effective_role not in ('company_admin', 'member') then
    raise exception 'Quotation save requires a company-admin or member profile.';
  end if;

  if not public.current_user_has_page_access('/dashboard/quotation') then
    raise exception 'The signed-in user role does not have access to the Quotation page.';
  end if;

  return public.save_quotation(payload);
end;
$$;

revoke all on function public.save_quotation_for_user(jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.save_quotation_for_user(jsonb, uuid)
  to service_role;

create or replace function public.assign_employee_leads(
  selected_employee_user_id uuid,
  selected_lead_ids uuid[]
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
  selected_lead record;
begin
  if current_user_id is null
     or current_company is null
     or current_role not in ('company_admin', 'member')
     or not public.current_user_has_page_access('/dashboard/lead-assignment') then
    raise exception 'You are not allowed to manage employee lead assignments.';
  end if;

  if selected_employee_user_id is null or not exists (
    select 1
    from public.employees as employee
    where employee.user_id = selected_employee_user_id
      and employee.company_id = current_company
      and employee.employment_status = 'Joined'
  ) then
    raise exception 'Choose an active employee from your company.';
  end if;

  if coalesce(array_length(selected_lead_ids, 1), 0) = 0 then
    raise exception 'Select at least one open lead.';
  end if;

  if exists (
    select 1
    from unnest(selected_lead_ids) as selected(lead_id)
    where not exists (
      select 1
      from public.leads as lead
      where lead.id = selected.lead_id
        and lead.company_id = current_company
        and lead.status in ('New', 'Assigned', 'Contacted', 'Qualified')
    )
  ) then
    raise exception 'Every selected lead must be open and belong to your company.';
  end if;

  for selected_lead in
    select lead.id, lead.assigned_to
    from public.leads as lead
    where lead.company_id = current_company
      and lead.id = any(selected_lead_ids)
      and lead.status in ('New', 'Assigned', 'Contacted', 'Qualified')
    order by lead.id
    for update
  loop
    if selected_lead.assigned_to is distinct from selected_employee_user_id then
      update public.leads
        set assigned_to = selected_employee_user_id,
            updated_at = now()
        where id = selected_lead.id
          and company_id = current_company;

      insert into public.lead_assignment_history (
        company_id, lead_id, from_user_id, to_user_id, changed_by, remarks
      ) values (
        current_company,
        selected_lead.id,
        selected_lead.assigned_to,
        selected_employee_user_id,
        current_user_id,
        'Assigned through Employee Lead Assignment.'
      );
    end if;
  end loop;
end;
$$;

revoke all on function public.assign_employee_leads(uuid, uuid[]) from public;
grant execute on function public.assign_employee_leads(uuid, uuid[]) to authenticated;
