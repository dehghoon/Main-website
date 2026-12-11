# Command Center SEO workspace

Marketing → SEO adds a private owner workspace without removing existing tabs. Reports are stored in `seo_weekly_reports`; validated Lighthouse summaries are stored in `seo_lighthouse_reports`. Anonymous users and employees cannot access these tables or routes. Credentials are never included in report JSON, HTML, GitHub artifacts or errors. Native social publishing and Windsor connections are unchanged.

## Direct Google setup (one-time owner action)

The existing Windsor Google connection cannot be exported or silently reused. No Google credential has been provisioned by this implementation. Configure server secrets in Supabase → Edge Functions → Secrets, project `xssiwlwlsyxrwdbninqe`.

For GA4 and Search Console, recommended read-only setup:

1. Use an existing Google Cloud project, enable **Google Analytics Data API** and **Google Search Console API**.
2. Create a service account and grant it **Viewer** access to GA4 property `561630872` (Linkoteq). Grant that service-account email access to Search Console property `sc-domain:linkoteq.com` with the least role that can read Search Analytics. Do not give project-wide or website write access.
3. Store the complete service-account JSON as `SEO_GOOGLE_SERVICE_ACCOUNT_JSON` in Edge secrets. Do not send it in chat or commit it. The collector mints short-lived access tokens with only `analytics.readonly` and `webmasters.readonly` scopes. Its token endpoint is fixed to Google; an input token_uri is never trusted.
4. Optional `SEO_GA4_PROPERTY_ID` overrides the known property after verification. No browser-supplied domains or property IDs are accepted.

Alternative OAuth setup for GA4/GSC: configure `SEO_GOOGLE_CLIENT_ID`, `SEO_GOOGLE_CLIENT_SECRET`, `SEO_GOOGLE_REFRESH_TOKEN`, with the two read-only scopes. Use a properly configured production OAuth client and consent screen; testing-mode refresh tokens may expire. Never reuse a social-publishing token.

For the owner's already verified Google Business Profile:

1. Request/verify Business Profile API project access and enable the Performance API. Profile verification alone does not establish API project approval.
2. Authorize the managing Google account through OAuth with `business.manage`, required by Google's performance endpoint. This integration implements only read calls, never edits, posting or review responses.
3. Store `SEO_GOOGLE_CLIENT_ID`, `SEO_GOOGLE_CLIENT_SECRET`, a separate `SEO_BUSINESS_REFRESH_TOKEN`, and the actual profile resource `SEO_BUSINESS_LOCATION=locations/<numeric-id>` in Edge secrets. Do not guess the location ID or substitute a personal location. Business uses its own token and cannot block GA4/GSC.
4. Use “Update report” after setup. Configured only proves presence of secrets; each source's saved request result proves whether data was accessible. Unknown credentials and missing permissions show a connection error, never zero activity.

## Reporting and interpretation

The common reporting window contains seven days, ending three days before the current Toronto calendar date; previous comparison is the immediately preceding seven days. Search Console requests final web-search data. Site totals are fetched separately from query/page rows; top rows and anonymized-query omissions cannot be used as exhaustive totals. CTR and position remain Google's weighted values. GA4 unique activeUsers are fetched for the whole period and are not summed from page/channel rows. Sessions per page are a dimension breakdown and may overlap; do not add them. Key events require correct GA4 key-event configuration and are not automatically sales or signups. Business impression metric categories are not unique people.

Suggestions cite the source and evidence. Low CTR opportunities use at least 50 impressions, average position 4–20 and CTR under 3%; this is a review heuristic, not proof of a defect. A 20% click drop is flagged without attributing a cause. No automatic page edits, SEO claims or ranking guarantees are made.

The independent HTML check retains five baseline URLs and, when the sitemap is available, checks up to 24 additional rotating tool, workbook, learning, knowledge, blog and news URLs each week. It checks HTTP status, title, description, canonical, H1, presence of image alt attributes and Open Graph title/image, but cannot assess the quality of alt text, actual indexing, backlink quality or internal link health. Results report coverage, not a full-site pass. It is explicitly not Lighthouse, full indexing coverage, backlink analysis or Core Web Vitals field data.

