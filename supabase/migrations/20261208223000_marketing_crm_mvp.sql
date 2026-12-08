create extension if not exists pgcrypto;

create table if not exists public.crm_organizations (
  id uuid primary key default gen_random_uuid(), name text not null, type text not null default 'structural engineering firm',
  province text, city text, website text, linkedin_url text, size text, notes text, why_it_fits text,
  verification_status text not null default 'unverified', owner_verified boolean not null default false,
  stage text not null default 'New' check (stage in ('New','Researched','Contacted','Replied','Discovery','Trial started','Trial day 15 check-in','Converted','Not now','Lost')),
  public_email text, public_phone text, consent_status text not null default 'missing' check (consent_status in ('missing','express','implied','suppressed')),
  next_step text, next_step_at timestamptz, source_urls text[] not null default '{}', source_campaign text, utm jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by uuid references auth.users(id),
  unique (name, city, province)
);
create table if not exists public.crm_contacts (
  id uuid primary key default gen_random_uuid(), organization_id uuid references public.crm_organizations(id) on delete cascade,
  name text, role text, email text, phone text, linkedin_url text, preferred_language text check (preferred_language in ('en','fa','fr')),
  owner_id uuid references auth.users(id), tags text[] not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists crm_contacts_email_unique on public.crm_contacts(lower(email)) where email is not null;
create table if not exists public.crm_consents (
  id uuid primary key default gen_random_uuid(), contact_id uuid not null references public.crm_contacts(id) on delete cascade,
  consent_type text not null check (consent_type in ('express','implied','none')), consent_date timestamptz, source text,
  expiry_date timestamptz, unsubscribed boolean not null default false, suppressed boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.crm_deals (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.crm_organizations(id) on delete cascade,
  contact_id uuid references public.crm_contacts(id) on delete set null, stage text not null default 'New', expected_plan text check (expected_plan in ('Starter','Pro')),
  source_campaign text, utm jsonb not null default '{}', lost_reason text, next_step text, next_step_at timestamptz, value_cad numeric(12,2),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.crm_activities (
  id uuid primary key default gen_random_uuid(), organization_id uuid references public.crm_organizations(id) on delete cascade,
  contact_id uuid references public.crm_contacts(id) on delete set null, deal_id uuid references public.crm_deals(id) on delete set null,
  activity_type text not null check (activity_type in ('call','email','linkedin','meeting','note','stage_change')),
  body text, happened_at timestamptz not null default now(), author_id uuid references auth.users(id), created_at timestamptz not null default now()
);
create table if not exists public.crm_tasks (
  id uuid primary key default gen_random_uuid(), organization_id uuid references public.crm_organizations(id) on delete cascade,
  contact_id uuid references public.crm_contacts(id) on delete cascade, deal_id uuid references public.crm_deals(id) on delete cascade,
  title text not null, due_at timestamptz not null, assignee_id uuid references auth.users(id), status text not null default 'open' check (status in ('open','done','cancelled')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.crm_message_templates (
  id uuid primary key default gen_random_uuid(), name text not null, subject text not null, body text not null, language text not null default 'en',
  variant_label text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.crm_audit_log (
  id bigint generated always as identity primary key, table_name text not null, record_id uuid, action text not null,
  actor_id uuid, changed_at timestamptz not null default now(), old_data jsonb, new_data jsonb
);

create or replace function public.crm_set_updated_at() returns trigger language plpgsql set search_path='' as $$ begin new.updated_at=now(); return new; end $$;
create or replace function public.crm_write_audit() returns trigger language plpgsql security invoker set search_path='' as $$
begin insert into public.crm_audit_log(table_name,record_id,action,actor_id,old_data,new_data) values (tg_table_name,coalesce(new.id,old.id),tg_op,(select auth.uid()),case when tg_op='INSERT' then null else to_jsonb(old) end,case when tg_op='DELETE' then null else to_jsonb(new) end); return coalesce(new,old); end $$;
revoke all on function public.crm_set_updated_at() from public,anon,authenticated;
revoke all on function public.crm_write_audit() from public,anon,authenticated;
grant execute on function public.crm_set_updated_at() to service_role;
grant execute on function public.crm_write_audit() to service_role;
do $$ declare t text; begin foreach t in array array['crm_organizations','crm_contacts','crm_consents','crm_deals','crm_tasks','crm_message_templates'] loop execute format('drop trigger if exists %I on public.%I','set_updated_at_'||t,t);execute format('create trigger %I before update on public.%I for each row execute function public.crm_set_updated_at()','set_updated_at_'||t,t);end loop;foreach t in array array['crm_organizations','crm_contacts','crm_consents','crm_deals','crm_activities','crm_tasks','crm_message_templates'] loop execute format('drop trigger if exists %I on public.%I','audit_'||t,t);execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.crm_write_audit()','audit_'||t,t);end loop;end $$;

alter table public.crm_organizations enable row level security; alter table public.crm_contacts enable row level security;
alter table public.crm_consents enable row level security; alter table public.crm_deals enable row level security;
alter table public.crm_activities enable row level security; alter table public.crm_tasks enable row level security;
alter table public.crm_message_templates enable row level security; alter table public.crm_audit_log enable row level security;
revoke all on public.crm_organizations,public.crm_contacts,public.crm_consents,public.crm_deals,public.crm_activities,public.crm_tasks,public.crm_message_templates,public.crm_audit_log from anon,authenticated;
grant all on public.crm_organizations,public.crm_contacts,public.crm_consents,public.crm_deals,public.crm_activities,public.crm_tasks,public.crm_message_templates,public.crm_audit_log to service_role;
grant usage,select on sequence public.crm_audit_log_id_seq to service_role;
create index if not exists crm_organizations_stage_idx on public.crm_organizations(stage);
create index if not exists crm_organizations_province_idx on public.crm_organizations(province);
create index if not exists crm_tasks_due_idx on public.crm_tasks(status,due_at);
