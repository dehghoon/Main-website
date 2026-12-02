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
