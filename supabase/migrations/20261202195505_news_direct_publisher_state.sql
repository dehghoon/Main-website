-- Additive, owner/service-only state for native API containers and reconciliation.
alter table public.news_manual_dispatches add column if not exists provider_state jsonb not null default '{}'::jsonb;
comment on column public.news_manual_dispatches.provider_state is 'Direct provider phase and opaque media/container IDs only. Never tokens, headers, signed upload URLs or response bodies.';
