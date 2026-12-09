begin;
alter table public.accounting_attachments add column upload_state text not null default 'pending' check(upload_state in ('pending','stored'));
alter table public.accounting_attachments add constraint accounting_attachment_document_hash_unique unique(document_id,sha256);
create function public.accounting_confirm_attachment(p_actor uuid,p_attachment uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_id uuid;
begin
 if not exists(select 1 from public.accounting_role_grants where user_id=p_actor and role='owner') then raise exception 'owner_required'; end if;
 update public.accounting_attachments a set upload_state='stored' where a.id=p_attachment and a.uploaded_by=p_actor and a.upload_state='pending' and exists(select 1 from public.accounting_documents d where d.id=a.document_id and d.created_by=p_actor and d.status='draft') returning a.id into v_id;
 if v_id is not null then insert into public.accounting_audit_events(actor_id,action,target_type,target_id) values(p_actor,'attachment_stored_quarantined','accounting_attachment',v_id); return v_id; end if;
 select a.id into v_id from public.accounting_attachments a join public.accounting_documents d on d.id=a.document_id where a.id=p_attachment and a.uploaded_by=p_actor and a.upload_state='stored' and d.created_by=p_actor and d.status='draft';
 if v_id is null then raise exception 'attachment_unavailable'; end if;
 return v_id;
end $$;
revoke all on function public.accounting_confirm_attachment(uuid,uuid) from public,anon,authenticated;
grant execute on function public.accounting_confirm_attachment(uuid,uuid) to service_role;
commit;
