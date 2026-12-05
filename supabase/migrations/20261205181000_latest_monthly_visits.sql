create view public.competitor_latest_visits with (security_invoker=true) as
select distinct on (url,country) report_month,url,country,visits,source,status
from public.competitor_monthly_visits
order by url,country,(status='available') desc,report_month desc;
revoke all on public.competitor_latest_visits from public,anon,authenticated;
grant select on public.competitor_latest_visits to service_role;
