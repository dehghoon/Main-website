begin;
alter table public.accounting_documents drop constraint accounting_documents_status_check;
alter table public.accounting_documents add constraint accounting_documents_status_check check(status in ('draft','pending_review','posted'));
alter table public.accounting_documents add column posted_at timestamptz, add column posted_by uuid references auth.users(id);
alter table public.accounting_documents add constraint accounting_posted_actor_check check((status='posted')=(posted_at is not null and posted_by is not null));
create table linkoteq_payroll_private.employee_payables(
 event_id uuid primary key references linkoteq_payroll_private.regular_operations(event_id),
 worker_id uuid not null references public.payroll_workers(id),
 journal_id uuid not null unique references public.accounting_documents(id),
 net_cents bigint not null check(net_cents>=0),
 issued_at timestamptz not null default now(),
 issued_by uuid not null references auth.users(id),
 settlement_journal_id uuid unique references public.accounting_documents(id),
 settled_at timestamptz,
 actual_pay_date date,
 payment_reference text,
 bank_code text check(bank_code in ('1010','1030')),
 check((settled_at is null and actual_pay_date is null and payment_reference is null and bank_code is null and settlement_journal_id is null) or (settled_at is not null and actual_pay_date is not null and length(trim(payment_reference)) between 3 and 200 and bank_code is not null and (net_cents=0 or settlement_journal_id is not null)))
);
alter table linkoteq_payroll_private.employee_payables enable row level security;
revoke all on linkoteq_payroll_private.employee_payables from public,anon,authenticated,service_role;
-- Posted accounting records are immutable; no generic edit or delete path.
create function linkoteq_payroll_private.guard_posted_document() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.status='posted' then raise exception 'posted_document_immutable'; end if;
 if TG_OP='DELETE' then return old; end if; return new;
end $$;
create trigger protect_posted_document before update or delete on public.accounting_documents for each row execute function linkoteq_payroll_private.guard_posted_document();
create function linkoteq_payroll_private.guard_posted_lines() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if TG_OP<>'INSERT' then
  if exists(select 1 from public.accounting_documents where id=old.document_id and status='posted') then raise exception 'posted_lines_immutable';end if;
 end if;
 if TG_OP<>'DELETE' then
  if exists(select 1 from public.accounting_documents where id=new.document_id and status='posted') then raise exception 'posted_lines_immutable';end if;
 end if;
 if TG_OP='DELETE' then return old;end if;return new;
end $$;
create trigger protect_posted_lines before insert or update or delete on public.accounting_lines for each row execute function linkoteq_payroll_private.guard_posted_lines();
-- Serialize document and line writes while verifying and posting. No external transaction.
create function linkoteq_payroll_private.post_payroll_journal(p_actor uuid,p_journal uuid,p_date date,p_lines jsonb) returns void language plpgsql security definer set search_path='' as $$
declare d public.accounting_documents%rowtype;v_lines jsonb;
begin
 lock table public.accounting_lines in share row exclusive mode;
 lock table public.accounting_periods in share mode;
 lock table public.accounting_accounts in share mode;
 select * into d from public.accounting_documents where id=p_journal for update;
 if not found or d.status<>'draft' or d.document_type<>'journal' or d.currency<>'CAD' or d.created_by<>p_actor or d.document_date<>p_date then raise exception 'invalid_payroll_journal';end if;
 if exists(select 1 from public.accounting_periods where p_date between start_date and end_date and status<>'open') then raise exception 'period_locked';end if;
 select jsonb_agg(jsonb_build_object('code',a.code,'debit',l.debit_cents,'credit',l.credit_cents) order by l.line_number) into v_lines from public.accounting_lines l join public.accounting_accounts a on a.id=l.account_id where l.document_id=p_journal;
 if v_lines is distinct from p_lines or exists(select 1 from public.accounting_lines l join public.accounting_accounts a on a.id=l.account_id where l.document_id=p_journal and (not a.is_active or not a.is_postable or (a.currency is not null and a.currency<>'CAD'))) then raise exception 'payroll_journal_mismatch';end if;
 update public.accounting_documents set status='posted',posted_by=p_actor,posted_at=now() where id=p_journal;
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,'payroll_journal_posted','accounting_document',p_journal);
end $$;
create function linkoteq_payroll_private.issue_payable(p_actor uuid,p_worker uuid,p_period text,p_event uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v linkoteq_payroll_private.regular_operations%rowtype;p linkoteq_payroll_private.employee_payables%rowtype;a jsonb;v_net bigint;v_lines jsonb;g bigint;c bigint;c2 bigint;e bigint;ec bigint;ec2 bigint;ee bigint;t bigint;
begin
 perform linkoteq_payroll_private.assert_owner_worker(p_actor,p_worker,2026);
 perform pg_advisory_xact_lock(hashtextextended('regular-operation:'||p_worker::text,0));
 select * into v from linkoteq_payroll_private.regular_operations where worker_id=p_worker and period_key=p_period for update;
 if not found or v.event_id is distinct from p_event then raise exception 'prepared_payment_mismatch';end if;
 select * into p from linkoteq_payroll_private.employee_payables where event_id=p_event;
 if found then return jsonb_build_object('eventId',p.event_id,'journalId',p.journal_id,'netCents',p.net_cents,'outstandingCents',case when p.settled_at is null then p.net_cents else 0 end,'issued',true,'replayed',true);end if;
 if v.paid_at is not null then raise exception 'legacy_payment_review_required';end if;
 if v.pay_date>(now() at time zone 'America/Toronto')::date then raise exception 'future_issue_date';end if;
 if not exists(select 1 from public.payroll_workers w join public.timesheet_manager_review_events r on r.profile_id=w.profile_id join public.payroll_time_approvals ta on ta.id=r.approval_id and ta.profile_id=w.profile_id and ta.period_start=r.period_start where w.id=p_worker and r.period_start=(p_period||'-01')::date and r.action='approve') then raise exception 'manager_approval_required';end if;
 a:=v.event->'amounts';g:=(a->>'grossCents')::bigint;c:=(a->>'cppCents')::bigint;c2:=(a->>'cpp2Cents')::bigint;e:=(a->>'eiCents')::bigint;ec:=(a->>'employerCppCents')::bigint;ec2:=(a->>'employerCpp2Cents')::bigint;ee:=(a->>'employerEiCents')::bigint;t:=(a->>'incomeTaxCents')::bigint;v_net:=g-c-c2-e-t;
 select jsonb_agg(jsonb_build_object('code',code,'debit',debit,'credit',credit) order by ord) into v_lines from
 (values (1,'6010',g,0::bigint),(2,'6020',ec+ec2,0),(3,'6030',ee,0),(4,'2100',0,v_net),(5,'2110',0,c+ec),(6,'2120',0,c2+ec2),(7,'2130',0,e+ee),(8,'2140',0,t)) x(ord,code,debit,credit) where debit+credit>0;
 perform linkoteq_payroll_private.post_payroll_journal(p_actor,v.journal_id,v.pay_date,v_lines);
 insert into linkoteq_payroll_private.employee_payables(event_id,worker_id,journal_id,net_cents,issued_by) values(p_event,p_worker,v.journal_id,v_net,p_actor);
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,'employee_payable_issued','payroll_operation',p_event);
 return jsonb_build_object('eventId',p_event,'journalId',v.journal_id,'netCents',v_net,'outstandingCents',v_net,'issued',true,'replayed',false);
