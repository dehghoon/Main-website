-- Additive migration; no existing records changed, no Wave requests.
begin;
create table public.accounting_wave_invoice_drafts (
 id uuid primary key default gen_random_uuid(),
 created_by uuid not null references auth.users(id),
 request_key uuid not null,
 payload jsonb not null,
 status text not null default 'draft' check(status in ('draft','approved','sending','uncertain','transferred')),
 wave_invoice_id text unique,
 wave_invoice_number text not null unique,
 approved_at timestamptz,
 transfer_started_at timestamptz,
 transferred_at timestamptz,
 created_at timestamptz not null default now(),
 unique(created_by,request_key)
);
alter table public.accounting_wave_invoice_drafts enable row level security;
revoke all on public.accounting_wave_invoice_drafts from public,anon,authenticated;
grant select,insert,update on public.accounting_wave_invoice_drafts to service_role;
commit;
