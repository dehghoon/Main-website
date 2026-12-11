create table public.workbook_tutorial_drafts (
 id uuid primary key default gen_random_uuid(),
 week_start date not null unique check(extract(isodow from week_start)=1),
 workbook_id text not null check(workbook_id ~ '^[a-z0-9-]+$' and length(workbook_id)<=200),
 title text not null check(length(trim(title)) between 1 and 200),
 package_text text not null check(length(trim(package_text)) between 1 and 40000),
 status text not null default 'draft' check(status in ('draft','approved','archived')),
 created_at timestamptz not null default now()
);
alter table public.workbook_tutorial_drafts enable row level security;
revoke all on public.workbook_tutorial_drafts from public,anon,authenticated;
grant select,insert,update,delete on public.workbook_tutorial_drafts to service_role;
