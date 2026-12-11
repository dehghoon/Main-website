# Linkoteq SEO and Social — development requirement

Before creating or changing any public tool landing page or published article, read the current approved SEO contract at `dehghoon/Main-website/contracts/marketing/seo-social-standard-v1.json` on main. GPT-8 owns marketing requirements; engineering tool maintainers (including GPT-3/GPT-4) implement them in their own repositories. Do not change GPT plugins or Structural Core.

For new public tool pages: unique title and meta description; absolute canonical; Open Graph title, description and URL; discoverable robots.txt and sitemap.xml; truthful readiness status (Trial/Beta), appropriate registration/request-access CTA; no claim of verified calculations without evidence. Keep actual tool execution gated by existing Access Manager policies. For new published articles: SSR-visible title and description, canonical, BlogPosting structured data with real dates, OG image, relevant internal links and CTA. Avoid invented ratings/prices.

Run the repository SEO check on pull requests. Fix failing SEO checks before release; do not disable unrelated engineering CI or bypass branch protection. The SEO contract is versioned independently from Structural Core.


## AI structural engineering topic cluster — GPT4 and GPT8
For every new or changed public page, GPT4 must audit search intent, unique title and description, canonical, social metadata, descriptive image alt, indexability, sitemap, applicable truthful schema and crawlable contextual internal links before release. Reserve the primary AI Structural Engineering intent for /knowledge/ai-structural-engineering; assign distinct supporting intents to related tools, articles and news. GPT8 must include a relevant contextual link with descriptive varied anchor text in related drafts and propose relevant social links. Avoid keyword stuffing, unrelated links, duplicate titles and unsupported capability claims. Verify routes and SEO CI; measure GSC page/query results over 7/28/90 days. Historical content changes require a separately approved editorial audit; never trigger republication or alter original publication dates.

Homepage search intent: prioritize Linkoteq brand, structural engineering software and online engineering tools. Keep the AI landing page focused on specialist AI queries. Link both ways naturally; do not redirect specialist organic visitors to Home. Track landing-page conversions separately.
