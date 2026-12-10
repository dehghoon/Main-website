begin;
-- Additive: original Timesheet records, approvals and agreements are preserved.
create table public.employee_payroll_settings(
 profile_id uuid primary key references public.profiles(id),
 manager_id uuid not null references public.profiles(id),
 pay_schedule text not null check(pay_schedule in ('monthly_first','semimonthly_first_16')),
 tax_profile jsonb,
 cpp_status text check(cpp_status in ('subject','exempt')),
 ei_status text check(ei_status in ('subject','exempt')),
 exemption_reference text,
 updated_by uuid not null references auth.users(id),
 updated_at timestamptz not null default now()
);
alter table public.employee_payroll_settings enable row level security;
revoke all on public.employee_payroll_settings from public,anon,authenticated;
grant select,insert,update on public.employee_payroll_settings to service_role;
create table public.timesheet_manager_review_events(
 id uuid primary key default gen_random_uuid(),
 profile_id uuid not null references public.profiles(id),
 period_start date not null check(extract(day from period_start)=1),
 actor_id uuid not null references auth.users(id),
 action text not null check(action in ('approve','comment','reject')),
 comment text not null check(length(comment)<=1200),
 source_snapshot jsonb not null,
 approval_id uuid references public.payroll_time_approvals(id),
 created_at timestamptz not null default now(),
 check((action='approve')=(approval_id is not null))
);
alter table public.timesheet_manager_review_events enable row level security;
revoke all on public.timesheet_manager_review_events from public,anon,authenticated;
grant select on public.timesheet_manager_review_events to service_role;
create index timesheet_review_period_idx on public.timesheet_manager_review_events(profile_id,period_start,created_at);
create unique index timesheet_review_approval_unique on public.timesheet_manager_review_events(profile_id,period_start) where action='approve';
create schema if not exists linkoteq_timesheet_private;
revoke all on schema linkoteq_timesheet_private from public,anon,authenticated;
grant usage on schema linkoteq_timesheet_private to authenticated;
create table linkoteq_timesheet_private.legacy_approval_archive(
 approval_id uuid primary key references public.payroll_time_approvals(id),
 original_record jsonb not null,
 superseded_by uuid not null references auth.users(id),
 superseded_at timestamptz not null default now()
);
alter table linkoteq_timesheet_private.legacy_approval_archive enable row level security;
revoke all on linkoteq_timesheet_private.legacy_approval_archive from public,anon,authenticated,service_role;
create function linkoteq_timesheet_private.default_manager() returns uuid language sql stable security definer set search_path='' as $$
 select p.id from public.profiles p join auth.users u on u.id=p.id
 where lower(u.email)='dehghani.pmp@gmail.com' and u.email_confirmed_at is not null and p.role in ('manager','admin')
$$;
revoke all on function linkoteq_timesheet_private.default_manager() from public,anon,authenticated;
create function linkoteq_timesheet_private.can_review(p_profile uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p join auth.users u on p.id=u.id
 where p.id=auth.uid() and u.email_confirmed_at is not null and p.role in ('manager','admin')
 and p.id=coalesce((select manager_id from public.employee_payroll_settings where profile_id=p_profile),linkoteq_timesheet_private.default_manager()))
$$;
revoke all on function linkoteq_timesheet_private.can_review(uuid) from public,anon,authenticated;
create function linkoteq_timesheet_private.review_period(p_profile uuid,p_start date,p_action text,p_comment text,p_snapshot jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_full jsonb; v_snapshot jsonb; v_ids uuid[]; v_minutes bigint; v_id uuid; v_old public.payroll_time_approvals%rowtype; v_event uuid;
begin
 if v_actor is null or not linkoteq_timesheet_private.can_review(p_profile) then raise exception 'reviewer_not_assigned'; end if;
 if p_start is null or extract(day from p_start)<>1 or p_action is null or p_action not in ('approve','comment','reject') or p_comment is null or length(p_comment)>1200 or (p_action<>'approve' and length(trim(p_comment))=0) or jsonb_typeof(p_snapshot) is distinct from 'array' then raise exception 'invalid_review'; end if;
 -- Serializes approvals and source writes until the exact snapshot is checked.
 lock table public.time_entries in share row exclusive mode;
 perform pg_advisory_xact_lock(hashtextextended(p_profile::text||':'||p_start::text,0));
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'work_date',work_date,'duration_minutes',duration_minutes,'start_time',start_time,'end_time',end_time,'description',description) order by work_date,id),'[]'::jsonb),
 coalesce(jsonb_agg(jsonb_build_object('id',id,'work_date',work_date,'duration_minutes',duration_minutes) order by work_date,id),'[]'::jsonb),
 coalesce(array_agg(id order by id),'{}'::uuid[]),coalesce(sum(duration_minutes),0)
 into v_full,v_snapshot,v_ids,v_minutes from public.time_entries where user_id=p_profile and work_date>=p_start and work_date<p_start+interval '1 month';
 if cardinality(v_ids)>1000 or cardinality(v_ids)=0 or v_full is distinct from p_snapshot then raise exception 'timesheet_changed'; end if;
 if exists(select 1 from public.timesheet_manager_review_events where profile_id=p_profile and period_start=p_start and action='approve') and p_action<>'comment' then raise exception 'approved_period_locked'; end if;
 if p_action='approve' then
  if p_start+interval '1 month' > (now() at time zone 'America/Toronto')::date then raise exception 'period_not_closed'; end if;
  select * into v_old from public.payroll_time_approvals where profile_id=p_profile and period_start=p_start;
  if found then
   if v_old.source_snapshot is distinct from v_snapshot or v_old.approved_entry_ids is distinct from v_ids or v_old.approved_minutes<>v_minutes then
    if exists(select 1 from linkoteq_payroll_private.regular_operations op join public.payroll_workers w on w.id=op.worker_id where w.profile_id=p_profile and op.period_key=to_char(p_start,'YYYY-MM')) then raise exception 'legacy_approval_conflict';end if;
    insert into linkoteq_timesheet_private.legacy_approval_archive(approval_id,original_record,superseded_by) values(v_old.id,to_jsonb(v_old),v_actor);
    update public.payroll_time_approvals set source_snapshot=v_snapshot,approved_entry_ids=v_ids,approved_minutes=v_minutes,approved_by=v_actor,approved_at=now() where id=v_old.id;
   end if;
   v_id:=v_old.id;
  else
   insert into public.payroll_time_approvals(profile_id,period_start,source_snapshot,approved_entry_ids,approved_minutes,approved_by) values(p_profile,p_start,v_snapshot,v_ids,v_minutes,v_actor) returning id into v_id;
  end if;
 end if;
 insert into public.timesheet_manager_review_events(profile_id,period_start,actor_id,action,comment,source_snapshot,approval_id) values(p_profile,p_start,v_actor,p_action,trim(p_comment),v_full,v_id) returning id into v_event;
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(v_actor,'timesheet_manager_'||p_action,'timesheet_manager_review',v_event);
 return jsonb_build_object('id',v_event,'action',p_action);