end $$;
create function linkoteq_payroll_private.settle_payable(p_actor uuid,p_worker uuid,p_period text,p_event uuid,p_date date,p_net bigint,p_reference text,p_bank text) returns jsonb language plpgsql security definer set search_path='' as $$
declare v linkoteq_payroll_private.regular_operations%rowtype;p linkoteq_payroll_private.employee_payables%rowtype;v_lines jsonb;v_journal uuid;v_event jsonb;v_out jsonb;v_key uuid;
begin
 perform linkoteq_payroll_private.assert_owner_worker(p_actor,p_worker,2026);
 if p_date is null or p_date>(now() at time zone 'America/Toronto')::date or p_net is null or p_reference is null or length(trim(p_reference)) not between 3 and 200 or p_bank is null or p_bank not in ('1010','1030') then raise exception 'actual_payment_evidence_required';end if;
 perform pg_advisory_xact_lock(hashtextextended('regular-operation:'||p_worker::text,0));
 select * into v from linkoteq_payroll_private.regular_operations where worker_id=p_worker and period_key=p_period for update;
 if not found or v.event_id is distinct from p_event then raise exception 'prepared_payment_mismatch';end if;
 select * into p from linkoteq_payroll_private.employee_payables where event_id=p_event for update;
 if not found then raise exception 'issue_payable_first';end if;
 if p.net_cents<>p_net then raise exception 'prepared_payment_mismatch';end if;
 if p.settled_at is not null then
  if p.actual_pay_date<>p_date or p.payment_reference<>trim(p_reference) or p.bank_code<>p_bank then raise exception 'regular_operation_conflict';end if;
  return jsonb_build_object('eventId',p_event,'paid',true,'settlementJournalId',p.settlement_journal_id,'outstandingCents',0,'replayed',true);
 end if;
 if v.paid_at is not null then raise exception 'legacy_payment_review_required';end if;
 -- Ordinary monthly payment may occur late within the same calendar month/rate edition.
 -- Crossing a month or rate boundary requires recalculation/correction, never fabricated YTD.
 if p_date<v.pay_date or date_trunc('month',p_date)<>date_trunc('month',v.pay_date) then raise exception 'payment_date_review_required';end if;
 v_event:=jsonb_set(v.event,'{payDate}',to_jsonb(p_date::text));
 v_out:=linkoteq_payroll_private.append_history(p_actor,p_worker,v.tax_year,v.history_version,v_event);
 if v_out->>'replayed' is distinct from 'false' then raise exception 'regular_operation_conflict';end if;
 if p_net>0 then
  v_lines:=jsonb_build_array(jsonb_build_object('code','2100','debit',p_net,'credit',0),jsonb_build_object('code',p_bank,'debit',0,'credit',p_net));
  v_key:=gen_random_uuid();
  v_journal:=public.accounting_save_journal_draft(p_actor,v_key,p_date,'Payroll settlement '||p_period||' / '||p_event::text,v_lines);
  perform linkoteq_payroll_private.post_payroll_journal(p_actor,v_journal,p_date,v_lines);
 end if;
 update linkoteq_payroll_private.regular_operations set paid_by=p_actor,paid_at=now(),payment_reference=trim(p_reference) where event_id=p_event;
 update linkoteq_payroll_private.employee_payables set settled_at=now(),actual_pay_date=p_date,payment_reference=trim(p_reference),bank_code=p_bank,settlement_journal_id=v_journal where event_id=p_event;
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,'employee_payable_settled','payroll_operation',p_event);
 return jsonb_build_object('eventId',p_event,'paid',true,'settlementJournalId',v_journal,'outstandingCents',0,'replayed',false);
