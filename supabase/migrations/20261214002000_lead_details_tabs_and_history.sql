alter table public.lead_assignment_history
  alter column from_user_id drop not null,
  alter column to_user_id drop not null;

create or replace function public.update_lead_details(
  selected_lead_id uuid,
  selected_customer_id uuid,
  selected_project_id uuid,
  selected_title text,
  selected_description text,
  selected_requirement_details text,
  selected_estimated_budget numeric,
  selected_expected_closing_date date,
  selected_priority text,
  selected_source text,
  selected_status text,
  selected_assigned_to uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_company uuid := public.current_company_id();
  current_user_id uuid := auth.uid();
  current_role text := public.current_app_role();
  previous_assignee uuid;
begin
  if current_user_id is null
     or current_company is null
     or current_role not in ('company_admin', 'member')
     or not (
       public.current_user_has_page_access('/dashboard/lead-list')
       or public.current_user_has_page_access('/dashboard/my-leads')
     ) then
    raise exception 'You are not allowed to edit leads.';
  end if;

  if nullif(trim(selected_title), '') is null
     or length(selected_title) > 200
     or length(coalesce(selected_description, '')) > 4000
     or length(coalesce(selected_requirement_details, '')) > 8000
     or selected_priority not in ('High', 'Medium', 'Low')
     or selected_source not in ('Field Visit', 'Reference', 'Other')
     or selected_status not in ('New', 'Assigned', 'Contacted', 'Qualified', 'Not Interested', 'Converted', 'Lost')
     or selected_estimated_budget < 0
     or selected_estimated_budget > 999999999999.99 then
    raise exception 'Enter valid lead details.';
  end if;

  select lead.assigned_to
    into previous_assignee
    from public.leads lead
    where lead.id = selected_lead_id
      and lead.company_id = current_company
    for update;
  if not found then
    raise exception 'The lead was not found in your company.';
  end if;
  if current_role <> 'company_admin'
     and not public.current_user_has_page_access('/dashboard/lead-list')
     and previous_assignee is distinct from current_user_id then
    raise exception 'You can edit only leads assigned to you.';
  end if;

  if not exists (
    select 1 from public.customers customer
    where customer.id = selected_customer_id
      and customer.company_id = current_company
  ) or not exists (
    select 1 from public.projects project
    where project.id = selected_project_id
      and project.company_id = current_company
  ) then
    raise exception 'Choose a customer and project from your company.';
  end if;

  if selected_assigned_to is not null
     and selected_assigned_to is distinct from previous_assignee
     and not exists (
       select 1 from public.employees employee
       where employee.user_id = selected_assigned_to
         and employee.company_id = current_company
         and employee.employment_status = 'Joined'
     ) then
    raise exception 'Choose an active employee from your company.';
  end if;

  update public.leads
    set customer_id = selected_customer_id,
        project_id = selected_project_id,
        title = trim(selected_title),
        description = nullif(trim(selected_description), ''),
        requirement_details = nullif(trim(selected_requirement_details), ''),
        estimated_budget = selected_estimated_budget,
        expected_closing_date = selected_expected_closing_date,
        priority = selected_priority,
        source = selected_source,
        status = selected_status,
        assigned_to = selected_assigned_to,
        updated_at = now()
    where id = selected_lead_id
      and company_id = current_company;

  if previous_assignee is distinct from selected_assigned_to then
    insert into public.lead_assignment_history (
      company_id, lead_id, from_user_id, to_user_id, changed_by, remarks
    ) values (
      current_company, selected_lead_id, previous_assignee, selected_assigned_to,
      current_user_id, 'Assignment changed from lead details.'
    );
  end if;
end;
$$;

create or replace function public.assign_lead(
  selected_lead_id uuid,
  selected_assignee_id uuid,
  assignment_action text,
  assignment_remarks text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_company uuid := public.current_company_id();
  current_user_id uuid := auth.uid();
  previous_assignee uuid;
begin
  if current_user_id is null or current_company is null then
    raise exception 'You must be signed in to assign a lead.';
  end if;

  if assignment_action = 'pick' then
    if not public.current_user_has_page_access('/dashboard/unassigned-leads')
       or selected_assignee_id is distinct from current_user_id then
      raise exception 'You are not allowed to pick this lead.';
    end if;
  elsif assignment_action = 'transfer' then
    if not public.current_user_has_page_access('/dashboard/lead-transfer') then
      raise exception 'You are not allowed to transfer this lead.';
    end if;
  else
    raise exception 'Choose a valid lead assignment action.';
  end if;

  select lead.assigned_to
    into previous_assignee
    from public.leads lead
    where lead.id = selected_lead_id
      and lead.company_id = current_company
    for update;
  if not found then
    raise exception 'The lead was not found in your company.';
  end if;

  if assignment_action = 'pick' and previous_assignee is not null then
    raise exception 'This lead has already been assigned.';
  end if;
  if assignment_action = 'transfer' and previous_assignee is distinct from current_user_id then
    raise exception 'You can transfer only leads assigned to you.';
  end if;
  if previous_assignee is not distinct from selected_assignee_id then
    raise exception 'Choose a different assignee.';
  end if;
  if selected_assignee_id is not null and not exists (
    select 1 from public.employees employee
    where employee.user_id = selected_assignee_id
      and employee.company_id = current_company
      and employee.employment_status = 'Joined'
  ) then
    raise exception 'Choose an active employee from your company.';
  end if;

  update public.leads
    set assigned_to = selected_assignee_id,
        updated_at = now()
    where id = selected_lead_id
      and company_id = current_company;

  insert into public.lead_assignment_history (
    company_id, lead_id, from_user_id, to_user_id, changed_by, remarks
  ) values (
    current_company, selected_lead_id, previous_assignee, selected_assignee_id,
    current_user_id, nullif(trim(assignment_remarks), '')
  );
end;
$$;

revoke all on function public.update_lead_details(uuid, uuid, uuid, text, text, text, numeric, date, text, text, text, uuid) from public;
revoke all on function public.assign_lead(uuid, uuid, text, text) from public;
grant execute on function public.update_lead_details(uuid, uuid, uuid, text, text, text, numeric, date, text, text, text, uuid) to authenticated;
grant execute on function public.assign_lead(uuid, uuid, text, text) to authenticated;

create or replace function public.can_access_lead_detail(selected_lead_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.leads lead
    where lead.id = selected_lead_id
      and lead.company_id = (select public.current_company_id())
      and (
        public.current_app_role() = 'company_admin'
        or public.current_user_has_page_access('/dashboard/lead-list')
        or (
          public.current_user_has_page_access('/dashboard/my-leads')
          and lead.assigned_to = (select auth.uid())
        )
      )
  )
$$;

revoke all on function public.can_access_lead_detail(uuid) from public;
grant execute on function public.can_access_lead_detail(uuid) to authenticated;

create policy "company users read lead detail followups"
  on public.telecalling_followups for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/lead-list')
      or public.current_user_has_page_access('/dashboard/my-leads')
    )
    and public.can_access_lead_detail(lead_id)
  );

create policy "company users read lead detail assignment history"
  on public.lead_assignment_history for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/lead-list')
      or public.current_user_has_page_access('/dashboard/my-leads')
    )
    and public.can_access_lead_detail(lead_id)
  );

create policy "company users read quotations on lead details"
  on public.quotations for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and lead_id is not null
    and (
      public.current_user_has_page_access('/dashboard/lead-list')
      or public.current_user_has_page_access('/dashboard/my-leads')
    )
    and public.can_access_lead_detail(lead_id)
  );

create policy "company users read customers on my leads"
  on public.customers for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/my-leads')
    and exists (
      select 1 from public.leads lead
      where lead.customer_id = customers.id
        and lead.company_id = customers.company_id
        and (public.current_app_role() = 'company_admin' or lead.assigned_to = (select auth.uid()))
    )
  );

create policy "company users read projects on my leads"
  on public.projects for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/my-leads')
    and exists (
      select 1 from public.leads lead
      where lead.project_id = projects.id
        and lead.company_id = projects.company_id
        and (public.current_app_role() = 'company_admin' or lead.assigned_to = (select auth.uid()))
    )
  );

create policy "company users read employees on my leads"
  on public.employees for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/my-leads')
  );
