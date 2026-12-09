-- Timesheet integration: private YTD storage; read-only rollout until PDOC and evidence acceptance.
-- Private append-only history of already documented payroll, not a payment API.
begin;
create schema if not exists linkoteq_payroll_private;
revoke all on schema linkoteq_payroll_private from public, anon, authenticated, service_role;
grant usage on schema linkoteq_payroll_private to service_role;
create table linkoteq_payroll_private.ytd_events (
 worker_id uuid not null references public.payroll_workers(id),
 tax_year integer not null check(tax_year between 2026 and 9999),
 sequence integer not null check(sequence>0),
 event_id uuid not null unique,
 request_key text not null check(length(request_key) between 1 and 150),
 event jsonb not null check(jsonb_typeof(event)='object'),
 recorded_by uuid not null references auth.users(id),
 recorded_at timestamptz not null default now(),
 primary key(worker_id,tax_year,sequence),
 unique(worker_id,tax_year,request_key)
);
alter table linkoteq_payroll_private.ytd_events enable row level security;
revoke all on linkoteq_payroll_private.ytd_events from public, anon, authenticated, service_role;

-- A private definer performs the transaction; public RPC is an invoker wrapper.
-- Actor is bound by the authenticated server; browser roles have no EXECUTE.
create function linkoteq_payroll_private.assert_owner_worker(p_actor uuid,p_worker uuid,p_year integer)
returns void language plpgsql security invoker set search_path = '' as $$
begin
 if p_actor is null or not exists(select 1 from public.accounting_role_grants g where g.user_id=p_actor and g.role='owner') then raise exception 'forbidden'; end if;
 if p_year is null or p_year not between 2026 and 9999 or not exists(select 1 from public.payroll_workers w where w.id=p_worker and w.classification_reviewed and w.employment_kind in ('full_time','part_time') and w.province_of_employment='ON') then raise exception 'invalid_worker_year'; end if;
end $$;

