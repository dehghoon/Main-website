# Scoped employee access

Owner: Command Center → Employees → employee repository and Operations access.
Employee: /employee/operations (also linked in the authenticated employee menu).

Grants are independent:

- Operations: off/on per tool; only assigned tool snapshots are returned by the server. This is visibility into the current tool workflow, not permission to change engineering data or approve a release.
- GitHub through Command Center: 0 none, 1 inventory/progress, 2 inspect current diff, 3 close PR / delete eligible branch, 4 merge eligible PR. Levels are cumulative and per exact repository. Existing mutation safeguards remain mandatory.
- Native GitHub access: a separate owner-only operation by GitHub username and repository. It neither grants nor revokes Command Center rights. Confirm the employee's GitHub identity before applying a change. Pending invitations are labeled pending, not active access.

Database migration adds a constrained resource registry, employee grants and immutable-to-clients audit events. RPCs validate the verified owner for writes and the current trusted employee role for reads. No table access is granted to anon/authenticated; RLS is enabled as defense in depth. No existing employee is granted access by migration. Revocation is checked on the next API request. Extending the tool/repository registry requires an additive migration as well as application registry changes.

The owner routes for employee administration, Core approvals, customer records and marketing remain owner-only. Employee navigation is not authorization; every data/action endpoint checks the JWT and exact resource grant independently. Never use user-editable metadata to grant access.

## Native GitHub prerequisites

`COMMAND_CENTER_GITHUB_ADMIN_TOKEN` must be a server-only secret authorized to manage collaborators for the selected repositories. The existing server-only `GPT7_GITHUB_TOKEN` is used as a fallback, as authorized for the Command Center. The repository response must report admin rights before any collaborator change, and GitHub independently enforces token grants. Without either token, native mutation controls are disabled with an explanation and a link to GitHub settings. The ChatGPT GitHub App connector does not provide administration access.

The current repositories belong to a personal account. Per GitHub's documented personal-account model, supported collaboration is write access; Read/Triage/Maintain/Admin role selection is rejected rather than silently upgraded. Full granular roles require organization-owned repositories. No organization transfer is performed by this feature. Removing collaboration from a public repository cannot remove public read access. Existing organization/team/inherited access is not managed here.

Native changes are recorded by GitHub and safe structured server logs; database grants/revokes have durable database audit events. Runtime log retention applies to native events. No real collaborator invitation/removal is used as a test.

Verification: Command Center tests include resource/level isolation, missing storage, spoofed metadata, revoked employee role, owner-only RPC writes, grant/revoke and audit. A transaction-rolled-back production test verifies grant/read/revoke without leaving employee grants behind.
