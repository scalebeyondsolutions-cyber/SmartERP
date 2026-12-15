import Link from "next/link";
import { PageHeader } from "@/components/admin-ui";
import { requireCompanyPageAccess, throwIfSupabaseError } from "@/lib/admin-auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SalesReportResults, type SalesReportInvoice } from "./sales-report-results";

type SearchParams = Record<string, string | string[] | undefined>;
type DateRange = { from: string | null; to: string | null };

const QUERY_BATCH_SIZE = 500;

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function currentMonthRange(today: string): DateRange {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    from: `${today.slice(0, 7)}-01`,
    to: `${today.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`,
  };
}

export default async function SalesReportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { profile } = await requireCompanyPageAccess("/dashboard/sales-reports");
  if (!profile.company_id) throw new Error("Your company profile is incomplete.");

  const [params, supabase] = await Promise.all([searchParams, createSupabaseServerClient()]);
  const today = new Date().toISOString().slice(0, 10);
  const monthRange = currentMonthRange(today);
  const filtersApplied = firstValue(params.filtersApplied) === "1";
  const rawFrom = firstValue(params.from);
  const rawTo = firstValue(params.to);
  const from = filtersApplied ? (rawFrom || null) : monthRange.from;
  const to = filtersApplied ? (rawTo || null) : monthRange.to;
  const invalidDateFilter =
    (from !== null && !isDate(from))
    || (to !== null && !isDate(to))
    || (from !== null && to !== null && from > to);
  const customerId = firstValue(params.customer) || "";

  const [yearsResult, customersResult] = await Promise.all([
    supabase.from("financial_years")
      .select("id, financial_year, from_date, to_date")
      .eq("company_id", profile.company_id)
      .order("from_date", { ascending: false }),
    supabase.from("customers")
      .select("id, customer_name, company_institution_name")
      .eq("company_id", profile.company_id)
      .order("customer_name"),
  ]);
  throwIfSupabaseError(yearsResult.error, "Sales report financial years");
  throwIfSupabaseError(customersResult.error, "Sales report clients");

  const years = yearsResult.data ?? [];
  const currentYear = years.find((year) => year.from_date <= today && year.to_date >= today);
  const requestedYearIds = Array.isArray(params.financialYear)
    ? params.financialYear
    : params.financialYear ? [params.financialYear] : [];
  const selectedYearIds = new Set(
    firstValue(params.financialYearFilterApplied) === "1"
      ? requestedYearIds.filter((id) => years.some((year) => year.id === id))
      : currentYear ? [currentYear.id] : [],
  );
  const selectedYears = years.filter((year) => selectedYearIds.has(year.id));
  const ranges: DateRange[] = selectedYears.length
    ? selectedYears
      .map((year) => ({
        from: from && from > year.from_date ? from : year.from_date,
        to: to && to < year.to_date ? to : year.to_date,
      }))
      .filter((range) => range.from <= range.to)
    : [{ from, to }];

  const invoicesById = new Map<string, SalesReportInvoice>();
  if (!invalidDateFilter) {
    for (const range of ranges) {
      for (let offset = 0; ; offset += QUERY_BATCH_SIZE) {
        let request = supabase.from("invoices")
          .select("id, invoice_number, invoice_date, customer_id, customer_name, grand_total, paid_amount, balance_amount")
          .eq("company_id", profile.company_id)
          .order("invoice_date", { ascending: false })
          .range(offset, offset + QUERY_BATCH_SIZE - 1);
        if (range.from) request = request.gte("invoice_date", range.from);
        if (range.to) request = request.lte("invoice_date", range.to);
        if (customerId) request = request.eq("customer_id", customerId);

        const { data, error } = await request;
        throwIfSupabaseError(error, "Sales report invoices");
        const batch = data ?? [];
        for (const invoice of batch) {
          invoicesById.set(invoice.id, {
            id: invoice.id,
            invoiceNumber: invoice.invoice_number,
            invoiceDate: invoice.invoice_date,
            customerId: invoice.customer_id,
            customerName: invoice.customer_name,
            totalAmount: Number(invoice.grand_total),
            paidAmount: Number(invoice.paid_amount),
            balanceAmount: Number(invoice.balance_amount),
          });
        }
        if (batch.length < QUERY_BATCH_SIZE) break;
      }
    }
  }

  const selectedCustomerName = customersResult.data?.find((customer) => customer.id === customerId);
  const customerName = selectedCustomerName
    ? selectedCustomerName.company_institution_name || selectedCustomerName.customer_name
    : "";
  const criteria = [
    `Client: ${customerName || "All clients"}`,
    `From: ${from || "Any date"}`,
    `To: ${to || "Any date"}`,
    `Financial year: ${selectedYears.map((year) => year.financial_year).join(", ") || "All"}`,
  ].join(" | ");

  return (
    <div className="dashboard-content">
      <PageHeader title="Sales Reports" description="Review invoice totals and payment balances by client, date, and financial year." />
      <section className="admin-panel">
        <form action="/dashboard/sales-reports" method="get" className="sales-report-filter-form">
          <input type="hidden" name="filtersApplied" value="1" />
          <input type="hidden" name="financialYearFilterApplied" value="1" />
          <label className="admin-field" htmlFor="sales-report-client">
            Client Name
            <select id="sales-report-client" name="customer" defaultValue={customerId}>
              <option value="">All clients</option>
              {(customersResult.data ?? []).map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.company_institution_name || customer.customer_name}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-field" htmlFor="sales-report-from">
            From Date
            <input id="sales-report-from" name="from" type="date" defaultValue={from ?? ""} />
          </label>
          <label className="admin-field" htmlFor="sales-report-to">
            To Date
            <input id="sales-report-to" name="to" type="date" defaultValue={to ?? ""} />
          </label>
          <label className="admin-field sales-report-financial-years" htmlFor="sales-report-financial-year">
            Financial Year (multiple selection)
            <select
              id="sales-report-financial-year"
              name="financialYear"
              multiple
              defaultValue={[...selectedYearIds]}
            >
              {years.map((year) => (
                <option key={year.id} value={year.id}>{year.financial_year}</option>
              ))}
            </select>
            <small>Select one or more years, or leave all unselected for no financial-year filter.</small>
          </label>
          <div className="sales-report-filter-actions">
            <button className="primary-button" type="submit">Apply Filters</button>
            <Link className="secondary-button" href="/dashboard/sales-reports">Clear Filters</Link>
          </div>
        </form>

        {invalidDateFilter && (
          <p className="admin-feedback admin-feedback-error" role="alert">
            Enter valid dates and make sure From Date is not later than To Date.
          </p>
        )}

        <SalesReportResults
          invoices={[...invoicesById.values()].sort((left, right) => right.invoiceDate.localeCompare(left.invoiceDate))}
          criteria={criteria}
        />
      </section>
    </div>
  );
}
