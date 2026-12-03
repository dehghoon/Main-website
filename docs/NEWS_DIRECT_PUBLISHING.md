# Direct social publishing for the news workspace

The existing owner-only news workspace keeps its image/video batch buttons and per-platform copy. `news-manual-publish` now calls Meta and LinkedIn directly. Windsor is the alternate provider after missing direct credentials or a definitive authentication/permission rejection, using the same approved copy, media and company accounts. Timeouts and ambiguous writes never trigger fallback. This does not change the independent blog worker, editorial schedule, or historical publication rows.

## One-time account setup

Configure values in [Supabase Edge Function Secrets](https://supabase.com/dashboard/project/xssiwlwlsyxrwdbninqe/functions/secrets), not in Vercel's browser variables, GitHub, a chat, or a news request body:

- `META_PAGE_ACCESS_TOKEN`: Page access token for the actual Linkoteq Page. The issuing Meta application/account must have applicable Page and Instagram publishing permissions.
- `FACEBOOK_PAGE_ID`: verified Linkoteq Page ID (previous integration used `1469341496252250`; verify ownership before configuring).
- `INSTAGRAM_ACCOUNT_ID`: connected professional account ID (previous integration used `17841466780429234`; verify current Page association).
- `META_GRAPH_VERSION`: default `v25.0`, explicitly configurable; update only after checking supported Meta versions.
- `LINKEDIN_ACCESS_TOKEN`: token for an authorized administrator of the Linkoteq organization, with approved organization publishing access (`w_organization_social`). Readback also needs the applicable organization/post read permissions.
- `LINKEDIN_ORGANIZATION_ID`: verified organization ID (previous integration used `10945024`).
- `LINKEDIN_API_VERSION`: default `202609`, configurable and subject to LinkedIn sunset dates.
- `NEWS_DIRECT_PUBLISH_ENABLED`: set to `true` only after the intended accounts and direct permissions are configured. Absence safely blocks new sends.

Tokens held by Windsor are not automatically available to this application. Meta developer app setup and LinkedIn Community Management API access/approval may be required. Long-lived credentials still expire or can be revoked; renew them in the server secret store. Configured status does not prove write permission. The owner-facing connection check only verifies account identity/read access; a real approved publication is required to prove publishing access.

## Apply and verify

1. Apply the additive `news_direct_publisher_state` migration; existing RLS and service-role grants remain in effect.
2. Deploy both `index.ts` and `direct.ts` together as `news-manual-publish`, retaining `verify_jwt=true` and service-role checks inside the function.
3. Deploy the website route and workspace changes. Use the in-page account check. Missing credentials leave a dispatch in draft; they do not consume its idempotency key.
4. On one specifically owner-approved story, check each exact platform ID and returned permalink, image/video content and caption, website card and separate `social_links` / `video_links`. Do not claim this acceptance test has happened from unit tests, configuration status or HTTP 200 alone.

## Lifecycle and failure recovery

Draft → atomic processing claim → native media preparation → waiting-media → atomic checking claim → publishing → submitted with final external ID → verified permalink / website reconciliation.

Instagram uses five child containers plus a carousel, or a Reel container. LinkedIn uses the Images/Videos API, ordered video part uploads and finalizeUpload, then Posts API. Facebook publishes a collage photo or Page video. A Facebook Page video is not represented as a guaranteed Reel. Public image bytes must be JPEG and video bytes MP4, within the existing workspace limits; only the story's first-party media URLs are accepted. Upload URLs from LinkedIn are checked before use.

While the workspace is open, already-approved waiting containers are checked every ten seconds. Closing the page pauses this continuation; reopening it resumes waiting containers. This is not a new unattended scheduler. The owner can also use the result-check button. Concurrent continuation requests cannot both claim the same waiting phase.

Unknown final creation outcomes must be reconciled against the actual platform; no blind retry or fresh duplicate dispatch is allowed. A persisted external ID permits read-only permalink lookup. For an unknown outcome without a final ID, the owner may confirm the exact existing post URL via the existing verification flow. A hung preparing/checking/publishing phase requires operator investigation; it is never silently reset to draft.

If a post ID was saved but card reconciliation failed, the existing dispatch remains submitted and can be reconciled without reposting. Existing published images are not replaced by video URLs. The function never accepts account IDs, access tokens or arbitrary media destinations from browser requests.

## Primary API references

- [Instagram publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing)
- [Facebook Page photos](https://developers.facebook.com/docs/graph-api/reference/page/photos/)
- [Facebook Page videos](https://developers.facebook.com/docs/graph-api/reference/page/videos/)
- [LinkedIn Images API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api)
- [LinkedIn Videos API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api)
- [LinkedIn Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api)

Tests use mocked providers and do not publish content. No credentials or verified live platform delivery are included in source control.

## Windsor fallback (v1.6)

Uses the existing server-only `WINDSOR_API_KEY`. No browser token or destination is accepted. The actions API is discovered before each fallback write. Native publishing remains first; missing direct credentials (while the enable flag is on), explicit Meta OAuth/permission errors or explicit LinkedIn 401/403 errors allow one Windsor attempt. Invalid media, generic errors, timeouts, malformed receipts, existing unknown dispatches and saved external IDs never permit an automatic resend. A Windsor timeout or success without one validated final post ID stays unknown for manual reconciliation. LinkedIn processing responses remain unknown and are not retried automatically.

The image path preserves the five-image Instagram carousel and the Facebook/LinkedIn collage. Video uses each connector's discovered create_video_post action. Company destinations are fixed to the already connected Linkoteq accounts. Final IDs, provider and links are recorded in the same dispatch. No change to blog scheduling.

Windsor analytics quota counts all connected accounts; selecting only GA4 in a query does not restore reads when the team is over quota. Do not disconnect social publishing accounts merely to free analytics capacity.

References: https://windsor.ai/api-documentation (Write actions); https://mcp.windsor.ai/docs.
