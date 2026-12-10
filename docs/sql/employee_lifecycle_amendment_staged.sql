begin;
create table public.employee_lifecycle(
 profile_id uuid primary key references public.profiles(id),
 state text not null check(state in ('stopped','rejected')),
 actor_id uuid not null references auth.users(id),
 reason text not null check(length(trim(reason)) between 3 and 500),
 changed_at timestamptz not null default now()
);
alter table public.employee_lifecycle enable row level security;
revoke all on public.employee_lifecycle from public,anon,authenticated,service_role;
grant select on public.employee_lifecycle to service_role;
create table linkoteq_timesheet_private.contract_amendments(
 id uuid primary key default gen_random_uuid(),
 worker_id uuid not null references public.payroll_workers(id),
 previous_record jsonb not null,
 new_version_id uuid not null,
 reason text not null,
 actor_id uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
alter table linkoteq_timesheet_private.contract_amendments enable row level security;
revoke all on linkoteq_timesheet_private.contract_amendments from public,anon,authenticated,service_role;
create function linkoteq_timesheet_private.assert_lifecycle_owner(p_actor uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from auth.users u join public.accounting_role_grants g on g.user_id=u.id and g.role='owner' where u.id=p_actor and lower(u.email)='dehghani.pmp@gmail.com' and u.email_confirmed_at is not null) then raise exception 'owner_required';end if;
end $$;
create function linkoteq_timesheet_private.amend_contract(p_actor uuid,p_profile uuid,p_version uuid,p_start date,p_basis text,p_amount bigint,p_reason text) returns uuid language plpgsql security definer set search_path='' as $$
declare w public.payroll_workers%rowtype;c public.payroll_compensation_versions%rowtype;v_id uuid;
begin
 perform linkoteq_timesheet_private.assert_lifecycle_owner(p_actor);
 if p_profile is null or p_version is null or p_start is null or p_basis is null or p_basis not in ('annual_salary','hourly','contract_fee') or p_amount is null or p_amount<=0 or p_amount>100000000000 or p_reason is null or length(trim(p_reason)) not between 3 and 500 then raise exception 'invalid_amendment';end if;
 perform pg_advisory_xact_lock(hashtextextended('employee-lifecycle:'||p_profile::text,0));
 if exists(select 1 from public.employee_lifecycle where profile_id=p_profile) then raise exception 'employee_inactive';end if;
 select * into w from public.payroll_workers where profile_id=p_profile for update;
 if not found or not w.active or (w.employment_kind='contractor' and p_basis='annual_salary') or (w.employment_kind<>'contractor' and p_basis='contract_fee') then raise exception 'invalid_amendment';end if;
 perform pg_advisory_xact_lock(hashtextextended('regular-operation:'||w.id::text,0));
 select * into c from public.payroll_compensation_versions where worker_id=w.id and effective_to is null for update;
 if not found or c.id<>p_version or p_start<c.effective_from or (p_start<>c.effective_from and extract(day from p_start)<>1) then raise exception 'stale_or_invalid_contract';end if;
 if exists(select 1 from linkoteq_payroll_private.regular_operations where worker_id=w.id and period_key>=to_char(p_start,'YYYY-MM')) or exists(select 1 from public.payroll_items where worker_id=w.id) or exists(select 1 from linkoteq_payroll_private.ytd_events where worker_id=w.id and event->>'kind'='PAY' and (event->>'periodKey'>=to_char(p_start,'YYYY-MM') or event->>'periodKey' is null)) then raise exception 'payroll_history_review_required';end if;
 if p_start=c.effective_from then
  update public.payroll_compensation_versions set basis=p_basis,annual_salary_cents=case when p_basis='annual_salary' then p_amount end,hourly_rate_cents=case when p_basis='hourly' then p_amount end,contract_fee_cents=case when p_basis='contract_fee' then p_amount end where id=c.id returning id into v_id;
 else
  update public.payroll_compensation_versions set effective_to=p_start-1 where id=c.id;
  insert into public.payroll_compensation_versions(worker_id,effective_from,basis,annual_salary_cents,hourly_rate_cents,contract_fee_cents,standard_weekly_minutes) values(w.id,p_start,p_basis,case when p_basis='annual_salary' then p_amount end,case when p_basis='hourly' then p_amount end,case when p_basis='contract_fee' then p_amount end,c.standard_weekly_minutes) returning id into v_id;
 end if;
 insert into linkoteq_timesheet_private.contract_amendments(worker_id,previous_record,new_version_id,reason,actor_id) values(w.id,to_jsonb(c),v_id,trim(p_reason),p_actor);
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,'employee_contract_amended','payroll_worker',w.id);
 return v_id;
