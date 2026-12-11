grant select, insert, update, delete
  on public.organizations,
     public.companies,
     public.modules,
     public.company_modules,
     public.pages,
     public.roles,
     public.role_pages
  to authenticated;

grant select on public.profiles to authenticated;
