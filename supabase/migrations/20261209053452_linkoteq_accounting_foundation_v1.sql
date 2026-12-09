-- Linkoteq accounting foundation v1. Additive and draft-only.
-- No existing application tables or records are modified.
-- Apply once to the verified Linkoteq project; no Wave writes.
begin;

create table public.accounting_role_grants (
  user_id uuid not null references auth.users(id),
  role text not null check (role in ('owner','accountant','manager')),
  granted_at timestamptz not null default now(),
  primary key(user_id,role)
);
insert into public.accounting_role_grants(user_id,role)
select id,'owner' from auth.users where lower(email)='dehghani.pmp@gmail.com' and email_confirmed_at is not null;

create table public.accounting_accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check(code ~ '^[0-9]{4,12}$'),
  name text not null check(length(trim(name))>0),
  account_class text not null check(account_class in ('asset','liability','equity','revenue','expense')),
  account_group text not null,
  normal_balance text not null check(normal_balance in ('debit','credit')),
  parent_id uuid references public.accounting_accounts(id),
  currency text check(currency in ('CAD','USD')),
  is_active boolean not null default true,
  is_postable boolean not null default true,
  created_at timestamptz not null default now(),
  check(parent_id is distinct from id)
);
insert into public.accounting_accounts(code,name,account_class,account_group,normal_balance) values
('1010','Bank CAD','asset','Current assets','debit'),
('1020','Bank USD','asset','Current assets','debit'),
('1030','Cash','asset','Current assets','debit'),
('1100','Accounts receivable','asset','Current assets','debit'),
('1110','Allowance for doubtful accounts','asset','Current assets','credit'),
('1120','Unbilled receivables','asset','Current assets','debit'),
('1200','GST/HST recoverable','asset','Current assets','debit'),
('1300','Prepaid expenses','asset','Current assets','debit'),
('1400','Employee advances','asset','Current assets','debit'),
('1510','Computer and engineering equipment','asset','Capital assets','debit'),
('1520','Office furniture and equipment','asset','Capital assets','debit'),
('1530','Capitalized software','asset','Capital assets','debit'),
('1590','Accumulated depreciation','asset','Capital assets','credit'),
('2010','Accounts payable','liability','Current liabilities','credit'),
('2020','Credit card payable','liability','Current liabilities','credit'),
('2030','Accrued expenses','liability','Current liabilities','credit'),
('2100','Net wages payable','liability','Current liabilities','credit'),
('2110','CPP payable','liability','Current liabilities','credit'),
('2120','CPP2 payable','liability','Current liabilities','credit'),
('2130','EI payable','liability','Current liabilities','credit'),
('2140','Income tax withheld payable','liability','Current liabilities','credit'),
('2150','Vacation pay payable','liability','Current liabilities','credit'),
('2160','Ontario employer health tax payable','liability','Current liabilities','credit'),
('2170','WSIB payable','liability','Current liabilities','credit'),
('2180','Other payroll deductions payable','liability','Current liabilities','credit'),
('2200','GST/HST collected payable','liability','Current liabilities','credit'),
('2210','Corporate income tax payable','liability','Current liabilities','credit'),
('2300','Deferred subscription revenue','liability','Current liabilities','credit'),
('2310','Customer deposits','liability','Current liabilities','credit'),
('2500','Loans payable','liability','Long-term liabilities','credit'),
('2510','Shareholder loans payable','liability','Long-term liabilities','credit'),
('3100','Share capital','equity','Equity','credit'),
('3200','Retained earnings','equity','Equity','credit'),
('3300','Dividends declared','equity','Equity','debit'),
('4010','Structural engineering services','revenue','Operating revenue','credit'),
('4020','Design and modelling services','revenue','Operating revenue','credit'),
('4030','Engineering software subscriptions','revenue','Operating revenue','credit'),
('4040','Software licences and imports','revenue','Operating revenue','credit'),
('4050','Training and technical support','revenue','Operating revenue','credit'),
('4060','Consulting and customization','revenue','Operating revenue','credit'),
('4090','Sales discounts and returns','revenue','Operating revenue','debit'),
('5010','Direct employee wages','expense','Direct project costs','debit'),
('5020','Direct employer payroll contributions','expense','Direct project costs','debit'),
('5030','Subcontract engineering services','expense','Direct project costs','debit'),
('5040','Project cloud and computing','expense','Direct project costs','debit'),
('5050','Project travel and field expenses','expense','Direct project costs','debit'),
('5060','Direct software and equipment rental','expense','Direct project costs','debit'),
('6010','Administrative and development wages','expense','Operating expenses','debit'),
('6020','Employer CPP and CPP2','expense','Operating expenses','debit'),
('6030','Employer EI','expense','Operating expenses','debit'),
('6040','Vacation pay expense','expense','Operating expenses','debit'),
('6050','Employer health tax and WSIB','expense','Operating expenses','debit'),
('6060','Employee benefits','expense','Operating expenses','debit'),
('6100','Software and SaaS subscriptions','expense','Operating expenses','debit'),
('6110','Hosting and cloud services','expense','Operating expenses','debit'),
('6120','AI and API usage','expense','Operating expenses','debit'),
('6130','Marketing and advertising','expense','Operating expenses','debit'),
('6140','Professional fees','expense','Operating expenses','debit'),
('6150','Insurance','expense','Operating expenses','debit'),
('6160','Office and supplies','expense','Operating expenses','debit'),
('6170','Rent and utilities','expense','Operating expenses','debit'),
('6180','Telecommunications','expense','Operating expenses','debit'),
('6190','Training and professional dues','expense','Operating expenses','debit'),
('6200','Travel and meals','expense','Operating expenses','debit'),
('6210','Bank and payment processing fees','expense','Operating expenses','debit'),
('6220','Depreciation and amortization','expense','Operating expenses','debit'),
('6230','Repairs and maintenance','expense','Operating expenses','debit'),
('6240','Bad debt expense','expense','Operating expenses','debit'),
('7010','Interest income','revenue','Other income','credit'),
('7020','Foreign exchange gains','revenue','Other income','credit'),
('7110','Interest expense','expense','Other expense and tax','debit'),
('7120','Foreign exchange losses','expense','Other expense and tax','debit'),
('8010','Corporate income tax expense','expense','Other expense and tax','debit');

