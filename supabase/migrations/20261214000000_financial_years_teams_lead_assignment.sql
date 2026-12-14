alter table public.leads
  alter column assigned_to drop not null;

create table public.financial_years (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  company_id uuid not null,
  financial_year text not null,
  from_date date not null,
  to_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, financial_year),
  unique (id, organization_id, company_id),
  foreign key (company_id, organization_id)
    references public.companies(id, organization_id)
    on delete cascade,
  check (to_date >= from_date)
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  company_id uuid not null,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, name),
  unique (id, organization_id, company_id),
  foreign key (company_id, organization_id)
    references public.companies(id, organization_id)
    on delete cascade
);

create table public.team_members (
  organization_id uuid not null,
  company_id uuid not null,
  team_id uuid not null,
  employee_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (team_id, employee_id),
  foreign key (team_id, organization_id, company_id)
    references public.teams(id, organization_id, company_id)
    on delete cascade,
  foreign key (employee_id, company_id)
    references public.employees(id, company_id)
    on delete cascade
);

create table public.team_projects (
  organization_id uuid not null,
  company_id uuid not null,
  team_id uuid not null,
  project_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (team_id, project_id),
  foreign key (team_id, organization_id, company_id)
    references public.teams(id, organization_id, company_id)
    on delete cascade,
  foreign key (project_id, company_id)
    references public.projects(id, company_id)
    on delete cascade
);

create index team_members_company_team_idx
  on public.team_members(company_id, team_id);
create index team_projects_company_team_idx
  on public.team_projects(company_id, team_id);

alter table public.financial_years enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_projects enable row level security;

create policy "company users read financial years"
  on public.financial_years for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/financial-year')
  );

create policy "company admins manage financial years"
  on public.financial_years for all to authenticated
  using (
    public.current_app_role() = 'company_admin'
    and organization_id = (select public.current_organization_id())
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/financial-year')
  )
  with check (
    public.current_app_role() = 'company_admin'
    and organization_id = (select public.current_organization_id())
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/financial-year')
  );

create policy "company users read teams"
  on public.teams for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/team-management')
  );

create policy "company admins manage teams"
  on public.teams for all to authenticated
  using (
    public.current_app_role() = 'company_admin'
    and organization_id = (select public.current_organization_id())
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/team-management')
  )
  with check (
    public.current_app_role() = 'company_admin'
    and organization_id = (select public.current_organization_id())
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/team-management')
  );

create policy "company users read team members"
  on public.team_members for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/team-management')
  );

create policy "company users read team projects"
  on public.team_projects for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/team-management')
  );

grant select, insert, update on public.financial_years, public.teams to authenticated;
grant select on public.team_members, public.team_projects to authenticated;
grant all on public.financial_years, public.teams, public.team_members, public.team_projects to service_role;

