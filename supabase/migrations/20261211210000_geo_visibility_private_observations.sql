-- GEO observations: owner-only route, service-role Data API access, explicit RLS.
create table if not exists public.geo_visibility_observations (
 id uuid primary key default gen_random_uuid(),
 topic text not null check (char_length(topic) between 3 and 160),
 query_text text not null check (char_length(query_text) between 3 and 240),
 engine text not null check (engine in ('chatgpt','perplexity','google_ai','gemini','claude','other')),
 market text not null check (market in ('CA','US')),
 mention_found boolean not null,
 citation_found boolean not null default false,
 citation_url text,
 evidence_url text not null check (char_length(evidence_url) between 12 and 1200 and evidence_url ~ '^https://'),
 observed_at timestamptz not null,
 source text not null default 'manual_owner' check (source='manual_owner'),
 created_at timestamptz not null default now(),
 constraint geo_citation_requires_mention check (not citation_found or mention_found),
 constraint geo_citation_url_required check (not citation_found or (citation_url is not null and citation_url ~ '^https://(www[.])?linkoteq[.]com(/|$)')),
 constraint geo_observed_window check (observed_at >= '2025-01-01'::timestamptz),
 constraint geo_unique_observation unique (topic,query_text,engine,market,observed_at)
);
create index if not exists geo_visibility_observations_topic_date_idx on public.geo_visibility_observations(topic,observed_at desc);
alter table public.geo_visibility_observations enable row level security;
revoke all on public.geo_visibility_observations from public,anon,authenticated;
grant select,insert on public.geo_visibility_observations to service_role;