end $$;
revoke all on function linkoteq_timesheet_private.review_period(uuid,date,text,text,jsonb) from public,anon,authenticated;
grant execute on function linkoteq_timesheet_private.review_period(uuid,date,text,text,jsonb) to authenticated;
create function public.timesheet_review_month(p_profile uuid,p_start date,p_action text,p_comment text,p_snapshot jsonb) returns jsonb language sql security invoker set search_path='' as $$select linkoteq_timesheet_private.review_period(p_profile,p_start,p_action,p_comment,p_snapshot)$$;
revoke all on function public.timesheet_review_month(uuid,date,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.timesheet_review_month(uuid,date,text,text,jsonb) to authenticated;
create function linkoteq_timesheet_private.read_reviews() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('profileId',r.profile_id,'month',to_char(r.period_start,'YYYY-MM'),'action',r.action,'comment',r.comment,'reviewer',p.full_name,'date',r.created_at,'snapshot',r.source_snapshot) order by r.created_at,r.id),'[]'::jsonb)
 from public.timesheet_manager_review_events r join public.profiles p on p.id=r.actor_id
 where auth.uid() is not null and (r.profile_id=auth.uid() or linkoteq_timesheet_private.can_review(r.profile_id))
$$;
revoke all on function linkoteq_timesheet_private.read_reviews() from public,anon,authenticated;
grant execute on function linkoteq_timesheet_private.read_reviews() to authenticated;
create function public.timesheet_my_reviews() returns jsonb language sql stable security invoker set search_path='' as $$select linkoteq_timesheet_private.read_reviews()$$;
revoke all on function public.timesheet_my_reviews() from public,anon,authenticated;
grant execute on function public.timesheet_my_reviews() to authenticated;
create function linkoteq_timesheet_private.reviewable_profiles() returns uuid[] language sql stable security definer set search_path='' as $$select coalesce(array_agg(id),'{}'::uuid[]) from public.profiles where linkoteq_timesheet_private.can_review(id)$$;
revoke all on function linkoteq_timesheet_private.reviewable_profiles() from public,anon,authenticated;
grant execute on function linkoteq_timesheet_private.reviewable_profiles() to authenticated;
create function public.timesheet_reviewable_profiles() returns uuid[] language sql stable security invoker set search_path='' as $$select linkoteq_timesheet_private.reviewable_profiles()$$;
revoke all on function public.timesheet_reviewable_profiles() from public,anon,authenticated;
grant execute on function public.timesheet_reviewable_profiles() to authenticated;
-- The payroll UI and server must require the manager's exact full snapshot.
-- No edits/deletes/inserts into a reviewed month after approval; corrections need a reviewed reversal workflow.
create function linkoteq_timesheet_private.prevent_approved_edit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_OP<>'INSERT' then
  if exists(select 1 from public.timesheet_manager_review_events where profile_id=old.user_id and period_start=date_trunc('month',old.work_date)::date and action='approve') then raise exception 'approved_timesheet_locked'; end if;
 end if;
 if TG_OP<>'DELETE' then
  if exists(select 1 from public.timesheet_manager_review_events where profile_id=new.user_id and period_start=date_trunc('month',new.work_date)::date and action='approve') then raise exception 'approved_timesheet_locked'; end if;
 end if;
 if TG_OP='DELETE' then return old; end if; return new;
end $$;
revoke all on function linkoteq_timesheet_private.prevent_approved_edit() from public,anon,authenticated;
create trigger lock_reviewed_timesheet before insert or update or delete on public.time_entries for each row execute function linkoteq_timesheet_private.prevent_approved_edit();
commit;
