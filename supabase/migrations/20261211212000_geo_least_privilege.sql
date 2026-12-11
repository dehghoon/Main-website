-- Restrict private GEO tables to append-only reads and inserts by the server service role.
revoke all privileges on public.geo_visibility_observations, public.geo_opportunity_assessments from service_role;
grant select, insert on public.geo_visibility_observations, public.geo_opportunity_assessments to service_role;