create or replace function public.set_team_members(
  selected_team_id uuid,
  selected_employee_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_company uuid := public.current_company_id();
  current_organization uuid := public.current_organization_id();
begin
  if public.current_app_role() <> 'company_admin'
     or not public.current_user_has_page_access('/dashboard/team-management') then
    raise exception 'You are not authorized to manage team members.';
  end if;

  if not exists (
    select 1 from public.teams team
    where team.id = selected_team_id
      and team.company_id = current_company
      and team.organization_id = current_organization
  ) then
    raise exception 'The requested team was not found for this company.';
  end if;

  if exists (
    select 1
    from unnest(coalesce(selected_employee_ids, array[]::uuid[])) as selected(id)
    left join public.employees employee
      on employee.id = selected.id
     and employee.company_id = current_company
    where employee.id is null
  ) then
    raise exception 'Select employees who belong to this company.';
  end if;

  delete from public.team_members team_assignment
  where team_assignment.team_id = selected_team_id
    and team_assignment.company_id = current_company
    and team_assignment.organization_id = current_organization;

  insert into public.team_members (organization_id, company_id, team_id, employee_id)
  select current_organization, current_company, selected_team_id, selected.id
  from (
    select distinct unnest(coalesce(selected_employee_ids, array[]::uuid[])) as id
  ) as selected;
end;
$$;

create or replace function public.set_team_projects(
  selected_team_id uuid,
  selected_project_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_company uuid := public.current_company_id();
  current_organization uuid := public.current_organization_id();
begin
  if public.current_app_role() <> 'company_admin'
     or not public.current_user_has_page_access('/dashboard/team-management') then
    raise exception 'You are not authorized to manage team projects.';
  end if;

  if not exists (
    select 1 from public.teams team
    where team.id = selected_team_id
      and team.company_id = current_company
      and team.organization_id = current_organization
  ) then
    raise exception 'The requested team was not found for this company.';
  end if;

  if exists (
    select 1
    from unnest(coalesce(selected_project_ids, array[]::uuid[])) as selected(id)
    left join public.projects project
      on project.id = selected.id
     and project.company_id = current_company
    where project.id is null
  ) then
    raise exception 'Select projects that belong to this company.';
  end if;

  delete from public.team_projects assignment
  where assignment.team_id = selected_team_id
    and assignment.company_id = current_company
    and assignment.organization_id = current_organization;

  insert into public.team_projects (organization_id, company_id, team_id, project_id)
  select current_organization, current_company, selected_team_id, selected.id
  from (
    select distinct unnest(coalesce(selected_project_ids, array[]::uuid[])) as id
  ) as selected;
end;
$$;

revoke all on function public.set_team_members(uuid, uuid[]) from public;
revoke all on function public.set_team_projects(uuid, uuid[]) from public;
grant execute on function public.set_team_members(uuid, uuid[]) to authenticated;
grant execute on function public.set_team_projects(uuid, uuid[]) to authenticated;

create policy "company users read leads in assignment workflows"
  on public.leads for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/my-leads')
      or public.current_user_has_page_access('/dashboard/unassigned-leads')
      or public.current_user_has_page_access('/dashboard/lead-transfer')
    )
  );

create policy "company users assign leads in assignment workflows"
  on public.leads for update to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      (
        assigned_to is null
        and public.current_user_has_page_access('/dashboard/unassigned-leads')
      )
      or (
        assigned_to = (select auth.uid())
        and public.current_user_has_page_access('/dashboard/lead-transfer')
      )
    )
  )
  with check (
    company_id = (select public.current_company_id())
    and (
      assigned_to is null
      or exists (
        select 1
        from public.profiles assignee
        join public.employees employee
          on employee.user_id = assignee.user_id
         and employee.company_id = assignee.company_id
        where assignee.user_id = leads.assigned_to
          and assignee.company_id = (select public.current_company_id())
          and employee.employment_status = 'Joined'
      )
    )
    and (
      public.current_user_has_page_access('/dashboard/unassigned-leads')
      or public.current_user_has_page_access('/dashboard/lead-transfer')
    )
  );

create policy "company users read customers for lead assignment"
  on public.customers for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/my-leads')
      or public.current_user_has_page_access('/dashboard/unassigned-leads')
      or public.current_user_has_page_access('/dashboard/lead-transfer')
    )
  );

create policy "company users read projects for team assignment"
  on public.projects for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/team-management')
      or public.current_user_has_page_access('/dashboard/my-leads')
      or public.current_user_has_page_access('/dashboard/unassigned-leads')
      or public.current_user_has_page_access('/dashboard/lead-transfer')
    )
  );

create policy "company users read employees for team and lead assignment"
  on public.employees for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and (
      public.current_user_has_page_access('/dashboard/team-management')
      or public.current_user_has_page_access('/dashboard/lead-transfer')
    )
  );

insert into public.pages (module_id, page_key, name, route, sort_order)
select module.id, page.page_key, page.name, page.route, page.sort_order
from (values
  ('system-settings', 'financial-year', 'Financial Year', '/dashboard/financial-year', 30),
  ('employee-assignment', 'team-management', 'Team Management', '/dashboard/team-management', 20),
  ('lead-management', 'my-leads', 'My Leads', '/dashboard/my-leads', 40),
  ('lead-management', 'unassigned-leads', 'Unassigned Leads', '/dashboard/unassigned-leads', 50),
  ('lead-management', 'lead-transfer', 'Lead Transfer', '/dashboard/lead-transfer', 60)
) as page(module_key, page_key, name, route, sort_order)
join public.modules module on module.module_key = page.module_key
on conflict (page_key) do update
set module_id = excluded.module_id,
    name = excluded.name,
    route = excluded.route,
    sort_order = excluded.sort_order,
    is_active = true;