## Free Lighthouse audit

`.github/workflows/seo-weekly-audit.yml` runs the free open-source Lighthouse 13.6.0 CLI on three fixed URLs (Home, Tools, Blog) and two rotating public landing pages each week, mobile and desktop, uploading only `summary.json` as `linkoteq-seo-lighthouse` (90-day retention). GitHub Actions execution is subject to the repository/account's included minutes; no paid SEO API is required. No Google/private analytics secrets enter the workflow. The dashboard imports the artifact over the existing server-side GitHub integration, validates destinations, score ranges and schema, and caches it in the private table. Signed blob downloads never receive the GitHub token. Laboratory scores are not ranking scores or a replacement for field data. Failed page/device runs remain visible and never become zero scores.

Lighthouse runs on GitHub's own weekly schedule (Monday 10:00 UTC, before the Toronto report), and on main pushes affecting the audit workflow/script. This does not require Actions-write permission on the website token. Artifact import needs only Actions-read; verified live. Manual dispatch needs Actions-write: if unavailable, the page explicitly offers the native GitHub workflow link, without claiming a job was started.

Manual buttons: Update report; Start technical audit; Retrieve audit result. An atomic one-hour claim avoids duplicate CI runs. Report refresh claims have a ten-minute cooldown and recover abandoned runs after that interval. Server-side collection and reconciliation never publish or alter the website's content.

## Weekly execution

A separate authorized ChatGPT weekly SEO task calls the private Google collection endpoint and imports the already scheduled main Lighthouse artifact. It checks timestamps and never labels an old artifact as this week's new audit. It uses the existing Vault `marketing_publisher_service_jwt` server-side via pg_net, never prints its value, and never upgrades a plan or disconnects Windsor accounts. The website POST route accepts verified service-role runner JWTs in addition to the normal owner flow; decoded claims alone do not authorize a runner. GET remains owner-only. The scheduler operates even while the Command Center is closed. Partial reports remain available when Google access is not configured. This does not change the existing website/LinkedIn feedback task.

## API references

- https://developers.google.com/analytics/devguides/reporting/data/v1/quickstart
- https://developers.google.com/webmaster-tools/v1/how-tos/authorizing
- https://developers.google.com/my-business/reference/performance/rest/v1/locations/fetchMultiDailyMetricsTimeSeries
- https://github.com/GoogleChrome/lighthouse

## Product and workbook inventory
The owner SEO workspace includes a searchable inventory of Home, AI landing, eight tool landings and catalog workbook routes. Suggested target phrases are not verified search volumes or editorial approvals. Exact canonical URL matches use the selected saved Search Console report; absent rows remain unavailable, not zero. GPT8 owns individual editorial review and GPT4 implements approved changes. Existing owner access, report collection and publishing remain unchanged. Next increments: published blog/news inventory, persisted audit and task status, verified social permalink mapping, page/query pairs and 28/90-day reports, sitemap-wide lightweight checks and rotating Lighthouse coverage.

## Product, workbook and social SEO work queue (reviewed extension)
The SEO owner UI draws its suggested search-target inventory from the current public tools and workbook catalog and adds published article and index routes from Supabase. The inventory is not evidence of indexing, keyword research, accessibility compliance or individual editorial approval. Search Console rows are normalized to Linkoteq HTTPS URL paths; absent data remains unavailable. New collectors request 7-day page/query pairs and 28/90-day page rows, with capped rows and optional failure isolation. Do not sum truncated per-page query values into site totals.

The additive migration `20261211122000_seo_page_reviews_social_links_tasks.sql` creates three **service-role-only, RLS-enabled** tables:
- `seo_page_reviews`: editorial intent, primary query, evidence notes, owner GPT8/GPT4, status and review date.
- `seo_action_items`: scoped work requests and their priority, GPT owner, source and status. No automatic page modification follows a task.
- `seo_social_links`: a relevant website path, source provenance, a public external social permalink, independent publication verification and observed link directions.

Read and editorial write access is provided only through the existing Command Center owner-authenticated SEO endpoint. The existing verified service-role scheduler may still refresh and synchronize audits, **but may not write the new editorial tables through the website API**. The new tables have no anon/authenticated RLS policies and are never queried directly from browsers. Do not place Google credentials or service-role keys in browser output.

