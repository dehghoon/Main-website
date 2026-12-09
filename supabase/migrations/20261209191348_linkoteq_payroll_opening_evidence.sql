-- Staged opening-only evidence import. No PAY or REVERSAL privileges are enabled.
begin;
create table linkoteq_payroll_private.opening_evidence (
 worker_id uuid not null references public.payroll_workers(id),
 tax_year integer not null check(tax_year in (2026,2027)),
 event_id uuid not null unique references linkoteq_payroll_private.ytd_events(event_id),
 object_path text not null unique,
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 source_reference text not null check(length(trim(source_reference)) between 3 and 200),
 reviewed_by uuid not null references auth.users(id),
 reviewed_at timestamptz not null default now(),
 primary key(worker_id,tax_year)
);
alter table linkoteq_payroll_private.opening_evidence enable row level security;
revoke all on linkoteq_payroll_private.opening_evidence from public,anon,authenticated,service_role;
create function linkoteq_payroll_private.import_opening(p_actor uuid,p_worker uuid,p_year integer,p_pay_date date,p_reference text,p_path text,p_event jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_existing linkoteq_payroll_private.opening_evidence%rowtype;
 v_out jsonb; v_hash text; v_last date; v_count integer; v_amount jsonb; v_expected_path text;
 v_cpp numeric; v_cpp2 numeric; v_ei numeric; v_employer_ei numeric; v_ympe numeric;
begin
 perform linkoteq_payroll_private.assert_owner_worker(p_actor,p_worker,p_year);
 if p_year not in (2026,2027) or p_pay_date is null or extract(year from p_pay_date)<>p_year or (p_year=2027 and p_pay_date>'2027-06-30') or make_date(p_year,1,1)>current_date then raise exception 'invalid_opening_date'; end if;
 if p_reference is null or length(trim(p_reference)) not between 3 and 200 or p_event is null or jsonb_typeof(p_event)<>'object'
 or p_event->>'kind' is distinct from 'OPENING' or p_event->>'key' is distinct from 'opening:'||p_year::text
 or p_event->>'workerId' is distinct from p_worker::text or p_event->>'year' is distinct from p_year::text
 or coalesce(p_event->>'payCount','') !~ '^[0-9]{1,2}$' then raise exception 'invalid_opening'; end if;
 v_hash:=p_event->>'sourceHash'; v_last:=(p_event->>'payDate')::date; v_count:=(p_event->>'payCount')::integer; v_amount:=p_event->'amounts';
 if v_hash is null or v_hash !~ '^[0-9a-f]{64}$' or v_last is null or extract(year from v_last)<>p_year or v_last>current_date or v_count>11 or (v_count=0 and v_last<>make_date(p_year,1,1)) or (v_count>0 and v_last>=p_pay_date) then raise exception 'invalid_opening'; end if;
 v_expected_path:='payroll-opening/'||p_worker::text||'/'||p_year::text||'/'||v_hash||'.pdf';
 if p_path is distinct from v_expected_path or not exists(select 1 from storage.objects o join storage.buckets b on b.id=o.bucket_id where o.bucket_id='linkoteq-accounting-receipts' and b.public=false and o.name=p_path) then raise exception 'opening_evidence_missing'; end if;
 -- Retain the same annual cap constraints as the regular engine.
 if p_year=2026 then v_cpp:=423045;v_cpp2:=41600;v_ei:=112307;v_employer_ei:=157230;v_ympe:=7460000;
 else v_cpp:=420900;v_cpp2:=42800;v_ei:=116112;v_employer_ei:=162557;v_ympe:=7670000;end if;
 if (v_amount->>'cppCents')::numeric>v_cpp or (v_amount->>'cpp2Cents')::numeric>v_cpp2 or (v_amount->>'eiCents')::numeric>v_ei or (v_amount->>'employerEiCents')::numeric>v_employer_ei or ((v_amount->>'pensionableCents')::numeric<=v_ympe and (v_amount->>'cpp2Cents')::numeric<>0) or ((v_amount->>'pensionableCents')::numeric=0 and (v_amount->>'cppCents')::numeric<>0) or ((v_amount->>'insurableCents')::numeric=0 and ((v_amount->>'eiCents')::numeric<>0 or (v_amount->>'employerEiCents')::numeric<>0)) then raise exception 'invalid_opening_caps'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_worker::text||':'||p_year::text,0));
 select * into v_existing from linkoteq_payroll_private.opening_evidence where worker_id=p_worker and tax_year=p_year;
 if found then
  if v_existing.object_path<>p_path or v_existing.sha256<>v_hash or v_existing.source_reference<>trim(p_reference) then raise exception 'opening_conflict'; end if;
  -- Replaying the original request cannot alter the stored event.
  v_out:=linkoteq_payroll_private.append_history(p_actor,p_worker,p_year,0,p_event);
  if v_out->>'replayed'<>'true' then raise exception 'opening_conflict'; end if;
  return v_out;
 end if;
 if exists(select 1 from linkoteq_payroll_private.ytd_events where worker_id=p_worker and tax_year=p_year) then raise exception 'opening_conflict'; end if;
 v_out:=linkoteq_payroll_private.append_history(p_actor,p_worker,p_year,0,p_event);
 if v_out->>'replayed'<>'false' then raise exception 'opening_conflict'; end if;
 insert into linkoteq_payroll_private.opening_evidence(worker_id,tax_year,event_id,object_path,sha256,source_reference,reviewed_by) values(p_worker,p_year,(v_out->'event'->>'id')::uuid,p_path,v_hash,trim(p_reference),p_actor);
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,'payroll_opening_owner_attested','payroll_ytd_opening',(v_out->'event'->>'id')::uuid);
 return v_out;
end $$;
revoke all on function linkoteq_payroll_private.import_opening(uuid,uuid,integer,date,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function linkoteq_payroll_private.import_opening(uuid,uuid,integer,date,text,text,jsonb) to service_role;
create function public.accounting_import_payroll_opening(p_actor uuid,p_worker uuid,p_year integer,p_pay_date date,p_reference text,p_path text,p_event jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select linkoteq_payroll_private.import_opening(p_actor,p_worker,p_year,p_pay_date,p_reference,p_path,p_event);
$$;
revoke all on function public.accounting_import_payroll_opening(uuid,uuid,integer,date,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.accounting_import_payroll_opening(uuid,uuid,integer,date,text,text,jsonb) to service_role;
commit;
