create table public.workbook_tutorial_dispatches (
 id uuid primary key default gen_random_uuid(),
 tutorial_id uuid not null references public.workbook_tutorial_drafts(id),
 platform text not null check(platform in ('linkedin','facebook','instagram','youtube','reddit')),
 description text not null check(length(trim(description)) between 40 and 2200),
 video_url text not null check(length(video_url)<=1200),
 status text not null default 'draft' check(status in ('draft','processing','submitted','published','unknown')),
 provider_state jsonb not null default '{}',
 external_post_id text, external_post_url text,
 approved_at timestamptz, updated_at timestamptz not null default now(),
 unique(tutorial_id,platform)
);
alter table public.workbook_tutorial_dispatches enable row level security;
revoke all on public.workbook_tutorial_dispatches from public,anon,authenticated;
grant select,insert,update,delete on public.workbook_tutorial_dispatches to service_role;
