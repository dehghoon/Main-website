# Command Center GitHub maintenance

The owner-only GitHub tab covers all repositories in the tool registry, plus Structural Core, Structural Detection, and 2D Analysis. Main Website is included through Structural Labeling. Repositories are deduplicated. Failed or incomplete reads are never represented as zero or proof of inactivity.

## Evidence and recommendations

Inventory lists open PRs and branches, default-branch identity, protection flags, and open PR associations. Inspecting an item retrieves its current head and current default-branch SHA, ahead/behind counts, head commit date, and current CI. PR inspection also compares files changed on main since divergence with PR files. Overlap indicates review risk, not proof of semantic replacement; GitHub file lists can be truncated at 300 and are labeled accordingly. PR inactivity over 30 days is a review cue, never a deletion rule.

Training data, Core semantics, and engineering calculations are not changed by this feature.

## Actions

All actions require the existing confirmed-email Command Center owner authentication. Client-side controls do not grant authority. Repositories are allowlisted server-side. Every action re-reads evidence and rejects changed head/default SHAs.

- Close PR: explicit item confirmation and a review reason. Closing does not delete its branch.
- Delete branch: complete branch/PR evidence, no open PR, not the default/protected branch, and either no unique commits or proof that exactly the current head was merged into the current default branch. This supports squash-merged branches without treating age as evidence. Foreign branches are never deleted.
- Merge PR: explicit review confirmation, same-repository PR targeting its default branch, non-draft, ahead > 0, behind = 0, GitHub clean/mergeable state, completed current-head checks/statuses with no failures, and at least one recorded check/status. GitHub remains responsible for repository protection/ruleset enforcement; a rejection is not bypassed. No force-push or direct commit deletion exists.

GitHub mutations are separate API operations, not an atomic transaction with the preceding reads. Merge uses GitHub's expected-head SHA guard. Review and act while other writers are idle; protection/strict required checks should remain enabled. GitHub records the credential actor and the server emits a structured action record including review reason and reviewed SHAs. Vercel log retention applies; a durable business audit table is not implemented here.

## Credentials and deployment

- `COMMAND_CENTER_GITHUB_READ_TOKEN`: server-only GitHub read credential for the registered repositories, including private repositories where needed. Without either read or fallback credentials, public anonymous reads may work but GitHub rate limits are much lower; private repositories show unavailable.
- `COMMAND_CENTER_GITHUB_WRITE_TOKEN`: dedicated server-only credential, preferred for in-app actions. Grant only repository permissions needed for PR close/merge and branch deletion, with access limited to the registered repositories. GitHub policy remains authoritative. Do not place either credential in `NEXT_PUBLIC_*`, client code, URLs, or repository files.

Until a write credential is provisioned, action buttons remain disabled and GitHub links remain available for native review. The UI does not claim connected write access just because the ChatGPT GitHub connector can write. At the owner's request, the existing server-only `GPT7_GITHUB_TOKEN` is used as a fallback for reads and writes when dedicated credentials are absent. Its value is never read back or sent to the browser. Credential presence enables the controls but does not prove repository permissions: GitHub rejects operations outside the token's actual grants.

Set credentials through the deployment provider's secret settings and redeploy. No real cleanup actions are executed as feature validation. The policy and mocked mutation tests cover stale PRs, changed revisions, protected/active/unmerged branches, missing CI, missing confirmation and missing credentials.

Run `npm run test:command-center`, `npm run typecheck`, `npm run test:marketing-seo`, and `npm run build` before release.
