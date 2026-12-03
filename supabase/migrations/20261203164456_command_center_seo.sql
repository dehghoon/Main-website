-- Private SEO reports. Google credentials live only in Edge secrets.
create table public.seo_weekly_reports (
 period_start date primary key, period_end date not null,
 status text not null check(status in ('processing','complete','partial','failed')),
 sources jsonb not null default '{}', recommendations jsonb not null default '[]',
 generated_at timestamptz, updated_at timestamptz not null default now()
);
create table public.seo_lighthouse_reports (
 run_id bigint primary key, generated_at timestamptz not null, payload jsonb not null
);
alter table public.seo_weekly_reports enable row level security;
alter table public.seo_lighthouse_reports enable row level security;
revoke all on public.seo_weekly_reports,public.seo_lighthouse_reports from public,anon,authenticated;
grant select,insert,update,delete on public.seo_weekly_reports,public.seo_lighthouse_reports to service_role;
create function public.seo_claim_report(start_date date,end_date date) returns boolean
language sql security invoker set search_path=public as $$
 with claimed as (
 insert into public.seo_weekly_reports(period_start,period_end,status) values(start_date,end_date,'processing')
 on conflict(period_start) do update set status='processing',updated_at=now()
 where seo_weekly_reports.updated_at<now()-interval '10 minutes'
 returning period_start
 ) select exists(select 1 from claimed);
$$;
revoke all on function public.seo_claim_report(date,date) from public,anon,authenticated;
grant execute on function public.seo_claim_report(date,date) to service_role;
create table public.seo_audit_requests(id boolean primary key default true check(id),requested_at timestamptz not null);
alter table public.seo_audit_requests enable row level security;
revoke all on public.seo_audit_requests from public,anon,authenticated;
grant select,insert,update on public.seo_audit_requests to service_role;
create function public.seo_claim_audit() returns boolean language sql security invoker set search_path=public as $$
 with claimed as (insert into public.seo_audit_requests(id,requested_at) values(true,now())
 on conflict(id) do update set requested_at=now() where seo_audit_requests.requested_at<now()-interval '1 hour' returning id)
 select exists(select 1 from claimed);
$$;
revoke all on function public.seo_claim_audit() from public,anon,authenticated;
grant execute on function public.seo_claim_audit() to service_role;
