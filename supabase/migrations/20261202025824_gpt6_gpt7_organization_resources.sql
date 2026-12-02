-- Repository IDs are unchanged; replace only the resource paths after the owner transfer.
-- Preserve every grant's level, actor and timestamp. Historical audit resources stay unchanged.
insert into public.command_center_resources(scope,resource) values
 ('github','Linko-teq/linkoteq-drawing-reconstruction'),
 ('github','Linko-teq/linkoteq-structural-detection')
on conflict(scope,resource) do nothing;
update public.command_center_employee_grants
 set resource=replace(resource,'dehghoon/','Linko-teq/')
 where scope='github' and resource in ('dehghoon/linkoteq-drawing-reconstruction','dehghoon/linkoteq-structural-detection');
delete from public.command_center_resources
 where scope='github' and resource in ('dehghoon/linkoteq-drawing-reconstruction','dehghoon/linkoteq-structural-detection');