end $$;
create function linkoteq_timesheet_private.is_inactive(p_profile uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.employee_lifecycle where profile_id=p_profile)$$;
revoke all on function linkoteq_timesheet_private.is_inactive(uuid) from public,anon,authenticated,service_role;
grant execute on function linkoteq_timesheet_private.is_inactive(uuid) to authenticated;
-- Existing access tokens cannot read or mutate Timesheet even before expiry.
create policy stopped_employee_timesheet_deny on public.time_entries as restrictive for all to authenticated using(not linkoteq_timesheet_private.is_inactive((select auth.uid()))) with check(not linkoteq_timesheet_private.is_inactive((select auth.uid())));
create policy stopped_employee_profiles_deny on public.profiles as restrictive for all to authenticated using(not linkoteq_timesheet_private.is_inactive((select auth.uid()))) with check(not linkoteq_timesheet_private.is_inactive((select auth.uid())));
create function linkoteq_timesheet_private.prevent_inactive_profile_role() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.role<>'member' and linkoteq_timesheet_private.is_inactive(new.id) then raise exception 'employee_inactive';end if;return new;
end $$;
create trigger prevent_inactive_role before update of role on public.profiles for each row execute function linkoteq_timesheet_private.prevent_inactive_profile_role();
revoke all on function linkoteq_timesheet_private.prevent_inactive_profile_role() from public,anon,authenticated,service_role;
create function linkoteq_timesheet_private.prevent_inactive_grant() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if linkoteq_timesheet_private.is_inactive(new.user_id) then raise exception 'employee_inactive';end if;return new;
end $$;
create trigger prevent_inactive_platform_grants before insert or update on public.platform_employee_permissions for each row execute function linkoteq_timesheet_private.prevent_inactive_grant();
create trigger prevent_inactive_scoped_grants before insert or update on public.command_center_employee_grants for each row execute function linkoteq_timesheet_private.prevent_inactive_grant();
create trigger prevent_inactive_labeling_grants before insert or update on public.structural_labeling_permissions for each row execute function linkoteq_timesheet_private.prevent_inactive_grant();
create function linkoteq_timesheet_private.change_employee_state(p_actor uuid,p_profile uuid,p_action text,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare w uuid;v_state text;v_deleted bigint:=0;v_email text;v_drafts uuid[];
begin
 perform linkoteq_timesheet_private.assert_lifecycle_owner(p_actor);
 if p_profile is null or p_profile=p_actor or p_action is null or p_action not in ('stop','reject') or p_reason is null or length(trim(p_reason)) not between 3 and 500 then raise exception 'invalid_employee_action';end if;
 perform pg_advisory_xact_lock(hashtextextended('employee-lifecycle:'||p_profile::text,0));
 select lower(email) into v_email from auth.users where id=p_profile for update;
 if not found or v_email='dehghani.pmp@gmail.com' or exists(select 1 from public.accounting_role_grants where user_id=p_profile) or not exists(select 1 from public.profiles where id=p_profile) then raise exception 'protected_account';end if;
 select state into v_state from public.employee_lifecycle where profile_id=p_profile for update;
 if v_state='rejected' and p_action='stop' then raise exception 'employee_already_rejected';end if;
 if (v_state='rejected' and p_action='reject') or (v_state='stopped' and p_action='stop') then return jsonb_build_object('state',v_state,'deletedEntries',0,'replayed',true);end if;
 lock table public.time_entries in share row exclusive mode;
 select id into w from public.payroll_workers where profile_id=p_profile for update;
 if v_state is null and w is null and not exists(select 1 from public.employee_access_requests where user_id=p_profile) and not exists(select 1 from public.platform_employee_permissions where user_id=p_profile) and not exists(select 1 from public.command_center_employee_grants where user_id=p_profile) and not exists(select 1 from public.profiles where id=p_profile and role in ('manager','admin')) and not exists(select 1 from public.time_entries where user_id=p_profile) then raise exception 'not_employee_account';end if;
 if w is not null then perform pg_advisory_xact_lock(hashtextextended('regular-operation:'||w::text,0));end if;
 if p_action='reject' then
  -- No automatic erasure of actual wage records or any linked accounting evidence.
  if w is not null and (exists(select 1 from linkoteq_payroll_private.ytd_events where worker_id=w) or exists(select 1 from linkoteq_payroll_private.regular_operations where worker_id=w) or exists(select 1 from public.payroll_items where worker_id=w)) then raise exception 'financial_history_review_required';end if;
  if exists(select 1 from public.employee_payroll_settings where manager_id=p_profile and profile_id<>p_profile) then raise exception 'reassign_managed_employees_first';end if;
  -- Legacy manual payroll drafts use a deterministic profile/month request key.
  -- Only delete exact, unposted, unattached journal drafts, not name matches.
  select coalesce(array_agg(d.id),'{}'::uuid[]) into v_drafts
  from public.accounting_documents d
  where d.idempotency_key in(
   select substr(h,1,8)||'-'||substr(h,9,4)||'-4'||substr(h,14,3)||'-8'||substr(h,18,3)||'-'||substr(h,21,12)
   from (select encode(sha256(convert_to('linkoteq-payroll-draft-v1:'||p_profile::text||':'||to_char(period_start,'YYYY-MM'),'UTF8')),'hex') h from public.payroll_time_approvals where profile_id=p_profile) k
  );
  if exists(select 1 from public.accounting_documents where id=any(v_drafts) and (status<>'draft' or document_type<>'journal')) or exists(select 1 from public.accounting_attachments where document_id=any(v_drafts)) then raise exception 'financial_history_review_required';end if;
  delete from public.accounting_lines where document_id=any(v_drafts);
  delete from public.accounting_documents where id=any(v_drafts);
  delete from public.timesheet_manager_review_events where profile_id=p_profile;
  delete from linkoteq_timesheet_private.legacy_approval_archive where approval_id in(select id from public.payroll_time_approvals where profile_id=p_profile);
  delete from public.payroll_time_approvals where profile_id=p_profile;
  delete from public.time_entries where user_id=p_profile;get diagnostics v_deleted=row_count;
  delete from public.employee_payroll_settings where profile_id=p_profile;
  if w is not null then
   delete from linkoteq_timesheet_private.contract_amendments where worker_id=w;
   delete from public.payroll_compensation_versions where worker_id=w;
   delete from public.payroll_workers where id=w;
  end if;
 end if;
 insert into public.employee_lifecycle(profile_id,state,actor_id,reason) values(p_profile,case when p_action='stop' then 'stopped' else 'rejected' end,p_actor,trim(p_reason)) on conflict(profile_id) do update set state=excluded.state,actor_id=excluded.actor_id,reason=excluded.reason,changed_at=now();
 delete from public.platform_employee_permissions where user_id=p_profile;
 delete from public.command_center_employee_grants where user_id=p_profile;
 delete from public.structural_labeling_permissions where user_id=p_profile;
 update public.profiles set role='member' where id=p_profile;
 update public.employee_access_requests set status='rejected',reviewed_at=now(),reviewed_by=p_actor,review_note=trim(p_reason) where user_id=p_profile and status in ('pending','approved');
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,'employee_'||p_action,'profile',p_profile);
 return jsonb_build_object('state',case when p_action='stop' then 'stopped' else 'rejected' end,'deletedEntries',v_deleted,'replayed',false);
