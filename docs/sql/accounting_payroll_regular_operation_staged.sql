-- Guarded ordinary payroll: prepare an unpaid draft; separately record owner-confirmed manual payment.
begin;
create table linkoteq_payroll_private.regular_operations (
 worker_id uuid not null references public.payroll_workers(id),
 period_key text not null check(period_key ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 tax_year integer not null check(tax_year in (2026,2027)),
 event_id uuid not null unique,
 pay_date date not null,
 history_version integer not null check(history_version>0),
 event jsonb not null,
 journal_id uuid not null unique references public.accounting_documents(id),
 pdoc_review jsonb,
 prepared_by uuid not null references auth.users(id),
 prepared_at timestamptz not null default now(),
 paid_by uuid references auth.users(id),
 paid_at timestamptz,
 payment_reference text,
 primary key(worker_id,period_key),
 check((paid_at is null and paid_by is null and payment_reference is null) or (paid_at is not null and paid_by is not null and length(trim(payment_reference)) between 3 and 200))
);
create unique index regular_operations_one_unpaid on linkoteq_payroll_private.regular_operations(worker_id) where paid_at is null;
alter table linkoteq_payroll_private.regular_operations enable row level security;
revoke all on linkoteq_payroll_private.regular_operations from public,anon,authenticated,service_role;
create function linkoteq_payroll_private.prepare_regular(p_actor uuid,p_worker uuid,p_year integer,p_expected integer,p_event jsonb,p_pdoc jsonb,p_journal_key uuid,p_description text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v linkoteq_payroll_private.regular_operations%rowtype; a jsonb; k text; n integer; v_count integer; v_paid integer; v_date date; v_period text; v_id uuid; v_journal uuid; v_lines jsonb; v_net bigint; v_gross bigint; v_cpp bigint; v_cpp2 bigint; v_ei bigint; v_ecpp bigint; v_ecpp2 bigint; v_eei bigint; v_tax bigint; v_prior jsonb; v_prior_count integer; v_cpp_cap bigint; v_cpp2_cap bigint; v_ei_cap bigint; v_eei_cap bigint; v_ympe bigint;
begin
 perform linkoteq_payroll_private.assert_owner_worker(p_actor,p_worker,p_year);
 if p_year not in (2026,2027) or p_expected is null or p_expected<1 or p_event is null or jsonb_typeof(p_event)<>'object' or p_event->>'kind' is distinct from 'PAY' or p_event->>'workerId' is distinct from p_worker::text or p_event->>'year' is distinct from p_year::text or p_event->>'payCount' is distinct from '1' or p_event->>'reversalOf' is not null then raise exception 'invalid_regular_event';end if;
 v_period:=p_event->>'periodKey';v_date:=(p_event->>'payDate')::date;v_id:=(p_event->>'id')::uuid;a:=p_event->'amounts';
 if v_id is null or v_period is null or v_period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or v_date is null or extract(year from v_date)<>p_year or v_date<(v_period||'-01')::date or (p_year=2027 and v_date>'2027-06-30') or p_event->>'key' is distinct from 'regular-pay:'||v_period or coalesce(p_event->>'sourceHash','') !~ '^[0-9a-f]{64}$' or jsonb_typeof(a) is distinct from 'object' or (select count(*) from jsonb_object_keys(a))<>10 then raise exception 'invalid_regular_event';end if;
 foreach k in array array['grossCents','pensionableCents','insurableCents','cppCents','cpp2Cents','eiCents','employerCppCents','employerCpp2Cents','employerEiCents','incomeTaxCents'] loop
  if jsonb_typeof(a->k) is distinct from 'number' or coalesce(a->>k,'') !~ '^[0-9]+$' or (a->>k)::numeric>100000000000 then raise exception 'invalid_regular_amount';end if;
 end loop;
 v_gross:=(a->>'grossCents')::bigint;v_cpp:=(a->>'cppCents')::bigint;v_cpp2:=(a->>'cpp2Cents')::bigint;v_ei:=(a->>'eiCents')::bigint;v_ecpp:=(a->>'employerCppCents')::bigint;v_ecpp2:=(a->>'employerCpp2Cents')::bigint;v_eei:=(a->>'employerEiCents')::bigint;v_tax:=(a->>'incomeTaxCents')::bigint;
 v_net:=v_gross-v_cpp-v_cpp2-v_ei-v_tax;
 if v_gross<=0 or v_net<0 or v_cpp<>v_ecpp or v_cpp2<>v_ecpp2 or (a->>'pensionableCents')::bigint<>v_gross or (a->>'insurableCents')::bigint<>v_gross then raise exception 'invalid_regular_amount';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('regular-operation:'||p_worker::text,0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_worker::text||':'||p_year::text,0));
 select * into v from linkoteq_payroll_private.regular_operations where worker_id=p_worker and period_key=v_period;
 if found then
  if v.event<>p_event or v.history_version<>p_expected or v.pdoc_review is distinct from p_pdoc then raise exception 'regular_operation_conflict';end if;
  return jsonb_build_object('journalId',v.journal_id,'eventId',v.event_id,'paid',v.paid_at is not null,'replayed',true);
 end if;
 if exists(select 1 from linkoteq_payroll_private.regular_operations where worker_id=p_worker and paid_at is null) then raise exception 'previous_pay_unconfirmed';end if;
 select count(*) into v_count from linkoteq_payroll_private.ytd_events where worker_id=p_worker and tax_year=p_year;
 if v_count<>p_expected then raise exception 'stale_ytd_version';end if;
 if not exists(select 1 from linkoteq_payroll_private.opening_evidence where worker_id=p_worker and tax_year=p_year) then raise exception 'payroll_opening_required';end if;
 if exists(select 1 from linkoteq_payroll_private.ytd_events where worker_id=p_worker and tax_year=p_year and (event->>'kind'='PAY' and event->>'periodKey'=v_period or event->>'kind' in ('PAY','OPENING') and (event->>'payCount')::integer>0 and (event->>'payDate')::date>=v_date)) then raise exception 'duplicate_or_out_of_order_pay';end if;
 -- Recheck annual contribution limits and monthly count under the same lock.
 select coalesce(sum((event->>'payCount')::integer),0)::integer,
 jsonb_build_object('cpp',coalesce(sum((event->'amounts'->>'cppCents')::bigint),0),'cpp2',coalesce(sum((event->'amounts'->>'cpp2Cents')::bigint),0),'ei',coalesce(sum((event->'amounts'->>'eiCents')::bigint),0),'eei',coalesce(sum((event->'amounts'->>'employerEiCents')::bigint),0),'pensionable',coalesce(sum((event->'amounts'->>'pensionableCents')::bigint),0))
 into v_prior_count,v_prior from linkoteq_payroll_private.ytd_events where worker_id=p_worker and tax_year=p_year;
 if exists(select 1 from linkoteq_payroll_private.ytd_events where worker_id=p_worker and tax_year=p_year and event->>'kind' not in ('OPENING','PAY')) then raise exception 'history_correction_review_required';end if;
 if p_year=2026 then v_cpp_cap:=423045;v_cpp2_cap:=41600;v_ei_cap:=112307;v_eei_cap:=157230;v_ympe:=7460000;
 else v_cpp_cap:=420900;v_cpp2_cap:=42800;v_ei_cap:=116112;v_eei_cap:=162557;v_ympe:=7670000;end if;
 if v_prior_count>=12 or (v_prior->>'cpp')::bigint+v_cpp>v_cpp_cap or (v_prior->>'cpp2')::bigint+v_cpp2>v_cpp2_cap or (v_prior->>'ei')::bigint+v_ei>v_ei_cap or (v_prior->>'eei')::bigint+v_eei>v_eei_cap or (v_cpp2>0 and (v_prior->>'pensionable')::bigint+v_gross<=v_ympe) then raise exception 'regular_annual_limit';end if;
 select count(*) into v_paid from linkoteq_payroll_private.regular_operations where worker_id=p_worker and tax_year=p_year and paid_at is not null;
 if v_paid<3 or p_pdoc is not null then
  if p_pdoc is null or p_pdoc->'reviewed' is distinct from 'true'::jsonb or coalesce(length(trim(p_pdoc->>'reference')),0) not between 3 and 200 or jsonb_typeof(p_pdoc->'amounts') is distinct from 'object' or (select count(*) from jsonb_object_keys(p_pdoc->'amounts'))<>7 then raise exception 'pdoc_comparison_required';end if;
  foreach k in array array['cppCents','cpp2Cents','eiCents','employerCppCents','employerCpp2Cents','employerEiCents','incomeTaxCents'] loop
   if p_pdoc->'amounts'->k is distinct from a->k then raise exception 'pdoc_amount_mismatch';end if;
  end loop;
 end if;
 -- The database constructs balanced lines; do not accept caller-supplied account codes.
 select jsonb_agg(jsonb_build_object('code',code,'debit',debit,'credit',credit) order by ord) into v_lines from
 (values (1,'6010',v_gross,0::bigint),(2,'6020',v_ecpp+v_ecpp2,0),(3,'6030',v_eei,0),(4,'2100',0,v_net),(5,'2110',0,v_cpp+v_ecpp),(6,'2120',0,v_cpp2+v_ecpp2),(7,'2130',0,v_ei+v_eei),(8,'2140',0,v_tax)) t(ord,code,debit,credit) where debit+credit>0;
 v_journal:=public.accounting_save_journal_draft(p_actor,p_journal_key,v_date,p_description,v_lines);
 insert into linkoteq_payroll_private.regular_operations(worker_id,period_key,tax_year,event_id,pay_date,history_version,event,journal_id,pdoc_review,prepared_by) values(p_worker,v_period,p_year,v_id,v_date,p_expected,p_event,v_journal,p_pdoc,p_actor);
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,'regular_payroll_prepared_unpaid','payroll_operation',v_id);
 return jsonb_build_object('journalId',v_journal,'eventId',v_id,'paid',false,'replayed',false);
