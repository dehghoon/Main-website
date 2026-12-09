begin;
alter table public.accounting_documents add column draft_request jsonb;
create function public.accounting_save_journal_draft(p_actor uuid,p_key uuid,p_date date,p_description text,p_lines jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_id uuid; v_request jsonb; v_existing jsonb; v_count integer; v_debit numeric; v_credit numeric;
begin
 if not exists(select 1 from public.accounting_role_grants g join auth.users u on u.id=g.user_id where g.user_id=p_actor and g.role='owner' and u.email_confirmed_at is not null) then raise exception 'owner_required'; end if;
 if p_key is null or p_date is null or p_description is null or length(trim(p_description)) not between 1 and 500 or jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'invalid_draft'; end if;
 if jsonb_array_length(p_lines) not between 2 and 100 then raise exception 'invalid_line_count'; end if;
 if exists(select 1 from public.accounting_periods where p_date between start_date and end_date and status<>'open') then raise exception 'period_locked'; end if;
 if exists(select 1 from jsonb_to_recordset(p_lines) as x(code text,debit bigint,credit bigint)
 left join public.accounting_accounts a on a.code=x.code
 where a.id is null or not a.is_active or not a.is_postable or (a.currency is not null and a.currency<>'CAD') or x.debit is null or x.credit is null or x.debit<0 or x.credit<0 or x.debit>1000000000000 or x.credit>1000000000000 or ((x.debit>0)=(x.credit>0))) then raise exception 'invalid_line'; end if;
 select count(*),sum(x.debit),sum(x.credit) into v_count,v_debit,v_credit from jsonb_to_recordset(p_lines) as x(code text,debit bigint,credit bigint);
 if v_count<2 or v_debit<=0 or v_debit<>v_credit then raise exception 'unbalanced_draft'; end if;
 v_request:=jsonb_build_object('actor',p_actor,'date',p_date,'description',trim(p_description),'lines',p_lines);
 insert into public.accounting_documents(document_type,document_date,currency,description,idempotency_key,created_by,draft_request)
 values('journal',p_date,'CAD',trim(p_description),p_key::text,p_actor,v_request)
 on conflict(idempotency_key) do nothing returning id into v_id;
 if v_id is null then
  select id,draft_request into v_id,v_existing from public.accounting_documents where idempotency_key=p_key::text;
  if v_existing is distinct from v_request then raise exception 'idempotency_conflict'; end if;
  return v_id;
 end if;
 insert into public.accounting_lines(document_id,line_number,account_id,debit_cents,credit_cents)
 select v_id,x.ordinality::integer,a.id,(x.value->>'debit')::bigint,(x.value->>'credit')::bigint
 from jsonb_array_elements(p_lines) with ordinality x(value,ordinality)
 join public.accounting_accounts a on a.code=x.value->>'code';
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,'draft_created','accounting_document',v_id);
 return v_id;
end $$;
revoke all on function public.accounting_save_journal_draft(uuid,uuid,date,text,jsonb) from public,anon,authenticated;
grant execute on function public.accounting_save_journal_draft(uuid,uuid,date,text,jsonb) to service_role;
commit;
