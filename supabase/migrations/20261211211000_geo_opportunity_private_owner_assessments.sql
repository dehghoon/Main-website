-- Evidence-backed owner qualitative GEO opportunity assessments. No public roles.
create table if not exists public.geo_opportunity_assessments (
 id uuid primary key default gen_random_uuid(),
 topic text not null check (char_length(topic) between 3 and 160),
 market text not null check (market in ('CA','US')),
 product_relevance numeric(5,2) check (product_relevance between 0 and 100),
 technical_readiness numeric(5,2) check (technical_readiness between 0 and 100),
 commercial_value numeric(5,2) check (commercial_value between 0 and 100),
 independent_evidence numeric(5,2) check (independent_evidence between 0 and 100),
 evidence_url text not null check (char_length(evidence_url) between 12 and 1200 and evidence_url ~ '^https://'),
 assessor_notes text not null check (char_length(assessor_notes) between 20 and 3000),
 source text not null default 'owner_review' check (source='owner_review'),
 assessed_at timestamptz not null default now()
);
create index if not exists geo_opportunity_assessments_topic_date_idx on public.geo_opportunity_assessments(topic,market,assessed_at desc);
alter table public.geo_opportunity_assessments enable row level security;
revoke all on public.geo_opportunity_assessments from public,anon,authenticated;
grant select,insert on public.geo_opportunity_assessments to service_role;