end $$;
create function linkoteq_payroll_private.regular_status(p_actor uuid,p_worker uuid,p_period text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v linkoteq_payroll_private.regular_operations%rowtype;
begin
 perform linkoteq_payroll_private.assert_owner_worker(p_actor,p_worker,2026);
 select * into v from linkoteq_payroll_private.regular_operations where worker_id=p_worker and period_key=p_period;
 if not found then return null;end if;
 return jsonb_build_object('eventId',v.event_id,'journalId',v.journal_id,'event',v.event,'paid',v.paid_at is not null,'pdocReviewed',v.pdoc_review is not null);
end $$;
create function linkoteq_payroll_private.record_regular_paid(p_actor uuid,p_worker uuid,p_period text,p_event_id uuid,p_actual_date date,p_net bigint,p_reference text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v linkoteq_payroll_private.regular_operations%rowtype;a jsonb;v_out jsonb;v_net bigint;
begin
 perform linkoteq_payroll_private.assert_owner_worker(p_actor,p_worker,2026);
 if p_actual_date is null or p_actual_date>(now() at time zone 'America/Toronto')::date or p_reference is null or length(trim(p_reference)) not between 3 and 200 or p_net is null then raise exception 'actual_payment_evidence_required';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('regular-operation:'||p_worker::text,0));
 select * into v from linkoteq_payroll_private.regular_operations where worker_id=p_worker and period_key=p_period for update;
 if not found or v.event_id is distinct from p_event_id or v.pay_date<>p_actual_date then raise exception 'prepared_payment_mismatch';end if;
 a:=v.event->'amounts';v_net:=(a->>'grossCents')::bigint-(a->>'incomeTaxCents')::bigint-(a->>'cppCents')::bigint-(a->>'cpp2Cents')::bigint-(a->>'eiCents')::bigint;
 if v_net<>p_net then raise exception 'prepared_payment_mismatch';end if;
 if v.paid_at is not null then
  if v.payment_reference<>trim(p_reference) then raise exception 'regular_operation_conflict';end if;
  return jsonb_build_object('eventId',v.event_id,'journalId',v.journal_id,'paid',true,'replayed',true);
 end if;
 v_out:=linkoteq_payroll_private.append_history(p_actor,p_worker,v.tax_year,v.history_version,v.event);
 if v_out->>'replayed' is distinct from 'false' then raise exception 'regular_operation_conflict';end if;
 update linkoteq_payroll_private.regular_operations set paid_by=p_actor,paid_at=now(),payment_reference=trim(p_reference) where worker_id=p_worker and period_key=p_period;
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,'manual_payroll_payment_owner_confirmed','payroll_operation',v.event_id);
 return jsonb_build_object('eventId',v.event_id,'journalId',v.journal_id,'paid',true,'replayed',false);
