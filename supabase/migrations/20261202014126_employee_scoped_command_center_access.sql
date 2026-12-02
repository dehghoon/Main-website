-- Owner-managed, default-deny employee grants. No existing employee receives a grant.
create table public.command_center_resources (
 scope text not null check (scope in ('github','operations')),
 resource text not null, primary key(scope,resource)
);
create table public.command_center_employee_grants (
 user_id uuid not null references auth.users(id) on delete cascade,
 scope text not null, resource text not null,
 level integer not null check (level between 1 and 4 and (scope <> 'operations' or level = 1)),
 granted_by uuid not null references auth.users(id), updated_at timestamptz not null default now(),
 primary key(user_id,scope,resource), foreign key(scope,resource) references public.command_center_resources(scope,resource)
);
create table public.command_center_access_audit (
 id uuid primary key default gen_random_uuid(), actor_id uuid not null references auth.users(id),
 target_user_id uuid not null references auth.users(id), scope text not null, resource text not null,
 old_level integer not null, new_level integer not null, created_at timestamptz not null default now()
);
alter table public.command_center_resources enable row level security;
alter table public.command_center_employee_grants enable row level security;
alter table public.command_center_access_audit enable row level security;
revoke all on public.command_center_resources, public.command_center_employee_grants, public.command_center_access_audit from public,anon,authenticated;
insert into public.command_center_resources(scope,resource) values
('github','dehghoon/3D-Model'),
('github','dehghoon/linkoteq-structural-importer'),
('github','dehghoon/Snow-Calculator'),
('github','dehghoon/wind-calculator'),
('github','dehghoon/seismic-calculator'),
('github','dehghoon/steel-verification'),
('github','dehghoon/WoodDessign'),
('github','dehghoon/linkoteq-concrete-beam'),
('github','dehghoon/Main-website'),
('github','dehghoon/linkoteq-drawing-reconstruction'),
('github','dehghoon/linkoteq-structural-core'),
('github','dehghoon/linkoteq-structural-detection'),
('github','dehghoon/2D-Analysis'),
('operations','3D Model'),
('operations','SAP2000 Importer'),
('operations','Snow Load'),
('operations','Wind Load'),
('operations','Seismic'),
('operations','W-Section'),
('operations','Wood Design'),
('operations','Concrete Beam'),
('operations','Structural Labeling'),
('operations','PDF to Model');
create function public.command_center_my_grants()
returns table(scope text,resource text,level integer)
language sql stable security definer set search_path = '' as $$
 select g.scope,g.resource,g.level from public.command_center_employee_grants g
 join auth.users u on u.id=g.user_id
 where u.id=auth.uid() and u.email_confirmed_at is not null
 and coalesce(u.raw_app_meta_data->>'role',u.raw_app_meta_data->>'user_type','')='employee';
$$;
create function public.command_center_list_employee_grants()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
 if not exists(select 1 from auth.users where id=auth.uid() and lower(email)='dehghani.pmp@gmail.com' and email_confirmed_at is not null) then
  raise exception 'owner_required' using errcode='42501';
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('email',u.email,'userId',u.id,'grants',
  coalesce((select jsonb_agg(jsonb_build_object('scope',g.scope,'resource',g.resource,'level',g.level)) from public.command_center_employee_grants g where g.user_id=u.id),'[]'::jsonb)) order by u.email)
  from auth.users u where coalesce(u.raw_app_meta_data->>'role',u.raw_app_meta_data->>'user_type','')='employee'),'[]'::jsonb);
end; $$;
create function public.command_center_manage_grant(p_email text,p_scope text,p_resource text,p_level integer)
returns void language plpgsql security definer set search_path = '' as $$
declare target uuid; previous integer;
begin
 if not exists(select 1 from auth.users where id=auth.uid() and lower(email)='dehghani.pmp@gmail.com' and email_confirmed_at is not null) then
  raise exception 'owner_required' using errcode='42501';
 end if;
 if p_level is null or p_level not between 0 and 4 or (p_scope='operations' and p_level>1)
 or not exists(select 1 from public.command_center_resources r where r.scope=p_scope and r.resource=p_resource) then
  raise exception 'invalid_grant';
 end if;
 select id into target from auth.users where lower(email)=lower(trim(p_email))
 and coalesce(raw_app_meta_data->>'role',raw_app_meta_data->>'user_type','')='employee' for update;
 if target is null then raise exception 'employee_not_found'; end if;
 select level into previous from public.command_center_employee_grants where user_id=target and scope=p_scope and resource=p_resource;
 if p_level=0 then
  delete from public.command_center_employee_grants where user_id=target and scope=p_scope and resource=p_resource;
 else
  insert into public.command_center_employee_grants(user_id,scope,resource,level,granted_by)
  values(target,p_scope,p_resource,p_level,auth.uid())
  on conflict(user_id,scope,resource) do update set level=excluded.level,granted_by=excluded.granted_by,updated_at=now();
 end if;
 insert into public.command_center_access_audit(actor_id,target_user_id,scope,resource,old_level,new_level)
 values(auth.uid(),target,p_scope,p_resource,coalesce(previous,0),p_level);
end; $$;
revoke all on function public.command_center_my_grants(), public.command_center_list_employee_grants(), public.command_center_manage_grant(text,text,text,integer) from public,anon;
grant execute on function public.command_center_my_grants(), public.command_center_list_employee_grants(), public.command_center_manage_grant(text,text,text,integer) to authenticated;
