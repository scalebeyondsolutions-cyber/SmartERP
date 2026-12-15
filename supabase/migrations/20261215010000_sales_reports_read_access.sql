create policy "company users read invoices for sales reports"
  on public.invoices for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/sales-reports')
    and (
      public.current_app_role() = 'company_admin'
      or sales_person = (select auth.uid())
    )
  );

create policy "company users read customers for sales reports"
  on public.customers for select to authenticated
  using (
    company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/sales-reports')
  );

create policy "company users read financial years for sales reports"
  on public.financial_years for select to authenticated
  using (
    organization_id = (select public.current_organization_id())
    and company_id = (select public.current_company_id())
    and public.current_user_has_page_access('/dashboard/sales-reports')
  );