create function linkoteq_payroll_private.read_history(p_actor uuid,p_worker uuid,p_year integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
 perform linkoteq_payroll_private.assert_owner_worker(p_actor,p_worker,p_year);
 select coalesce(jsonb_agg(e.event order by e.sequence),'[]'::jsonb) into v from linkoteq_payroll_private.ytd_events e where e.worker_id=p_worker and e.tax_year=p_year;
 return v;
end $$;

-- The DB repeats validation; the client cannot supply a trusted version or overwrite history.
-- The row source is an external reviewed evidence hash, not automatic payroll issuance.
create function linkoteq_payroll_private.append_history(p_actor uuid,p_worker uuid,p_year integer,p_expected integer,p_event jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 v_existing jsonb; v_event jsonb; v_old jsonb; v_open jsonb; v_last jsonb;
 v_count integer; v_kind text; v_date date; v_period text; v_id uuid; v_key text; v_amount jsonb;
 v_field text; v_value numeric; v_totals jsonb := '{}'::jsonb; v_sign integer; v_n integer:=0;
 v_active jsonb := '[]'::jsonb; v_active_count integer;
 v_keys constant text[] := array['grossCents','pensionableCents','insurableCents','cppCents','cpp2Cents','eiCents','employerCppCents','employerCpp2Cents','employerEiCents','incomeTaxCents'];
begin
 perform linkoteq_payroll_private.assert_owner_worker(p_actor,p_worker,p_year);
 if p_expected is null or p_expected<0 or p_event is null or jsonb_typeof(p_event)<>'object' or octet_length(p_event::text)>8192 then raise exception 'invalid_event'; end if;
 -- Serialize all modifications for the same worker and tax year.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_worker::text||':'||p_year::text,0));
 v_key:=p_event->>'key'; v_id:=(p_event->>'id')::uuid;
 if v_key is null or length(v_key) not between 1 and 150 or v_id is null then raise exception 'invalid_event'; end if;
 select e.event into v_existing from linkoteq_payroll_private.ytd_events e where e.worker_id=p_worker and e.tax_year=p_year and e.request_key=v_key;
 if found then
  if (v_existing-'sequence') <> (p_event-'sequence') then raise exception 'idempotency_conflict'; end if;
  return jsonb_build_object('event',v_existing,'replayed',true);
 end if;
 select count(*) into v_count from linkoteq_payroll_private.ytd_events e where e.worker_id=p_worker and e.tax_year=p_year;
 if v_count<>p_expected then raise exception 'stale_ytd_version'; end if;
 if v_count>=512 then raise exception 'history_limit'; end if;
 v_event:=p_event||jsonb_build_object('sequence',v_count+1);
 -- Replay the immutable history plus the candidate while holding the lock.
 foreach v_field in array v_keys loop v_totals:=v_totals||jsonb_build_object(v_field,0); end loop;
 for v_old in
  select x.event from (select e.event,e.sequence from linkoteq_payroll_private.ytd_events e where e.worker_id=p_worker and e.tax_year=p_year union all select v_event,v_count+1) x order by x.sequence
 loop
  v_kind:=v_old->>'kind'; v_date:=(v_old->>'payDate')::date; v_period:=v_old->>'periodKey'; v_amount:=v_old->'amounts';
  if coalesce(v_old->>'workerId','')<>p_worker::text or coalesce(v_old->>'year','')<>p_year::text or v_date is null or extract(year from v_date)<>p_year
   or coalesce(v_old->>'sourceHash','') !~ '^[0-9a-f]{64}$' or coalesce(v_old->>'payCount','') !~ '^[0-9]{1,2}$'
   or v_amount is null or jsonb_typeof(v_amount)<>'object'
   or (select count(*) from jsonb_object_keys(v_amount))<>array_length(v_keys,1) then raise exception 'invalid_event'; end if;
  foreach v_field in array v_keys loop
   if jsonb_typeof(v_amount->v_field) is distinct from 'number' or coalesce(v_amount->>v_field,'') !~ '^[0-9]+$' then raise exception 'invalid_money'; end if;
   v_value:=(v_amount->>v_field)::numeric;
   if v_value<0 or v_value>100000000000 then raise exception 'invalid_money'; end if;
  end loop;
  if (v_amount->>'pensionableCents')::numeric>(v_amount->>'grossCents')::numeric or (v_amount->>'insurableCents')::numeric>(v_amount->>'grossCents')::numeric
   or (v_amount->>'cppCents')::numeric+(v_amount->>'cpp2Cents')::numeric+(v_amount->>'eiCents')::numeric+(v_amount->>'incomeTaxCents')::numeric>(v_amount->>'grossCents')::numeric
   or v_amount->>'employerCppCents'<>v_amount->>'cppCents' or v_amount->>'employerCpp2Cents'<>v_amount->>'cpp2Cents' then raise exception 'invalid_ledger_amounts'; end if;
  v_sign:=1;
  if v_kind='OPENING' then
   if v_open is not null or v_old->>'sequence'<>'1' or v_period is not null or v_old->>'reversalOf' is not null or (v_old->>'payCount')::integer>53 then raise exception 'invalid_opening'; end if;
   if (v_old->>'payCount')::integer=0 and exists(select 1 from jsonb_each_text(v_amount) as j(k,v) where v::numeric<>0) then raise exception 'invalid_opening'; end if;
   v_open:=v_old;
   if (v_old->>'payCount')::integer>0 then v_last:=v_old; end if;
  elsif v_kind='PAY' then
   if v_open is null or v_old->>'payCount'<>'1' or v_period is null or length(v_period) not between 1 and 150 or v_old->>'reversalOf' is not null or (v_last is not null and v_date<=(v_last->>'payDate')::date) or exists(select 1 from jsonb_array_elements(v_active) as e where e->>'periodKey'=v_period) then raise exception 'duplicate_or_out_of_order_pay'; end if;
   v_active:=v_active||jsonb_build_array(v_old);v_last:=v_old;
  elsif v_kind='REVERSAL' then
   v_active_count:=jsonb_array_length(v_active);
   if v_active_count=0 or v_last is null or v_last->>'kind'<>'PAY' or v_old->>'payCount'<>'1'
    or v_old->>'reversalOf' is distinct from v_last->>'id' or v_period is distinct from v_last->>'periodKey'
    or v_date<>(v_last->>'payDate')::date or v_amount<>v_last->'amounts' then raise exception 'invalid_reversal'; end if;
   v_active:=v_active-(v_active_count-1);v_sign:=-1;
   if jsonb_array_length(v_active)>0 then v_last:=v_active->(jsonb_array_length(v_active)-1);
   elsif (v_open->>'payCount')::integer>0 then v_last:=v_open;else v_last:=null;end if;
  else raise exception 'invalid_event_kind'; end if;
  v_n:=v_n+v_sign*(v_old->>'payCount')::integer;
  if v_n<0 or v_n>53 then raise exception 'invalid_ledger_pay_count'; end if;
  foreach v_field in array v_keys loop
   v_value:=(v_totals->>v_field)::numeric+v_sign*(v_amount->>v_field)::numeric;
   if v_value<0 or v_value>100000000000 then raise exception 'invalid_ledger_total'; end if;
   v_totals:=v_totals||jsonb_build_object(v_field,v_value);
  end loop;
 end loop;
 insert into linkoteq_payroll_private.ytd_events(worker_id,tax_year,sequence,event_id,request_key,event,recorded_by)
 values(p_worker,p_year,v_count+1,v_id,v_key,v_event,p_actor);
 return jsonb_build_object('event',v_event,'replayed',false);
end $$;
revoke all on all functions in schema linkoteq_payroll_private from public, anon, authenticated, service_role;
grant execute on function linkoteq_payroll_private.read_history(uuid,uuid,integer),linkoteq_payroll_private.append_history(uuid,uuid,integer,integer,jsonb) to service_role;

create function public.accounting_read_payroll_ytd(p_actor uuid,p_worker uuid,p_year integer)
returns jsonb language sql security invoker set search_path='' as $$
 select linkoteq_payroll_private.read_history(p_actor,p_worker,p_year);
$$;
create function public.accounting_append_payroll_ytd(p_actor uuid,p_worker uuid,p_year integer,p_expected integer,p_event jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select linkoteq_payroll_private.append_history(p_actor,p_worker,p_year,p_expected,p_event);
$$;
revoke all on function public.accounting_read_payroll_ytd(uuid,uuid,integer),public.accounting_append_payroll_ytd(uuid,uuid,integer,integer,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.accounting_read_payroll_ytd(uuid,uuid,integer),public.accounting_append_payroll_ytd(uuid,uuid,integer,integer,jsonb) to service_role;
-- The write capability remains disabled even for service_role during this rollout.
revoke execute on function public.accounting_append_payroll_ytd(uuid,uuid,integer,integer,jsonb) from service_role;
revoke execute on function linkoteq_payroll_private.append_history(uuid,uuid,integer,integer,jsonb) from service_role;
commit;