end $$;
create function public.accounting_prepare_regular_pay(p_actor uuid,p_worker uuid,p_year integer,p_expected integer,p_event jsonb,p_pdoc jsonb,p_journal_key uuid,p_description text)
returns jsonb language sql security invoker set search_path='' as $$select linkoteq_payroll_private.prepare_regular(p_actor,p_worker,p_year,p_expected,p_event,p_pdoc,p_journal_key,p_description)$$;
create function public.accounting_regular_pay_status(p_actor uuid,p_worker uuid,p_period text)
returns jsonb language sql security invoker set search_path='' as $$select linkoteq_payroll_private.regular_status(p_actor,p_worker,p_period)$$;
create function public.accounting_record_regular_paid(p_actor uuid,p_worker uuid,p_period text,p_event_id uuid,p_actual_date date,p_net bigint,p_reference text)
returns jsonb language sql security invoker set search_path='' as $$select linkoteq_payroll_private.record_regular_paid(p_actor,p_worker,p_period,p_event_id,p_actual_date,p_net,p_reference)$$;
revoke all on function linkoteq_payroll_private.prepare_regular(uuid,uuid,integer,integer,jsonb,jsonb,uuid,text),linkoteq_payroll_private.regular_status(uuid,uuid,text),linkoteq_payroll_private.record_regular_paid(uuid,uuid,text,uuid,date,bigint,text),public.accounting_prepare_regular_pay(uuid,uuid,integer,integer,jsonb,jsonb,uuid,text),public.accounting_regular_pay_status(uuid,uuid,text),public.accounting_record_regular_paid(uuid,uuid,text,uuid,date,bigint,text) from public,anon,authenticated,service_role;
grant execute on function linkoteq_payroll_private.prepare_regular(uuid,uuid,integer,integer,jsonb,jsonb,uuid,text),linkoteq_payroll_private.regular_status(uuid,uuid,text),linkoteq_payroll_private.record_regular_paid(uuid,uuid,text,uuid,date,bigint,text),public.accounting_prepare_regular_pay(uuid,uuid,integer,integer,jsonb,jsonb,uuid,text),public.accounting_regular_pay_status(uuid,uuid,text),public.accounting_record_regular_paid(uuid,uuid,text,uuid,date,bigint,text) to service_role;
commit;
