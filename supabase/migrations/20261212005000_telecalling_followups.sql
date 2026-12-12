alter table public.leads
  add constraint leads_id_company_unique unique (id, company_id);

create table public.telecalling_followups (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  lead_id uuid not null,
  telecaller_id uuid not null,
  follow_up_date date not null,
  follow_up_time time not null,
  follow_up_mode text not null
    check (follow_up_mode in ('Phone', 'WhatsApp', 'Email', 'Direct Visit')),
  contact_status text not null
    check (contact_status in ('Connected', 'Not Connected', 'Busy', 'Switched Off')),
  customer_response text not null
    check (customer_response in ('Interested', 'Not Interested', 'Need Time')),
  discussion_notes text,
  next_follow_up_date date,
  next_follow_up_time time,
  follow_up_status text not null default 'Pending'
    check (follow_up_status in ('Completed', 'Pending')),
  lead_status text not null
    check (lead_status in ('New', 'Assigned', 'Contacted', 'Qualified', 'Not Interested', 'Converted', 'Lost')),
  remarks text,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  foreign key (lead_id, company_id)
    references public.leads(id, company_id),
  foreign key (telecaller_id, company_id)
    references public.profiles(user_id, company_id),
  foreign key (created_by, company_id)
    references public.profiles(user_id, company_id)
);

create table public.lead_assignment_history (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  lead_id uuid not null,
  from_user_id uuid not null,
  to_user_id uuid not null,
  changed_by uuid not null,
  remarks text,
  created_at timestamptz not null default now(),
  foreign key (lead_id, company_id)
    references public.leads(id, company_id),
  foreign key (from_user_id, company_id)
    references public.profiles(user_id, company_id),
  foreign key (to_user_id, company_id)
    references public.profiles(user_id, company_id),
  foreign key (changed_by, company_id)
    references public.profiles(user_id, company_id)
);

create index telecalling_followups_company_date_idx
  on public.telecalling_followups(company_id, follow_up_date, follow_up_time);
create index telecalling_followups_company_telecaller_idx
  on public.telecalling_followups(company_id, telecaller_id, follow_up_status, follow_up_date);
create index lead_assignment_history_company_lead_idx
  on public.lead_assignment_history(company_id, lead_id, created_at desc);

alter table public.telecalling_followups enable row level security;
alter table public.lead_assignment_history enable row level security;

create policy "company users read telecalling followups"
  on public.telecalling_followups for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_app_role() = 'company_admin'
      or telecaller_id = (select auth.uid())
    )
    and (
      public.current_user_has_page_access('/dashboard/todays-follow-ups')
      or public.current_user_has_page_access('/dashboard/pending-follow-ups')
      or public.current_user_has_page_access('/dashboard/follow-up-history')
      or public.current_user_has_page_access('/dashboard/call-reports')
    )
  );

create policy "company telecallers add followups"
  on public.telecalling_followups for insert to authenticated
  with check (
    company_id = (select public.current_company_id())
    and (
      public.current_app_role() = 'company_admin'
      or telecaller_id = (select auth.uid())
    )
    and public.current_user_has_page_access('/dashboard/todays-follow-ups')
  );

create policy "company users read lead assignment history"
  on public.lead_assignment_history for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_app_role() = 'company_admin'
      or from_user_id = (select auth.uid())
      or to_user_id = (select auth.uid())
    )
    and (
      public.current_user_has_page_access('/dashboard/todays-follow-ups')
      or public.current_user_has_page_access('/dashboard/follow-up-history')
      or public.current_user_has_page_access('/dashboard/call-reports')
    )
  );

create policy "company users read assigned telecalling leads"
  on public.leads for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/todays-follow-ups')
      or public.current_user_has_page_access('/dashboard/pending-follow-ups')
      or public.current_user_has_page_access('/dashboard/follow-up-history')
      or public.current_user_has_page_access('/dashboard/call-reports')
    )
    and (
      public.current_app_role() = 'company_admin'
      or assigned_to = (select auth.uid())
      or exists (
        select 1
        from public.telecalling_followups followup
        where followup.company_id = public.leads.company_id
          and followup.lead_id = public.leads.id
          and followup.telecaller_id = (select auth.uid())
      )
    )
  );

create policy "telecallers read leads from their follow-up history"
  on public.leads for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/follow-up-history')
    and (
      assigned_to = (select auth.uid())
      or exists (
        select 1
        from public.telecalling_followups followup
        where followup.company_id = public.leads.company_id
          and followup.lead_id = public.leads.id
          and followup.telecaller_id = (select auth.uid())
      )
    )
  );

create policy "telecallers read linked customers"
  on public.customers for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/todays-follow-ups')
      or public.current_user_has_page_access('/dashboard/pending-follow-ups')
      or public.current_user_has_page_access('/dashboard/follow-up-history')
      or public.current_user_has_page_access('/dashboard/call-reports')
    )
    and exists (
      select 1
      from public.leads lead
      where lead.company_id = public.customers.company_id
        and lead.customer_id = public.customers.id
        and (
          public.current_app_role() = 'company_admin'
          or lead.assigned_to = (select auth.uid())
          or exists (
            select 1
            from public.telecalling_followups followup
            where followup.company_id = lead.company_id
              and followup.lead_id = lead.id
              and followup.telecaller_id = (select auth.uid())
          )
        )
    )
  );

