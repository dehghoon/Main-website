-- Staged only: never apply to production before isolated acceptance.
begin;
alter table public.accounting_wave_mappings drop constraint accounting_wave_mappings_wave_business_id_wave_account_id_key;
alter table public.accounting_wave_mappings add column consolidation_reason text;
create index accounting_wave_mappings_remote_idx on public.accounting_wave_mappings(wave_business_id,wave_account_id);
-- Direct browser writes remain denied. Serialize all owner mappings so concurrent
-- claims cannot bypass class checks or overwrite an existing local mapping.
create function public.accounting_confirm_wave_mapping(p_actor uuid,p_account uuid,p_wave_account text,p_consolidate boolean,p_reason text)
returns text language plpgsql security invoker set search_path=pg_catalog,public as $$
declare
 b constant text := 'QnVzaW5lc3M6OTZkMzliYjYtNTQ1OC00YTA2LWIyNWYtNWFmOTdiYzAxM2M5';
 a public.accounting_accounts%rowtype;
 old_remote text;
begin
 if not exists(select 1 from public.accounting_role_grants where user_id=p_actor and role='owner') then raise exception 'forbidden'; end if;
 if p_wave_account is null or length(p_wave_account) not between 1 and 256 then raise exception 'invalid_mapping'; end if;
 perform pg_advisory_xact_lock(hashtextextended('linkoteq_wave_mapping_v2',0));
 select * into a from public.accounting_accounts where id=p_account and is_active and is_postable;
 if not found then raise exception 'local_account_not_verified'; end if;
 select wave_account_id into old_remote from public.accounting_wave_mappings where account_id=p_account and wave_business_id=b;
 if found then
  if old_remote=p_wave_account then return 'mapped'; end if;
  raise exception 'mapping_conflict';
 end if;
 if exists(select 1 from public.accounting_wave_mappings where wave_business_id=b and wave_account_id=p_wave_account) then
  if p_consolidate is distinct from true or length(trim(coalesce(p_reason,''))) not between 10 and 500 then raise exception 'consolidation_confirmation_required'; end if;
  if a.account_class not in ('revenue','expense') or exists(
   select 1 from public.accounting_wave_mappings m join public.accounting_accounts x on x.id=m.account_id
   where m.wave_business_id=b and m.wave_account_id=p_wave_account
   and (not x.is_active or not x.is_postable or x.account_class<>a.account_class or x.account_group<>a.account_group or x.normal_balance<>a.normal_balance or x.currency is distinct from a.currency)
  ) then raise exception 'incompatible_consolidation'; end if;
 else
  p_reason:=null;
 end if;
 insert into public.accounting_wave_mappings(account_id,wave_business_id,wave_account_id,verified_at,consolidation_reason)
 values(p_account,b,p_wave_account,now(),nullif(trim(p_reason),''));
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id)
 values(p_actor,'wave_mapping_confirmed','accounting_account',p_account);
 return 'mapped';
end $$;
revoke all on function public.accounting_confirm_wave_mapping(uuid,uuid,text,boolean,text) from public,anon,authenticated;
grant execute on function public.accounting_confirm_wave_mapping(uuid,uuid,text,boolean,text) to service_role;
-- The API uses only the checked RPC for mapping mutations.
revoke insert,update,delete on public.accounting_wave_mappings from service_role;
-- SECURITY INVOKER needs insert permission for the RPC, so grant INSERT only.
-- The service credential is trusted server-side; browser roles still have none.
grant insert on public.accounting_wave_mappings to service_role;
commit;
