create table public.news_video_destinations (
 asset_id uuid not null references public.ai_news_social_assets(id) on delete cascade,
 destination text not null,
 status text not null check(status in ('sending','submitted','rejected','unknown')),
 post_url text,
 detail text,
 primary key(asset_id,destination)
);
alter table public.news_video_destinations enable row level security;
revoke all on public.news_video_destinations from public,anon,authenticated;
grant select,insert,update on public.news_video_destinations to service_role;
