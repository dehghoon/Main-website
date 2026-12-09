begin;
create table public.accounting_wave_write_tests (
 id uuid primary key default gen_random_uuid(),
 wave_business_id text not null unique,
 actor_id uuid not null references auth.users(id),
 customer_id text not null,
 product_id text not null,
 state text not null default 'reserved' check(state in ('reserved','draft_verified','rejected','uncertain','unexpected_status')),
 invoice_id text,
 invoice_status text,
 created_at timestamptz not null default now(),
 finished_at timestamptz,
 check(state<>'draft_verified' or (invoice_id is not null and upper(invoice_status)='DRAFT'))
);
alter table public.accounting_wave_write_tests enable row level security;
revoke all on public.accounting_wave_write_tests from public,anon,authenticated;
grant select,insert,update on public.accounting_wave_write_tests to service_role;
commit;