create table public.accounting_periods (
  id uuid primary key default gen_random_uuid(),
  start_date date not null,
  end_date date not null,
  status text not null default 'open' check(status in ('open','locked','closed')),
  unique(start_date,end_date),check(end_date>=start_date)
);
create table public.accounting_parties (
  id uuid primary key default gen_random_uuid(),
  kind text not null check(kind in ('customer','vendor','both')),
  display_name text not null check(length(trim(display_name))>0),
  external_reference text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.accounting_projects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  customer_id uuid references public.accounting_parties(id),
  active boolean not null default true
);
create table public.accounting_documents (
  id uuid primary key default gen_random_uuid(),
  document_number text unique,
  document_type text not null check(document_type in ('journal','sales_invoice','vendor_bill','expense','customer_payment','vendor_payment','payroll','contractor_bill','adjustment','reversal')),
  document_date date not null,
  period_id uuid references public.accounting_periods(id),
  party_id uuid references public.accounting_parties(id),
  project_id uuid references public.accounting_projects(id),
  currency text not null default 'CAD' check(currency in ('CAD','USD')),
  cad_exchange_rate numeric(18,8) check(cad_exchange_rate>0),
  exchange_rate_source text,
  description text not null check(length(trim(description))>0),
  source_type text not null default 'manual',
  source_id text,
  idempotency_key text not null unique,
  status text not null default 'draft' check(status in ('draft','pending_review')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  check(currency='CAD' or (cad_exchange_rate is not null and exchange_rate_source is not null))
);
create table public.accounting_lines (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.accounting_documents(id),
  line_number integer not null check(line_number>0),
  account_id uuid not null references public.accounting_accounts(id),
  project_id uuid references public.accounting_projects(id),
  party_id uuid references public.accounting_parties(id),
  debit_cents bigint not null default 0 check(debit_cents>=0),
  credit_cents bigint not null default 0 check(credit_cents>=0),
  memo text,
  tax_code text,
  unique(document_id,line_number),
  check((debit_cents>0 and credit_cents=0) or (credit_cents>0 and debit_cents=0))
);
create table public.accounting_attachments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.accounting_documents(id),
  object_path text not null unique,
  original_filename text not null,
  mime_type text not null check(mime_type in ('application/pdf','image/jpeg','image/png')),
  byte_length bigint not null check(byte_length>0 and byte_length<=10485760),
  sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
  review_status text not null default 'quarantined' check(review_status in ('quarantined','verified','rejected')),
  uploaded_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create table public.accounting_audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references auth.users(id),
  action text not null,
  target_type text not null,
  target_id uuid not null,
  occurred_at timestamptz not null default now()
);
create table public.accounting_timesheet_workflow (
  time_entry_id uuid primary key references public.time_entries(id),
  project_id uuid references public.accounting_projects(id),
  customer_id uuid references public.accounting_parties(id),
  category text check(category in ('development','marketing','customer_discovery','support','admin','engineering')),
  billable boolean not null default false,
  status text not null default 'draft' check(status in ('draft','submitted')),
  updated_at timestamptz not null default now()
);
create table public.payroll_workers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id),
  employment_kind text not null check(employment_kind in ('full_time','part_time','contractor')),
  classification_reviewed boolean not null default false,
  province_of_employment text not null default 'ON',
  start_date date not null,
  end_date date,
  active boolean not null default true,
  check(end_date is null or end_date>=start_date)
);
create table public.payroll_compensation_versions (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.payroll_workers(id),
  effective_from date not null,
  effective_to date,
  basis text not null check(basis in ('annual_salary','hourly','contract_fee')),
  annual_salary_cents bigint check(annual_salary_cents>0),
  hourly_rate_cents bigint check(hourly_rate_cents>0),
  contract_fee_cents bigint check(contract_fee_cents>0),
  standard_weekly_minutes integer check(standard_weekly_minutes>0),
  currency text not null default 'CAD' check(currency='CAD'),
  unique(worker_id,effective_from),
  unique(id,worker_id),
  check(effective_to is null or effective_to>=effective_from),
  check((basis='annual_salary' and annual_salary_cents is not null and hourly_rate_cents is null and contract_fee_cents is null) or
  (basis='hourly' and hourly_rate_cents is not null and annual_salary_cents is null and contract_fee_cents is null) or
  (basis='contract_fee' and contract_fee_cents is not null and annual_salary_cents is null and hourly_rate_cents is null))
);
create table public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  period_start date not null,
  period_end date not null,
  pay_date date not null,
  status text not null default 'draft' check(status='draft'),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique(period_start,period_end),
  check(period_end>=period_start and pay_date>=period_start)
);
create table public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.payroll_runs(id),
  worker_id uuid not null references public.payroll_workers(id),
  compensation_version_id uuid not null,
  gross_cents bigint not null check(gross_cents>=0),
  approved_minutes_snapshot integer check(approved_minutes_snapshot>=0),
  income_tax_cents bigint check(income_tax_cents>=0),
  cpp_cents bigint check(cpp_cents>=0),
  cpp2_cents bigint check(cpp2_cents>=0),
  ei_cents bigint check(ei_cents>=0),
  net_cents bigint check(net_cents>=0),
  deduction_evidence text,
  status text not null default 'draft' check(status='draft'),
  journal_id uuid unique references public.accounting_documents(id),
  unique(run_id,worker_id),
  foreign key(compensation_version_id,worker_id) references public.payroll_compensation_versions(id,worker_id),
  check(net_cents is null or (income_tax_cents is not null and cpp_cents is not null and cpp2_cents is not null and ei_cents is not null and deduction_evidence is not null and net_cents=gross_cents-income_tax_cents-cpp_cents-cpp2_cents-ei_cents))
);
create table public.payroll_statements (
  id uuid primary key default gen_random_uuid(),
  payroll_item_id uuid not null unique references public.payroll_items(id),
  object_path text not null unique,
  sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'draft' check(status='draft'),
  created_at timestamptz not null default now()
);
create table public.accounting_wave_mappings (
  account_id uuid not null references public.accounting_accounts(id),
  wave_business_id text not null,
  wave_account_id text not null,
  verified_at timestamptz,
  primary key(account_id,wave_business_id),
  unique(wave_business_id,wave_account_id)
);
-- Only authenticated owners can read the chart. All other data is closed to
-- browser clients until scoped server write/read routes are implemented.
-- No client writes to any of these tables, including role grants.
do $$
declare t text;
begin
  foreach t in array array['accounting_role_grants','accounting_accounts','accounting_periods','accounting_parties','accounting_projects','accounting_documents','accounting_lines','accounting_attachments','accounting_audit_events','accounting_timesheet_workflow','payroll_workers','payroll_compensation_versions','payroll_runs','payroll_items','payroll_statements','accounting_wave_mappings']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on table public.%I from public, anon, authenticated',t);
    execute format('grant select, insert, update, delete on table public.%I to service_role',t);
  end loop;
