-- Additive private SEO editorial workflows. No changes to publisher, access manager or existing SEO reports.
create table public.seo_page_reviews (
  website_path text primary key,
  primary_query text,
  review_status text not null default 'pending' check (review_status in ('pending','in_review','needs_changes','approved','not_applicable')),
  assigned_to text not null default 'GPT8' check (assigned_to in ('GPT8','GPT4')),
  reviewer_notes text not null default '',
  reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint seo_review_path check (website_path ~ '^/[a-zA-Z0-9/_-]*$' and website_path !~ '//|\\.\\.' and char_length(website_path)<=300),
  constraint seo_review_text check (char_length(coalesce(primary_query,''))<=180 and char_length(reviewer_notes)<=3000)
);
create table public.seo_social_links (
  id uuid primary key default gen_random_uuid(),
  website_path text not null,
  platform text not null check(platform in ('linkedin','facebook','instagram','youtube','reddit','x','other')),
  source_kind text not null check(source_kind in ('blog','news','tool','workbook','manual')),
  source_ref text,
  social_url text,
  verification_status text not null default 'needs_review' check(verification_status in ('needs_review','verified','rejected')),
  website_to_social text not null default 'pending' check(website_to_social in ('pending','verified','missing','not_applicable')),
  social_to_website text not null default 'pending' check(social_to_website in ('pending','verified','missing','not_applicable')),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint seo_social_path check (website_path ~ '^/[a-zA-Z0-9/_-]*$' and website_path !~ '//|\\.\\.' and char_length(website_path)<=300),
  constraint seo_social_url check (social_url is null or (social_url ~ '^https://[^[:space:]]+$' and char_length(social_url)<=1200)),
  constraint seo_social_verified check (verification_status <> 'verified' or (social_url is not null and verified_at is not null)),
  constraint seo_social_source_ref check (char_length(coalesce(source_ref,''))<=250)
);
create index seo_social_links_website_path_idx on public.seo_social_links(website_path);
create table public.seo_action_items (
  id uuid primary key default gen_random_uuid(),
  website_path text not null,
  title text not null,
  details text not null default '',
  assigned_to text not null check(assigned_to in ('GPT8','GPT4')),
  priority text not null default 'medium' check(priority in ('low','medium','high')),
  status text not null default 'open' check(status in ('open','in_progress','in_review','done','blocked')),
  source text not null default 'manual' check(source in ('manual','technical','search_console','social','content')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint seo_task_path check (website_path ~ '^/[a-zA-Z0-9/_-]*$' and website_path !~ '//|\\.\\.' and char_length(website_path)<=300),
  constraint seo_task_text check (char_length(trim(title)) between 3 and 180 and char_length(details)<=3000)
);
create index seo_action_items_status_idx on public.seo_action_items(status,priority,updated_at desc);
alter table public.seo_page_reviews enable row level security;
alter table public.seo_social_links enable row level security;
alter table public.seo_action_items enable row level security;
revoke all on public.seo_page_reviews,public.seo_social_links,public.seo_action_items from public,anon,authenticated;
grant select,insert,update,delete on public.seo_page_reviews,public.seo_social_links,public.seo_action_items to service_role;
-- No end-user policies: only the owner-verified server API may use the service role.
