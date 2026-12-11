create table public.workbook_tutorial_queue (
 workbook_id text primary key check(length(workbook_id) between 1 and 150),
 created_at timestamptz not null default now()
);
alter table public.workbook_tutorial_queue enable row level security;
revoke all on public.workbook_tutorial_queue from public,anon,authenticated;
grant select,insert,update,delete on public.workbook_tutorial_queue to service_role;