end $$;
grant select on public.accounting_role_grants, public.accounting_accounts to authenticated;
create policy accounting_own_role_read on public.accounting_role_grants for select to authenticated using(user_id=(select auth.uid()));
create policy accounting_owner_chart_read on public.accounting_accounts for select to authenticated using(
  exists(select 1 from public.accounting_role_grants g where g.user_id=(select auth.uid()) and g.role='owner')
);
-- Private empty storage, no client upload/read policies until authorized upload
-- workflow and quarantine verification are implemented. Restrictive policies
-- block any broad permissive policies that may be introduced in the future.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('linkoteq-accounting-receipts','linkoteq-accounting-receipts',false,10485760,array['application/pdf','image/jpeg','image/png']),
('linkoteq-payroll-statements','linkoteq-payroll-statements',false,10485760,array['application/pdf']);
create policy linkoteq_finance_private_lock on storage.objects as restrictive for all to anon,authenticated
using(bucket_id not in ('linkoteq-accounting-receipts','linkoteq-payroll-statements'))
with check(bucket_id not in ('linkoteq-accounting-receipts','linkoteq-payroll-statements'));
-- Transactional acceptance: failure rolls the entire migration back.
do $$
begin
  if (select count(*) from public.accounting_accounts)<>73 then raise exception 'chart_seed_count_mismatch'; end if;
  if (select count(*) from public.accounting_role_grants where role='owner')<>1 then raise exception 'owner_grant_count_mismatch'; end if;
  if (select count(*) from storage.buckets where id in ('linkoteq-accounting-receipts','linkoteq-payroll-statements') and not public)<>2 then raise exception 'private_bucket_check_failed'; end if;
  if exists(select 1 from public.accounting_documents) or exists(select 1 from public.payroll_runs) then raise exception 'unexpected_financial_records'; end if;
end $$;
commit;
