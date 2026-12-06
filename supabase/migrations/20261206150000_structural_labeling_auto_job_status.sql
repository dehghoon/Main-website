-- Allow annotators to see whether their automatic first-pass job is still
-- running or completed without exposing queue data for other candidates.
create or replace function public.labeling_get_auto_label_job_status(p_candidate_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_status jsonb;
begin
  perform public.labeling_require('labeling.annotate','employee');
  if not exists (
    select 1 from public.structural_labeling_candidates c
    where c.id=p_candidate_id and c.source_kind='website-upload' and c.deleted_at is null
  ) then raise exception 'uploaded_candidate_required'; end if;
  select jsonb_build_object(
    'status',j.status,'attempts',j.attempts,'last_error',j.last_error,'updated_at',j.updated_at
  ) into v_status
  from public.structural_labeling_auto_label_jobs j
  where j.candidate_id=p_candidate_id;
  return coalesce(v_status,jsonb_build_object('status','not_queued'));
end;
$$;

revoke all on function public.labeling_get_auto_label_job_status(uuid) from public,anon;
grant execute on function public.labeling_get_auto_label_job_status(uuid) to authenticated;
