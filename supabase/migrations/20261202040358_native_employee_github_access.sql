-- Employee GitHub authorization now lives exclusively in GitHub repository roles.
-- Keep historical audit entries and record removal of any old internal grants.
insert into public.command_center_access_audit(actor_id,target_user_id,scope,resource,old_level,new_level)
select granted_by,user_id,scope,resource,level,0
from public.command_center_employee_grants where scope='github';
delete from public.command_center_employee_grants where scope='github';
-- The grant RPC validates this registry, so direct RPC calls cannot recreate them.
delete from public.command_center_resources where scope='github';
