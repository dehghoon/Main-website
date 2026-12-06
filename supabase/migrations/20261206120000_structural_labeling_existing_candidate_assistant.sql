-- Let an annotator request a first-pass run for an already uploaded PDF page.
create or replace function public.labeling_enqueue_auto_label_candidate(p_candidate_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_candidate public.structural_labeling_candidates%rowtype; v_status text;
begin
  perform public.labeling_require('labeling.annotate','employee');
  select * into v_candidate
  from public.structural_labeling_candidates
  where id=p_candidate_id for update;
  if not found or v_candidate.source_kind<>'website-upload' or v_candidate.deleted_at is not null then
    raise exception 'uploaded_candidate_required';
  end if;
  if not exists (
    select 1 from public.structural_labeling_sources s
    where s.source_id=v_candidate.source_id and s.mime_type='application/pdf' and s.preserved_artifact
  ) then raise exception 'pdf_required'; end if;
  if v_candidate.workflow_state not in ('candidate','suitable-for-labeling','labeling-in-progress') then
    raise exception 'candidate_not_available_for_assistant';
  end if;
  if exists(select 1 from public.structural_labeling_annotation_revisions r where r.candidate_id=v_candidate.id)
     or exists(select 1 from public.structural_labeling_ai_suggestions s where s.candidate_id=v_candidate.id) then
    raise exception 'candidate_already_has_labels';
  end if;

  insert into public.structural_labeling_auto_label_jobs(candidate_id,status,attempts,available_at,lease_expires_at,last_error,updated_at)
  values(v_candidate.id,'pending',0,now(),null,null,now())
  on conflict(candidate_id) do update
    set status='pending',attempts=0,available_at=now(),lease_expires_at=null,last_error=null,updated_at=now()
    where public.structural_labeling_auto_label_jobs.status in ('failed','no_proposals');

  select status into v_status from public.structural_labeling_auto_label_jobs where candidate_id=v_candidate.id;
  return jsonb_build_object('status',v_status);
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
  if v_candidate.deleted_at is not null or v_candidate.workflow_state not in ('candidate','suitable-for-labeling','labeling-in-progress')
     or exists(select 1 from public.structural_labeling_annotation_revisions r where r.candidate_id=v_candidate.id)
     or exists(select 1 from public.structural_labeling_ai_suggestions s where s.candidate_id=v_candidate.id) then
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
  if nullif(trim(p_worker_version),'') is null or length(p_worker_version)>100 then raise exception 'assistant_version_required'; end if;
  insert into public.structural_labeling_ai_suggestions(candidate_id,source_sha256,annotations,transform_metadata,assistant_version,source_kind,created_by)
    values(v_candidate.id,v_candidate.source_sha256,p_annotations,v_candidate.transform_metadata,p_worker_version,'automatic-assistant',v_candidate.created_by);
  v_next := 'labeling-in-progress';
  update public.structural_labeling_candidates set workflow_state=v_next where id=v_candidate.id;
  update public.structural_labeling_auto_label_jobs set status='completed',lease_expires_at=null,last_error=null,updated_at=now() where id=p_job_id;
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
  if v_candidate.workflow_state not in ('candidate','suitable-for-labeling','labeling-in-progress') then raise exception 'candidate_not_available_for_assistant_import'; end if;
  if exists(select 1 from public.structural_labeling_annotation_revisions r where r.candidate_id=v_candidate.id)
     or exists(select 1 from public.structural_labeling_ai_suggestions s where s.candidate_id=v_candidate.id) then raise exception 'candidate_already_has_labels'; end if;
  if jsonb_typeof(p_annotations)<>'array' or jsonb_array_length(p_annotations)=0 then raise exception 'proposals_required'; end if;
  if jsonb_array_length(p_annotations)>1500 then raise exception 'too_many_assistant_proposals'; end if;
  if nullif(trim(p_assistant_version),'') is null or length(p_assistant_version)>100 then raise exception 'assistant_version_required'; end if;
  perform public.labeling_validate_payload(p_annotations,v_candidate.transform_metadata);
  v_actor := auth.uid();
  insert into public.structural_labeling_ai_suggestions(candidate_id,source_sha256,annotations,transform_metadata,assistant_version,source_kind,created_by)
    values(v_candidate.id,v_candidate.source_sha256,p_annotations,v_candidate.transform_metadata,p_assistant_version,'desktop-output',v_actor);
  update public.structural_labeling_candidates set workflow_state='labeling-in-progress' where id=v_candidate.id;
  insert into public.structural_labeling_audit_events(candidate_id,actor_id,actor_role,prior_state,new_state,notes)
    values(v_candidate.id,v_actor,'automatic-assistant',v_candidate.workflow_state,'labeling-in-progress',
      'Existing desktop assistant proposals imported. Human review and an employee-saved revision are required before Owner QA.');
  return 'labeling-in-progress';
end;
$$;

revoke all on function public.labeling_enqueue_auto_label_candidate(uuid) from public,anon;
grant execute on function public.labeling_enqueue_auto_label_candidate(uuid) to authenticated;