Social publication candidates derive from existing blog and AI-news publishing records without modifying publishers or scheduling. Blog records with an external post ID but no saved URL are **not** assigned a guessed permalink. AI-news records with URLs are restricted to trusted platform HTTPS hosts and still require editorial confirmation. A verified external link can appear server-rendered on related public blog, tool and workbook pages; unverified, failed, uncertain and private records never appear. A verified URL does not itself prove a reverse backlink from the social platform; owners record each direction separately.

For product pages generated ahead of time, social links are refreshed through timed revalidation. Blog/workbook pages are already dynamic. News cards already carry platform links from the verified news feed. Do not promise instant two-way linking when a platform does not provide a usable permalink or a publication fails.

Before any production release: run `npm run test:command-center`, `npm run typecheck`, SEO/editorial suites and the Vercel preview build; apply the additive Supabase migration in coordination with the website deployment; verify owner API, anonymous denial, and that no publication, historical article dates or Access Manager rule changed.


## Competitive SEO reporting
Use GET `/api/admin/access-manager/competitors` with the existing owner or verified service-role runner authorization. This reads stored market reports, monthly visits and validated Lighthouse artifacts; it does not trigger paid queries. POST audit remains owner-only. Compare CA/US separately, record source dates and missing coverage, distinguish estimated organic traffic from all-channel visits and measured GA4/GSC. Use up to five evidence-backed opportunities in weekly reports and existing SEO action items; owner editorial writes retain existing authorization. Track outcomes at 7/28/90 days. Do not interpret absence from sampled keywords as absence of rankings.

## Keyword investment gate
Weekly GPT8 reports must read keywordOpportunities from the private competitors GET endpoint. Use country-specific 28-day GSC average position, impressions, canonical page and cached exact-query monthly volume. Never substitute impressions for market volume. Score weights: volume 30, position 25, relevance 20, conversion potential 15, inverse difficulty 10. Unknown criteria remain unknown; report bounds and coverage. GPT8 must justify qualitative scores with dated evidence, not invent difficulty or conversion rates. Recommend at most five candidates; prioritize positions 11–20, then 21–30, subject to demand and product fit. Report incremental click scenarios separately from measured outcomes. Reuse cached data and request explicit owner approval for each priced batch; charging the account is not approval to spend. Current DataForSEO balance reported by owner is USD 1; no automatic paid calls. GPT4 implements approved page improvements and tracks 7/28/90-day outcomes. No guaranteed first-page rankings.

## Dual SEO + GEO
GPT8 maps each primary keyword to 3–5 candidate conversational engineering prompts (not measured demand). Record market, intent, cached volume, GSC evidence, and actual AI search observations: platform, exact prompt, date, locale, cited URLs, brand mentions and competitors. Unavailable tests are untested, never zero. Separate citations from mentions; report denominators and repeatability. No fabricated citations or paid requests. GEO score weights: citation gap 25, product relevance 25, technical readiness 20, commercial value 20, independent evidence 10. Missing evidence yields bounds, not a final score. Editorial priority = 60% SEO + 40% GEO only when both complete; paid DataForSEO gate remains SEO-only and owner-approved. GPT4 implements answer-first factual sections, relevant tables/workflows, verified code editions, units and benchmark limitations, truthful availability, appropriate visible-content JSON-LD, semantic internal links and crawler checks. No guaranteed AI citations, fake reviews, forum spam or unsupported product claims. Initial topics: PDF-to-model (development), NBCC 2020 snow load, CSA S16:2019 W-section. Use existing weekly reporting and approval workflows; no new paid automation.

## Linkoteq Business Agent
Public owner-provided link: https://chatgpt.com/b/linkoteq. GPT8 includes available Brand Insights and Agent Insights in existing weekly GEO reports, recording date range, source and missing data; use manual owner-provided exports/screenshots until an authorized integration exists. Agent preview citations are not public AI search citations. GPT4 keeps public product facts, access conditions and agent knowledge aligned, with owner publishing Business Hub updates. Use organic links only; no ads, paid API or product feed with fictitious prices. Do not send private project information to the agent.