create policy "telecallers read linked projects"
  on public.projects for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/todays-follow-ups')
      or public.current_user_has_page_access('/dashboard/pending-follow-ups')
      or public.current_user_has_page_access('/dashboard/follow-up-history')
      or public.current_user_has_page_access('/dashboard/call-reports')
    )
    and exists (
      select 1
      from public.leads lead
      where lead.company_id = public.projects.company_id
        and lead.project_id = public.projects.id
        and (
          public.current_app_role() = 'company_admin'
          or lead.assigned_to = (select auth.uid())
          or exists (
            select 1
            from public.telecalling_followups followup
            where followup.company_id = lead.company_id
              and followup.lead_id = lead.id
              and followup.telecaller_id = (select auth.uid())
          )
        )
    )
  );

revoke insert, update, delete
  on public.telecalling_followups,
     public.lead_assignment_history
  from authenticated;

revoke update, delete on public.leads from authenticated;

grant select on public.telecalling_followups, public.lead_assignment_history to authenticated;

create function public.record_telecalling_follow_up(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_company uuid := public.current_company_id();
  current_role text := public.current_app_role();
  selected_lead_id uuid := (payload ->> 'lead_id')::uuid;
  selected_telecaller_id uuid := coalesce(
    nullif(payload ->> 'telecaller_id', '')::uuid,
    auth.uid()
  );
  assigned_lead_user uuid;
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

  select lead.assigned_to
    into assigned_lead_user
    from public.leads lead
    where lead.id = selected_lead_id
      and lead.company_id = current_company;

  if not found then
    raise exception 'Choose a lead from your company.';
  end if;
  if current_role <> 'company_admin' and assigned_lead_user <> current_user_id then
    raise exception 'You can record follow-ups only for leads assigned to you.';
  end if;

  if not exists (
    select 1
    from public.profiles employee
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

revoke all on function public.record_telecalling_follow_up(jsonb) from public;
grant execute on function public.record_telecalling_follow_up(jsonb) to authenticated;

create function public.complete_telecalling_follow_up(requested_follow_up_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_company uuid := public.current_company_id();
  current_role text := public.current_app_role();
begin
  if current_user_id is null
     or current_company is null
     or current_role not in ('company_admin', 'member')
     or not public.current_user_has_page_access('/dashboard/todays-follow-ups') then
    raise exception 'You are not allowed to update this follow-up.';
  end if;

  update public.telecalling_followups followup
    set follow_up_status = 'Completed',
        updated_at = now()
    where followup.id = requested_follow_up_id
      and followup.company_id = current_company
      and (
        current_role = 'company_admin'
        or followup.telecaller_id = current_user_id
      );

  if not found then
    raise exception 'The follow-up was not found or is not assigned to you.';
  end if;
end;
$$;

revoke all on function public.complete_telecalling_follow_up(uuid) from public;
grant execute on function public.complete_telecalling_follow_up(uuid) to authenticated;

create function public.transfer_qualified_lead(
  selected_lead_id uuid,
  sales_user_id uuid,
  transfer_remarks text default null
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
  previous_assignee uuid;
  lead_status text;
begin
  if current_user_id is null
     or current_company is null
     or current_role not in ('company_admin', 'member')
     or not public.current_user_has_page_access('/dashboard/todays-follow-ups') then
    raise exception 'You are not allowed to transfer this lead.';
  end if;

  select lead.assigned_to, lead.status
    into previous_assignee, lead_status
    from public.leads lead
    where lead.id = selected_lead_id
      and lead.company_id = current_company;

  if not found then
    raise exception 'The lead was not found in your company.';
  end if;
  if lead_status <> 'Qualified' then
    raise exception 'Only qualified leads can be transferred to sales.';
  end if;
  if current_role <> 'company_admin' and previous_assignee <> current_user_id then
    raise exception 'You can transfer only leads assigned to you.';
  end if;
  if sales_user_id = previous_assignee then
    raise exception 'Choose a different sales person.';
  end if;
  if not exists (
    select 1 from public.profiles employee
    where employee.user_id = sales_user_id
      and employee.company_id = current_company
  ) then
    raise exception 'Choose a sales person from your company.';
  end if;

  update public.leads
    set assigned_to = sales_user_id,
        updated_at = now()
    where id = selected_lead_id
      and company_id = current_company;

  insert into public.lead_assignment_history (
    company_id,
    lead_id,
    from_user_id,
    to_user_id,
    changed_by,
    remarks
  ) values (
    current_company,
    selected_lead_id,
    previous_assignee,
    sales_user_id,
    current_user_id,
    nullif(transfer_remarks, '')
  );
end;
$$;

revoke all on function public.transfer_qualified_lead(uuid, uuid, text) from public;
grant execute on function public.transfer_qualified_lead(uuid, uuid, text) to authenticated;
