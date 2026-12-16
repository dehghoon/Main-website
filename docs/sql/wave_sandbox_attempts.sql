begin;
create table public.accounting_wave_sandbox_attempts(
 business_id text primary key,
 external_id uuid not null unique default gen_random_uuid(),
 actor_id uuid not null references auth.users(id),
 anchor_id text not null,
 expense_id text not null,
 test_date date not null,
 state text not null default 'sending' check(state in ('sending','accepted_unreconciled','rejected_unreconciled','uncertain')),
 created_at timestamptz not null default now(),
 check(anchor_id<>expense_id),
 check(business_id<>'QnVzaW5lc3M6OTZkMzliYjYtNTQ1OC00YTA2LWIyNWYtNWFmOTdiYzAxM2M5')
);
alter table public.accounting_wave_sandbox_attempts enable row level security;
revoke all on public.accounting_wave_sandbox_attempts from public,anon,authenticated,service_role;
grant select,insert,update(state) on public.accounting_wave_sandbox_attempts to service_role;
commit;
