begin;
create table public.accounting_transaction_templates (
 id uuid primary key default gen_random_uuid(),
 code text unique not null check(code ~ '^[a-z][a-z0-9_]{1,49}$'),
 label text not null check(length(trim(label)) between 1 and 120),
 debit_account_id uuid not null references public.accounting_accounts(id),
 credit_account_id uuid not null references public.accounting_accounts(id),
 tax_mode text not null default 'none' check(tax_mode in ('none','collected','recoverable')),
 is_active boolean not null default true,
 check(debit_account_id<>credit_account_id)
);
alter table public.accounting_transaction_templates enable row level security;
revoke all on public.accounting_transaction_templates from public,anon,authenticated;
grant select,insert,update,delete on public.accounting_transaction_templates to service_role;
grant select on public.accounting_transaction_templates to authenticated;
create policy accounting_owner_template_read on public.accounting_transaction_templates for select to authenticated using(exists(select 1 from public.accounting_role_grants g where g.user_id=(select auth.uid()) and g.role='owner'));
insert into public.accounting_transaction_templates(code,label,debit_account_id,credit_account_id,tax_mode)
select t.code,t.label,d.id,c.id,t.tax_mode from (values
('expense','Paid operating expense','6100','1010','recoverable'),
('supplier_bill','Unpaid supplier bill','6100','2010','recoverable'),
('sales_invoice','Earned engineering revenue on account','1100','4010','collected'),
('customer_receipt','Customer payment against receivable','1010','1100','none'),
('supplier_payment','Payment against payable','2010','1010','none'),
('equipment','Equipment purchase paid from bank','1510','1010','recoverable'),
('cash_transfer','Bank to cash transfer','1030','1010','none'),
('subscription','Paid software subscription','6100','1010','recoverable')
) t(code,label,debit,credit,tax_mode) join public.accounting_accounts d on d.code=t.debit join public.accounting_accounts c on c.code=t.credit;
create function public.accounting_manage_catalog(p_actor uuid,p_action text,p_data jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_id uuid; v_code text; v_class text; v_name text; v_group text; v_debit uuid; v_credit uuid; v_tax text;
begin
 if not exists(select 1 from public.accounting_role_grants where user_id=p_actor and role='owner') then raise exception 'owner_required'; end if;
 if p_action='add_account' then
  v_code:=p_data->>'code';v_name:=trim(p_data->>'name');v_class:=p_data->>'accountClass';v_group:=trim(p_data->>'group');
  if v_code is null or v_code !~ '^[0-9]{4,12}$' or v_name is null or length(v_name) not between 1 and 120 or v_class is null or v_class not in ('asset','liability','equity','revenue','expense') or v_group is null or length(v_group) not between 1 and 120 then raise exception 'invalid_catalog'; end if;
  insert into public.accounting_accounts(code,name,account_class,account_group,normal_balance) values(v_code,v_name,v_class,v_group,case when v_class in ('asset','expense') then 'debit' else 'credit' end) returning id into v_id;
 elsif p_action='archive_account' or p_action='restore_account' then
  v_id:=(p_data->>'id')::uuid;
  if not exists(select 1 from public.accounting_accounts where id=v_id) then raise exception 'invalid_catalog'; end if;
  if p_action='archive_account' then
   if exists(select 1 from public.accounting_accounts where id=v_id and code in ('2100','2110','2120','2130','2140','5010','5020','6010','6020','6030','1200','2200')) then raise exception 'system_account_required';end if;
   if exists(select 1 from public.accounting_transaction_templates where is_active and (debit_account_id=v_id or credit_account_id=v_id)) then raise exception 'active_template_reference';end if;
  end if;
  update public.accounting_accounts set is_active=(p_action='restore_account') where id=v_id;
 elsif p_action='add_template' then
  v_code:=p_data->>'code';v_name:=trim(p_data->>'label');v_debit:=(p_data->>'debitId')::uuid;v_credit:=(p_data->>'creditId')::uuid;v_tax:=p_data->>'taxMode';
  if v_code is null or v_code !~ '^[a-z][a-z0-9_]{1,49}$' or v_name is null or length(v_name) not between 1 and 120 or v_debit is null or v_credit is null or v_debit=v_credit or v_tax is null or v_tax not in ('none','collected','recoverable') or (select count(*) from public.accounting_accounts where id in (v_debit,v_credit) and is_active and is_postable and (currency is null or currency='CAD'))<>2 then raise exception 'invalid_catalog';end if;
  insert into public.accounting_transaction_templates(code,label,debit_account_id,credit_account_id,tax_mode) values(v_code,v_name,v_debit,v_credit,v_tax) returning id into v_id;
 elsif p_action='archive_template' or p_action='restore_template' then
  v_id:=(p_data->>'id')::uuid;
  if not exists(select 1 from public.accounting_transaction_templates where id=v_id) then raise exception 'invalid_catalog';end if;
  if p_action='restore_template' and exists(select 1 from public.accounting_transaction_templates t join public.accounting_accounts d on d.id=t.debit_account_id join public.accounting_accounts c on c.id=t.credit_account_id where t.id=v_id and (not d.is_active or not c.is_active or not d.is_postable or not c.is_postable)) then raise exception 'invalid_catalog';end if;
  update public.accounting_transaction_templates set is_active=(p_action='restore_template') where id=v_id;
 else raise exception 'invalid_catalog';end if;
 insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,p_action,'accounting_catalog',v_id);
 return v_id;
end $$;
revoke all on function public.accounting_manage_catalog(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.accounting_manage_catalog(uuid,text,jsonb) to service_role;
commit;
