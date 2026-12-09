begin;
create table public.payroll_time_approvals(
 id uuid primary key default gen_random_uuid(),
 profile_id uuid not null references public.profiles(id),
 period_start date not null check(extract(day from period_start)=1),
 source_snapshot jsonb not null,
 approved_entry_ids uuid[] not null,
 approved_minutes bigint not null check(approved_minutes>=0),
 approved_by uuid not null references auth.users(id),
 approved_at timestamptz not null default now(),
 unique(profile_id,period_start)
);
alter table public.payroll_time_approvals enable row level security;
revoke all on public.payroll_time_approvals from public,anon,authenticated;
grant select,insert,update,delete on public.payroll_time_approvals to service_role;
create function public.accounting_approve_monthly_time(p_actor uuid,p_profile uuid,p_start date,p_snapshot jsonb,p_selected uuid[])
returns uuid language plpgsql security invoker set search_path='' as $$
declare snapshot jsonb; total bigint; n int; v_id uuid; old public.payroll_time_approvals%rowtype;
begin
 if not exists(select 1 from public.accounting_role_grants where user_id=p_actor and role='owner') then raise exception 'owner_required'; end if;
 if p_profile is null or p_start is null or extract(day from p_start)<>1 or jsonb_typeof(p_snapshot) is distinct from 'array' or p_selected is null or cardinality(p_selected)>1000 or array_position(p_selected,null) is not null then raise exception 'invalid_approval'; end if;
 if not exists(select 1 from public.payroll_workers where profile_id=p_profile and active and classification_reviewed) then raise exception 'worker_not_configured'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'work_date',work_date,'duration_minutes',duration_minutes) order by work_date,id),'[]'::jsonb),count(*) into snapshot,n from public.time_entries where user_id=p_profile and work_date>=p_start and work_date<p_start+interval '1 month';
 if n>1000 or snapshot is distinct from p_snapshot then raise exception 'timesheet_changed'; end if;
 if exists(select 1 from public.time_entries where user_id=p_profile and work_date>=p_start and work_date<p_start+interval '1 month' and (duration_minutes is null or duration_minutes<0)) then raise exception 'invalid_time'; end if;
 if cardinality(p_selected)<>(select count(distinct x) from unnest(p_selected) x) or cardinality(p_selected)<>(select count(*) from public.time_entries where user_id=p_profile and work_date>=p_start and work_date<p_start+interval '1 month' and id=any(p_selected)) then raise exception 'invalid_selection'; end if;
 select coalesce(sum(duration_minutes),0) into total from public.time_entries where user_id=p_profile and work_date>=p_start and work_date<p_start+interval '1 month' and id=any(p_selected);
 select array(select x from unnest(p_selected) x order by x) into p_selected;
 insert into public.payroll_time_approvals(profile_id,period_start,source_snapshot,approved_entry_ids,approved_minutes,approved_by) values(p_profile,p_start,snapshot,p_selected,total,p_actor) on conflict(profile_id,period_start) do nothing returning id into v_id;
 if v_id is null then
  select * into strict old from public.payroll_time_approvals where profile_id=p_profile and period_start=p_start;
  if old.source_snapshot is distinct from snapshot or old.approved_entry_ids is distinct from p_selected then raise exception 'approval_revision_required'; end if;
  return old.id;
 end if;
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,'monthly_time_snapshot_approved','payroll_time_approval',v_id);
 return v_id;
end $$;
revoke all on function public.accounting_approve_monthly_time(uuid,uuid,date,jsonb,uuid[]) from public,anon,authenticated;
grant execute on function public.accounting_approve_monthly_time(uuid,uuid,date,jsonb,uuid[]) to service_role;
commit;
