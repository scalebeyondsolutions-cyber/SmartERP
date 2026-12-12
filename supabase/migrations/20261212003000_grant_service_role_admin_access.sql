grant select, insert, update, delete
  on public.organizations,
     public.companies,
     public.modules,
     public.company_modules,
     public.pages,
     public.roles,
     public.role_pages,
     public.profiles,
     public.organization_modules
  to service_role;
