begin;
create function public.accounting_set_initial_compensation(p_actor uuid,p_profile uuid,p_kind text,p_start date,p_basis text,p_amount bigint)
returns uuid language plpgsql security invoker set search_path='' as $$
declare w uuid;
begin
 if not exists(select 1 from public.accounting_role_grants where user_id=p_actor and role='owner') then raise exception 'owner_required'; end if;
 if p_profile is null or p_start is null or p_kind is null or p_kind not in ('full_time','part_time','contractor') or p_basis is null or p_basis not in ('annual_salary','hourly','contract_fee') or p_amount is null or p_amount<=0 or p_amount>100000000000 or (p_kind='contractor' and p_basis='annual_salary') or (p_kind<>'contractor' and p_basis='contract_fee') then raise exception 'invalid_compensation'; end if;
 insert into public.payroll_workers(profile_id,employment_kind,classification_reviewed,start_date) values(p_profile,p_kind,true,p_start) on conflict(profile_id) do nothing returning id into w;
 if w is null then raise exception 'worker_already_configured'; end if;
 insert into public.payroll_compensation_versions(worker_id,effective_from,basis,annual_salary_cents,hourly_rate_cents,contract_fee_cents) values(w,p_start,p_basis,case when p_basis='annual_salary' then p_amount end,case when p_basis='hourly' then p_amount end,case when p_basis='contract_fee' then p_amount end);
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,'initial_compensation_configured','payroll_worker',w);
 return w;
end $$;
revoke all on function public.accounting_set_initial_compensation(uuid,uuid,text,date,text,bigint) from public,anon,authenticated;
grant execute on function public.accounting_set_initial_compensation(uuid,uuid,text,date,text,bigint) to service_role;
commit;
