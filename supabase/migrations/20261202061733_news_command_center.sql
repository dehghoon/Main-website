-- Owner-only manual workspace. Existing stories/publications and scheduler are untouched.
create table public.news_workspace_media (
 id uuid primary key default gen_random_uuid(), asset_id uuid not null references public.ai_news_social_assets(id),
 kind text not null check(kind in ('image','video')), slot integer not null check(slot between 0 and 5),
 storage_path text not null unique, public_url text not null, filename text not null,
 status text not null default 'uploading' check(status in ('uploading','ready','failed')),
 github_path text, github_commit text, byte_size bigint, created_at timestamptz not null default now()
);
create table public.news_manual_dispatches (
 id uuid primary key default gen_random_uuid(), asset_id uuid not null references public.ai_news_social_assets(id),
 platform text not null check(platform in ('instagram','facebook','linkedin','youtube')),
 kind text not null check(kind in ('image','video')), description text not null default '', hashtags text not null default '',
 status text not null default 'draft' check(status in ('draft','processing','submitted','published','unknown','blocked')),
 media_urls jsonb not null default '[]', external_post_id text, external_post_url text, error_message text,
 approved_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(asset_id,platform,kind), check(platform<>'youtube' or kind='video')
);
alter table public.news_workspace_media enable row level security;
alter table public.news_manual_dispatches enable row level security;
revoke all on public.news_workspace_media,public.news_manual_dispatches from public,anon,authenticated;
grant all on public.news_workspace_media,public.news_manual_dispatches to service_role;

create or replace function public.news_confirm_publication(dispatch_id uuid,post_url text) returns void language plpgsql security definer set search_path=public as $$
declare job public.news_manual_dispatches; a public.ai_news_social_assets; cover text; summary_text text;
begin
 select * into job from news_manual_dispatches where id=dispatch_id for update;
 if job.id is null or job.status not in ('submitted','unknown','published') then raise exception 'invalid dispatch';end if;
 if post_url is null and (job.status<>'submitted' or job.external_post_id is null) then raise exception 'provider result required';end if;
 if post_url is not null and post_url !~ '^https://' then raise exception 'invalid URL';end if;
 select * into a from ai_news_social_assets where id=job.asset_id;
 select public_url into cover from news_workspace_media where asset_id=a.id and kind='image' and slot=5 and status='ready' order by created_at desc limit 1;
 cover:=coalesce(cover,a.image_url);
 if cover is null then raise exception 'validated cover required';end if;
 summary_text:=coalesce(a.creative_brief->'website'->>'summary',a.subtitle,a.title);
 insert into ai_news_website_feed(asset_id,slug,title,summary,source_url,image_url,image_alt,social_links,video_links,published_at)
 values(a.id,a.slug,left(a.title,200),left(summary_text,700),a.source_url,cover,left(coalesce(a.creative_brief->'website'->>'image_alt',a.title),300),
 case when post_url is not null and job.kind='image' then jsonb_build_object(job.platform,post_url) else '{}'::jsonb end,
 case when post_url is not null and job.kind='video' then jsonb_build_object(job.platform,post_url) else '{}'::jsonb end,now())
 on conflict(asset_id) do update set
 social_links=coalesce(ai_news_website_feed.social_links,'{}'::jsonb)||excluded.social_links,
 video_links=coalesce(ai_news_website_feed.video_links,'{}'::jsonb)||excluded.video_links;
 if post_url is not null then
 update news_manual_dispatches set status='published',external_post_url=post_url,error_message=null,updated_at=now() where id=job.id;
 end if;
end $$;
revoke all on function public.news_confirm_publication(uuid,text) from public,anon,authenticated;
grant execute on function public.news_confirm_publication(uuid,text) to service_role;