end $$;
create function public.accounting_amend_contract(p_actor uuid,p_profile uuid,p_version uuid,p_start date,p_basis text,p_amount bigint,p_reason text) returns uuid language sql security invoker set search_path='' as $$select linkoteq_timesheet_private.amend_contract(p_actor,p_profile,p_version,p_start,p_basis,p_amount,p_reason)$$;
create function public.accounting_employee_lifecycle(p_actor uuid,p_profile uuid,p_action text,p_reason text) returns jsonb language sql security invoker set search_path='' as $$select linkoteq_timesheet_private.change_employee_state(p_actor,p_profile,p_action,p_reason)$$;
grant usage on schema linkoteq_timesheet_private to service_role;
revoke all on function linkoteq_timesheet_private.assert_lifecycle_owner(uuid),linkoteq_timesheet_private.amend_contract(uuid,uuid,uuid,date,text,bigint,text),linkoteq_timesheet_private.change_employee_state(uuid,uuid,text,text),linkoteq_timesheet_private.prevent_inactive_grant(),public.accounting_amend_contract(uuid,uuid,uuid,date,text,bigint,text),public.accounting_employee_lifecycle(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function linkoteq_timesheet_private.amend_contract(uuid,uuid,uuid,date,text,bigint,text),linkoteq_timesheet_private.change_employee_state(uuid,uuid,text,text),public.accounting_amend_contract(uuid,uuid,uuid,date,text,bigint,text),public.accounting_employee_lifecycle(uuid,uuid,text,text) to service_role;
-- A definer RPC bypasses table RLS: independently deny inactive viewers.
create or replace function linkoteq_timesheet_private.read_reviews() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('profileId',r.profile_id,'month',to_char(r.period_start,'YYYY-MM'),'action',r.action,'comment',r.comment,'reviewer',p.full_name,'date',r.created_at,'snapshot',r.source_snapshot) order by r.created_at,r.id),'[]'::jsonb)
 from public.timesheet_manager_review_events r join public.profiles p on p.id=r.actor_id
 where auth.uid() is not null and not linkoteq_timesheet_private.is_inactive(auth.uid()) and (r.profile_id=auth.uid() or linkoteq_timesheet_private.can_review(r.profile_id))
$$;
revoke all on function linkoteq_timesheet_private.read_reviews() from public,anon,authenticated,service_role;
grant execute on function linkoteq_timesheet_private.read_reviews() to authenticated;
create function linkoteq_timesheet_private.prevent_inactive_setup() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if linkoteq_timesheet_private.is_inactive(new.profile_id) then raise exception 'employee_inactive';end if;return new;
end $$;
revoke all on function linkoteq_timesheet_private.prevent_inactive_setup() from public,anon,authenticated,service_role;
create trigger prevent_inactive_worker before insert on public.payroll_workers for each row execute function linkoteq_timesheet_private.prevent_inactive_setup();
create trigger prevent_inactive_payroll_settings before insert or update on public.employee_payroll_settings for each row execute function linkoteq_timesheet_private.prevent_inactive_setup();
create trigger prevent_inactive_access_request before insert on public.employee_access_requests for each row execute function linkoteq_timesheet_private.prevent_inactive_grant();
commit;
