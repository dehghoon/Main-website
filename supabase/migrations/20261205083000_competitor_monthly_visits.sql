create table public.competitor_monthly_visits (
  report_month date not null check (extract(day from report_month) = 1),
  url text not null,
  country text not null check (country in ('CA','US','WW')),
  visits bigint check (visits >= 0),
  source text not null,
  status text not null check (status in ('available','credit_limit','no_data','product_page')),
  check ((status = 'available') = (visits is not null)),
  primary key (report_month, url, country)
);
alter table public.competitor_monthly_visits enable row level security;
revoke all on public.competitor_monthly_visits from public, anon, authenticated;
grant select, insert, update on public.competitor_monthly_visits to service_role;
