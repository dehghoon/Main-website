begin;
create function public.accounting_save_wave_mapping(p_actor uuid,p_account uuid,p_business text,p_wave_account text)
returns void language plpgsql security invoker set search_path='' as $$
declare existing text; inserted integer;
begin
 if not exists(select 1 from public.accounting_role_grants where user_id=p_actor and role='owner') then raise exception 'owner_required'; end if;
 if p_business is null or length(trim(p_business)) not between 1 and 300 or p_wave_account is null or length(trim(p_wave_account)) not between 1 and 300 then raise exception 'invalid_account'; end if;
 if not exists(select 1 from public.accounting_accounts where id=p_account and is_active and is_postable) then raise exception 'invalid_account'; end if;
 insert into public.accounting_wave_mappings(account_id,wave_business_id,wave_account_id,verified_at) values(p_account,p_business,p_wave_account,now()) on conflict do nothing;
 get diagnostics inserted=row_count;
 if inserted=0 then
  select wave_account_id into existing from public.accounting_wave_mappings where account_id=p_account and wave_business_id=p_business;
  if existing is distinct from p_wave_account then raise exception 'mapping_conflict'; end if;
 else
  insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,'wave_mapping_created','accounting_account',p_account);
 end if;
end $$;
revoke all on function public.accounting_save_wave_mapping(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.accounting_save_wave_mapping(uuid,uuid,text,text) to service_role;
commit;
