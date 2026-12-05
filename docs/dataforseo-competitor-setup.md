# DataForSEO competitor market integration (disabled by default)
This draft uses DataForSEO Labs ranked keywords, not total website visits. Organic estimated traffic (ETV) is a provider model. Country-specific English Google results only. Up to 100 organic keywords per domain/market, at most 22 paid requests per scheduled run; product-specific URLs are skipped because domain-wide results would be misleading. No retries; first provider error stops subsequent requests. Backlinks and total traffic are not included. Verify current provider pricing and schema before enabling. No monetary hard cap is implemented; the account should have an agreed spend limit.
## Private storage setup (DB owner, review before applying)
Run the following in the existing Linkoteq Supabase project SQL editor after verifying the target project. Do not expose this table to anonymous/authenticated clients.
```sql
create table if not exists public.competitor_market_reports (
 generated_at timestamptz primary key,
 payload jsonb not null
);
alter table public.competitor_market_reports enable row level security;
revoke all on public.competitor_market_reports from public, anon, authenticated;
grant select, insert, update on public.competitor_market_reports to service_role;
```
## Configuration
Create API credentials at https://app.dataforseo.com/ (API login/password, not a browser password).
Configure GitHub Actions repository secrets DATAFORSEO_LOGIN, DATAFORSEO_PASSWORD, DATAFORSEO_REPORT_SECRET. Configure the same random 32+ character DATAFORSEO_REPORT_SECRET on the production Vercel project (server-only, no NEXT_PUBLIC prefix). Deploy and test private HEAD storage check before enabling. Keep DATAFORSEO_ENABLED repository variable unset or false until pricing and budget approved; set true to enable Wednesday scheduled collection only. Never include credentials in code or chat. Manual Lighthouse and push runs incur no DataForSEO charges. The public GitHub artifact contains Lighthouse and public-page evidence only. The owner-only Command Center reads market data from Supabase. Disable via variable immediately if needed.