end $$;
create function linkoteq_payroll_private.list_payables(p_actor uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.accounting_role_grants where user_id=p_actor and role='owner') then raise exception 'forbidden';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('eventId',p.event_id,'profileId',w.profile_id,'name',pr.full_name,'month',r.period_key,'payDate',r.pay_date,'netCents',p.net_cents,'outstandingCents',case when p.settled_at is null then p.net_cents else 0 end,'journalId',p.journal_id,'issuedAt',p.issued_at,'actualPayDate',p.actual_pay_date,'settlementJournalId',p.settlement_journal_id) order by r.pay_date desc,p.event_id) from linkoteq_payroll_private.employee_payables p join linkoteq_payroll_private.regular_operations r on r.event_id=p.event_id join public.payroll_workers w on w.id=p.worker_id join public.profiles pr on pr.id=w.profile_id),'[]'::jsonb);
end $$;
create or replace function linkoteq_payroll_private.regular_status(p_actor uuid,p_worker uuid,p_period text) returns jsonb language plpgsql security definer set search_path='' as $$
declare v linkoteq_payroll_private.regular_operations%rowtype;p linkoteq_payroll_private.employee_payables%rowtype;
begin
 perform linkoteq_payroll_private.assert_owner_worker(p_actor,p_worker,2026);
 select * into v from linkoteq_payroll_private.regular_operations where worker_id=p_worker and period_key=p_period;
 if not found then return null;end if;
 select * into p from linkoteq_payroll_private.employee_payables where event_id=v.event_id;
 return jsonb_build_object('eventId',v.event_id,'journalId',v.journal_id,'event',v.event,'paid',v.paid_at is not null,'pdocReviewed',v.pdoc_review is not null,'issued',p.event_id is not null,'outstandingCents',case when p.event_id is null then null when p.settled_at is null then p.net_cents else 0 end,'settlementJournalId',p.settlement_journal_id,'actualPayDate',p.actual_pay_date);
end $$;
create function public.accounting_issue_payable(p_actor uuid,p_worker uuid,p_period text,p_event uuid) returns jsonb language sql security invoker set search_path='' as $$select linkoteq_payroll_private.issue_payable(p_actor,p_worker,p_period,p_event)$$;
create function public.accounting_settle_payable(p_actor uuid,p_worker uuid,p_period text,p_event uuid,p_date date,p_net bigint,p_reference text,p_bank text) returns jsonb language sql security invoker set search_path='' as $$select linkoteq_payroll_private.settle_payable(p_actor,p_worker,p_period,p_event,p_date,p_net,p_reference,p_bank)$$;
create function public.accounting_list_payables(p_actor uuid) returns jsonb language sql security invoker set search_path='' as $$select linkoteq_payroll_private.list_payables(p_actor)$$;
revoke all on function linkoteq_payroll_private.guard_posted_document(),linkoteq_payroll_private.guard_posted_lines(),linkoteq_payroll_private.post_payroll_journal(uuid,uuid,date,jsonb),linkoteq_payroll_private.issue_payable(uuid,uuid,text,uuid),linkoteq_payroll_private.settle_payable(uuid,uuid,text,uuid,date,bigint,text,text),linkoteq_payroll_private.list_payables(uuid),public.accounting_issue_payable(uuid,uuid,text,uuid),public.accounting_settle_payable(uuid,uuid,text,uuid,date,bigint,text,text),public.accounting_list_payables(uuid) from public,anon,authenticated,service_role;
grant execute on function linkoteq_payroll_private.issue_payable(uuid,uuid,text,uuid),linkoteq_payroll_private.settle_payable(uuid,uuid,text,uuid,date,bigint,text,text),linkoteq_payroll_private.list_payables(uuid),public.accounting_issue_payable(uuid,uuid,text,uuid),public.accounting_settle_payable(uuid,uuid,text,uuid,date,bigint,text,text),public.accounting_list_payables(uuid) to service_role;
revoke execute on function public.accounting_record_regular_paid(uuid,uuid,text,uuid,date,bigint,text),linkoteq_payroll_private.record_regular_paid(uuid,uuid,text,uuid,date,bigint,text) from service_role;
commit;
