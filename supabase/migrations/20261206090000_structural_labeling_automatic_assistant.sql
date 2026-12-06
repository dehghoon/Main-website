-- Keep automatic proposals private and separate from employee-authored revisions.
create table if not exists public.structural_labeling_ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.structural_labeling_candidates(id) on delete restrict,
  source_sha256 text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
  annotations jsonb not null check (jsonb_typeof(annotations) = 'array'),
  transform_metadata jsonb not null,
  assistant_version text not null,
  source_kind text not null check (source_kind in ('automatic-assistant','desktop-output')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists structural_labeling_ai_suggestions_candidate_idx
  on public.structural_labeling_ai_suggestions(candidate_id, created_at desc);

alter table public.structural_labeling_ai_suggestions enable row level security;
revoke all on public.structural_labeling_ai_suggestions from anon, authenticated;
grant select on public.structural_labeling_ai_suggestions to authenticated;
drop policy if exists labeling_ai_suggestions_read on public.structural_labeling_ai_suggestions;
create policy labeling_ai_suggestions_read
  on public.structural_labeling_ai_suggestions for select to authenticated
  using (public.has_structural_labeling_permission('labeling.workspace'));

create table if not exists public.structural_labeling_auto_label_jobs (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null unique references public.structural_labeling_candidates(id) on delete restrict,
  status text not null default 'pending' check (status in (
    'pending','processing','completed','no_proposals','failed','superseded'
  )),
  attempts integer not null default 0 check (attempts >= 0),
  available_at timestamptz not null default now(),
  lease_expires_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists structural_labeling_auto_label_jobs_pending_idx
  on public.structural_labeling_auto_label_jobs(status, available_at, created_at);
alter table public.structural_labeling_auto_label_jobs enable row level security;
revoke all on public.structural_labeling_auto_label_jobs from anon, authenticated;
revoke all on public.structural_labeling_auto_label_jobs from public;

create or replace function public.labeling_enqueue_auto_label_jobs(p_candidate_ids uuid[])
returns integer language plpgsql security definer set search_path=public as $$
declare v_candidate uuid; v_inserted integer := 0; v_count integer := 0;
begin
  perform public.labeling_require('labeling.upload','employee');
  if coalesce(cardinality(p_candidate_ids),0) < 1 or cardinality(p_candidate_ids) > 200 then
    raise exception 'invalid_auto_label_candidate_batch';
  end if;
  foreach v_candidate in array p_candidate_ids loop
    insert into public.structural_labeling_auto_label_jobs(candidate_id)
    select c.id
    from public.structural_labeling_candidates c
    join public.structural_labeling_sources s on s.source_id=c.source_id
    where c.id=v_candidate and c.created_by=auth.uid() and c.deleted_at is null
      and c.source_kind='website-upload' and c.workflow_state='candidate'
      and s.mime_type='application/pdf' and s.preserved_artifact
    on conflict(candidate_id) do nothing;
    get diagnostics v_inserted = row_count;
    v_count := v_count + v_inserted;
  end loop;
  return v_count;
end;
$$;

create or replace function public.labeling_claim_auto_label_job()
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_job jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service_role_required'; end if;
  select j.id into v_id
  from public.structural_labeling_auto_label_jobs j
  where (j.status='pending' and j.available_at<=now())
     or (j.status='processing' and j.lease_expires_at<now() and j.attempts<3)
  order by j.available_at,j.created_at
  limit 1 for update skip locked;
  if v_id is null then return null; end if;

  update public.structural_labeling_auto_label_jobs
  set status='processing',attempts=attempts+1,
      lease_expires_at=now()+interval '20 minutes',last_error=null,updated_at=now()
  where id=v_id;

  select jsonb_build_object(
    'id',j.id,'candidate_id',c.id,'source_sha256',c.source_sha256,
    'page_index',c.page_index,'transform_metadata',c.transform_metadata,
    'mime_type',s.mime_type,'storage_path',s.storage_path
  ) into v_job
  from public.structural_labeling_auto_label_jobs j
  join public.structural_labeling_candidates c on c.id=j.candidate_id
  join public.structural_labeling_sources s on s.source_id=c.source_id
  where j.id=v_id;
  return v_job;
end;
$$;

create or replace function public.labeling_finish_auto_label_job(
  p_job_id uuid,p_annotations jsonb,p_worker_version text,p_error text default null
) returns text language plpgsql security definer set search_path=public as $$
declare v_job public.structural_labeling_auto_label_jobs%rowtype;
  v_candidate public.structural_labeling_candidates%rowtype; v_next text;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'service_role_required'; end if;
  select * into v_job from public.structural_labeling_auto_label_jobs where id=p_job_id for update;
  if not found or v_job.status<>'processing' then raise exception 'auto_label_job_not_processing'; end if;
  select * into v_candidate from public.structural_labeling_candidates where id=v_job.candidate_id for update;
  if not found then
    update public.structural_labeling_auto_label_jobs set status='superseded',updated_at=now() where id=p_job_id;
    return 'superseded';
  end if;
  if nullif(trim(p_error),'') is not null then
    update public.structural_labeling_auto_label_jobs
      set status=case when attempts>=3 then 'failed' else 'pending' end,
          available_at=now()+make_interval(secs=>least(60*power(2,attempts)::integer,3600)),
          lease_expires_at=null,last_error=left(p_error,500),updated_at=now()
      where id=p_job_id;
    return 'failed';
  end if;
  if jsonb_typeof(p_annotations)<>'array' then raise exception 'annotations_must_be_array'; end if;
  if jsonb_array_length(p_annotations)>1500 then raise exception 'too_many_assistant_proposals'; end if;
  if v_candidate.deleted_at is not null or v_candidate.workflow_state not in ('candidate','suitable-for-labeling')
     or exists(select 1 from public.structural_labeling_annotation_revisions r where r.candidate_id=v_candidate.id) then
    update public.structural_labeling_auto_label_jobs set status='superseded',lease_expires_at=null,updated_at=now() where id=p_job_id;
    return 'superseded';
  end if;
  if jsonb_array_length(p_annotations)=0 then
    update public.structural_labeling_auto_label_jobs set status='no_proposals',lease_expires_at=null,updated_at=now() where id=p_job_id;
    insert into public.structural_labeling_audit_events(candidate_id,actor_id,actor_role,prior_state,new_state,notes)
      values(v_candidate.id,v_candidate.created_by,'automatic-assistant',v_candidate.workflow_state,v_candidate.workflow_state,
        'No initial proposals were found. The candidate remains available for manual labeling.');
    return 'no_proposals';
  end if;
  perform public.labeling_validate_payload(p_annotations,v_candidate.transform_metadata);
  if nullif(trim(p_worker_version),'') is null or length(p_worker_version)>100 then
    raise exception 'assistant_version_required';
  end if;
  insert into public.structural_labeling_ai_suggestions(
    candidate_id,source_sha256,annotations,transform_metadata,assistant_version,source_kind,created_by
  ) values(
    v_candidate.id,v_candidate.source_sha256,p_annotations,v_candidate.transform_metadata,
    p_worker_version,'automatic-assistant',v_candidate.created_by
  );
  v_next := 'labeling-in-progress';
  update public.structural_labeling_candidates set workflow_state=v_next where id=v_candidate.id;
  update public.structural_labeling_auto_label_jobs
    set status='completed',lease_expires_at=null,last_error=null,updated_at=now()
    where id=p_job_id;
  insert into public.structural_labeling_audit_events(candidate_id,actor_id,actor_role,prior_state,new_state,notes)
    values(v_candidate.id,v_candidate.created_by,'automatic-assistant',v_candidate.workflow_state,v_next,
      'Initial proposals created by the structural labeling assistant. Human review and an employee-saved revision are required before Owner QA.');
  return v_next;
end;
$$;

create or replace function public.labeling_import_auto_suggestion(
  p_candidate_id uuid,p_source_sha256 text,p_annotations jsonb,p_assistant_version text
) returns text language plpgsql security definer set search_path=public as $$
declare v_candidate public.structural_labeling_candidates%rowtype; v_actor uuid;
begin
  perform public.labeling_require('labeling.annotate','employee');
  select * into v_candidate from public.structural_labeling_candidates where id=p_candidate_id for update;
  if not found or v_candidate.source_kind<>'website-upload' then raise exception 'uploaded_candidate_required'; end if;
  if v_candidate.deleted_at is not null then raise exception 'candidate_not_available_for_assistant_import'; end if;
  if v_candidate.source_sha256 is distinct from p_source_sha256 then raise exception 'source_sha256_mismatch'; end if;
  if v_candidate.workflow_state not in ('candidate','suitable-for-labeling') then raise exception 'candidate_not_available_for_assistant_import'; end if;
  if exists(select 1 from public.structural_labeling_annotation_revisions r where r.candidate_id=v_candidate.id)
     or exists(select 1 from public.structural_labeling_ai_suggestions s where s.candidate_id=v_candidate.id) then
    raise exception 'candidate_already_has_labels';
  end if;
  if jsonb_typeof(p_annotations)<>'array' or jsonb_array_length(p_annotations)=0 then raise exception 'proposals_required'; end if;
  if jsonb_array_length(p_annotations)>1500 then raise exception 'too_many_assistant_proposals'; end if;
  if nullif(trim(p_assistant_version),'') is null or length(p_assistant_version)>100 then raise exception 'assistant_version_required'; end if;
  perform public.labeling_validate_payload(p_annotations,v_candidate.transform_metadata);
  v_actor := auth.uid();
  insert into public.structural_labeling_ai_suggestions(
    candidate_id,source_sha256,annotations,transform_metadata,assistant_version,source_kind,created_by
  ) values(v_candidate.id,v_candidate.source_sha256,p_annotations,v_candidate.transform_metadata,p_assistant_version,'desktop-output',v_actor);
  update public.structural_labeling_candidates set workflow_state='labeling-in-progress' where id=v_candidate.id;
  insert into public.structural_labeling_audit_events(candidate_id,actor_id,actor_role,prior_state,new_state,notes)
    values(v_candidate.id,v_actor,'automatic-assistant',v_candidate.workflow_state,'labeling-in-progress',
      'Existing desktop assistant proposals imported. Human review and an employee-saved revision are required before Owner QA.');
  return 'labeling-in-progress';
end;
$$;

revoke all on function public.labeling_enqueue_auto_label_jobs(uuid[]) from public,anon;
revoke all on function public.labeling_claim_auto_label_job() from public,anon,authenticated;
revoke all on function public.labeling_finish_auto_label_job(uuid,jsonb,text,text) from public,anon,authenticated;
revoke all on function public.labeling_import_auto_suggestion(uuid,text,jsonb,text) from public,anon;
grant execute on function public.labeling_enqueue_auto_label_jobs(uuid[]) to authenticated;
grant execute on function public.labeling_claim_auto_label_job() to service_role;
grant execute on function public.labeling_finish_auto_label_job(uuid,jsonb,text,text) to service_role;
grant execute on function public.labeling_import_auto_suggestion(uuid,text,jsonb,text) to authenticated;
