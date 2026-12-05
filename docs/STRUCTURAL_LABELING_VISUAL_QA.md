# Structural Labeling — native studio (proposed preview)
 
The native editor at `/structural-labeling` is the single operational entry point. The former RegionKit page redirects to it. Legacy RegionKit code and contracts are retained for rollback; no external editor is required.

## Operator workflow
1. Open Drawings or Sources & access (upload permission required).
2. Select a candidate, assess suitability and start labeling.
3. Draw column, beam, or wall annotations in the existing editor.
4. Save a revision; inspect the overlay and submit for Owner QA.
5. Owner reviews, optionally saves adjudication within existing permission rules, and approves, requests revision (reason required), or rejects (reason required).
6. Recall historical revisions read-only. Approved and rejected candidates appear in Archive; do not reopen terminal workflow states. Owner approval is not dataset admission or training readiness.

## Owner work monitoring

The owner/admin with existing workspace and owner-review permissions sees the team overview before submission, including in-progress, awaiting review and revision-required counts. Each in-progress drawing displays the latest recorded employee start and the most recent employee-draft save in that cycle. Employee identifiers are resolved using the existing owner-only directory RPC; missing identity is not inferred. Selecting a drawing opens the latest persisted overlay read-only. Refresh reloads the queue and selected detail. No live presence, assignment lock, autosave or owner pre-submission adjudication is introduced. The existing assigned_to field is not populated by the checked start RPC; recorded actors are therefore shown as start/save evidence, not an exclusive assignment.

Test owner vs employee activity visibility, latest start after revision request, different start/save actors, absent draft, permission denial, and read-only pre-submission viewing.

## Invariants and verification
Existing Supabase permissions, RLS, RPC transitions, private sources, PDF-point transforms, annotation classes and GPT-7 export contracts are unchanged. The optional includeApproved query only widens the authenticated read list, not write privileges. No migration, historical apply, training, or production merge is authorized.

Run npm run test:labeling, npm run typecheck, npm run build, plus authenticated desktop/mobile preview checks before merge. Test operator and owner independently, approved history, stale selection, unsaved changes, revision-required and rejection, and GPT-7 handoff recovery.

## Prior operational workflow (historical reference)
 
# Structural Labeling Visual QA Workflow

## Scope

This document defines the Milestone 2 operational workflow for RegionKit-assisted external manual labeling and LinkoTech visual QA.

RegionKit remains an external drawing tool. There is no RegionKit API integration, no embedded RegionKit editor, and no server-to-RegionKit publish path.

The workflow does not enable model training. `enablesTraining=false`. Historical import apply and YOLO training remain outside this scope.

## Operator Flow

1. Open `/structural-labeling/regionkit`.
2. Select a Structural Labeling candidate.
3. Download the authenticated private source drawing.
4. Open the local source file in RegionKit.
5. Draw rectangles and use only these labels:
   - `column`
   - `beam`
   - `wall`
6. Export RegionKit Native JSON.
7. Import the JSON back into the LinkoTech RegionKit handoff page.
8. The existing adapter validates shapes, classes, page identity, and the validated raster-to-source-page transform.
9. Save the resulting website annotation revision.
10. Continue to `/structural-labeling` for LinkoTech visual QA.

## Visual QA

`AnnotationEditor.tsx` remains the single visual overlay implementation. The workflow deliberately reuses it instead of creating a second viewer.

The editor:

- fetches the authenticated private source through the existing Structural Labeling source endpoint;
- renders PDF or supported image sources;
- requires a validated reversible transform before labeling or GPT-7 handoff;
- renders authoritative annotation boxes in source-page PDF points;
- maps source-page coordinates to the display raster deterministically;
- supports zoom, pan, selection, and editable bounding boxes when the current workflow state permits editing;
- becomes read-only when the current role or workflow state does not permit annotation changes.

Visual QA is performed against the same private source associated with the candidate. A valid JSON structure alone is not sufficient for owner approval.

## Owner QA

Employees submit completed revisions using the existing `Submit for Owner QA` transition.

Owners review the source overlay and revision history before choosing one of the existing dispositions:

- Approve
- Reject
- Revision Required

Reject and Revision Required require a reason.

Owner approval is a governance checkpoint only. It does not imply dataset admission, training readiness, or training execution.

## Authority and Coordinates

Authoritative annotation coordinates are source-page PDF points.

A raster-only or unvalidated coordinate transform blocks the workflow from being treated as exportable. The website remains the validation and governance boundary even when RegionKit was used to draw the initial rectangles.

## Authentication and Authorization

This change introduces no new identity system and no RegionKit authorization model.

The existing LinkoTech/Supabase authentication, permissions, RLS, RPC controls, source access rules, revision controls, owner-review rules, and GPT-7 export authorization remain authoritative.

The production database and REST authorization boundaries were verified separately before this UI workflow was added.

## Routes

- RegionKit-assisted manual labeling: `/structural-labeling/regionkit`
- LinkoTech visual QA and Owner QA: `/structural-labeling`

## Validation

Run the existing Structural Labeling quality gate:

```bash
npm run test:labeling
npm run typecheck
npm run build
```

The Structural Labeling CI workflow runs these checks for relevant changes on `main`.

## Current Boundaries

- `Historical --apply = NOT RUN`
- `Milestone 3 = NOT STARTED`
- `enablesTraining=false`
- `YOLO training = NOT RUN`

No engineering calculation logic is introduced or modified by this workflow.


## Approved drawing correction / GPT-7 withdrawal — proposed integration, not enabled

The owner must be able to request revision of an approved candidate without destroying any prior annotation or decision. The website must distinguish approval from a verified GitHub handoff receipt and from GPT-7 dataset admission/training. The live database currently has legacy receipts referencing the previous repository owner, so a missing file on the new default branch is not proof of withdrawal.

Required implementation across website and GPT-7 before enabling the operation:
1. Owner-authenticated request with mandatory reason, candidate ID, immutable approved revision ID, source hash and complete handoff receipt. Record append-only withdrawal request and block new handoff/retry and consumption for that revision; serialize against in-flight exports.
2. GPT-7 must independently check all inbox paths (including legacy repository/commit), admission records, splits, dataset manifests, exports and training runs. Quarantine the exact revision, preserve source and history, and reject stale or repeated requests. Never silently delete datasets or checkpoints.
3. GPT-7 must return a durable authenticated acknowledgement tied to candidate ID, revision ID, source hash and prior export commit, with affected releases and training lineage. Already trained models need a separate remediation decision; withdrawal cannot untrain them.
4. Only after verified acknowledgement (or confirmed no handoff, including no queued or in-flight export), atomically transition owner-approved to revision-required with mandatory reason and audit trail; retire old receipt/queue without erasing history. A new approval must create a new revision-specific handoff, not reuse an old immutable package or candidate-only export path.
5. Test repeated calls, unauthorized actors, concurrent retry/export, missing legacy artifact, stale acknowledgement, and reapproval with a new revision. No training gate may accept a withdrawn revision.

Current preview includes only the accurate sent-to-GPT-7 receipt filter and a clearly disabled reopen notice. No withdrawal, reclassification, training, or destructive data operation is performed. A schema/contract change and GPT-7 consumer integration are still required before the action can be enabled.

## Integration health
Owner-only Command Center → Operations → Tools → Structural Labeling → GPT-7 Integration Health. GET diagnostics checks authenticated owner permission, approved receipt completeness (latest 20), actual GitHub identity, private current repository/branch, contract availability, manifest identity/source hash/page, referenced file existence and annotation content equality (latest 10). It never writes to GitHub, Supabase, or training state. Results and last five checks are held in the mounted component session, not persisted across reloads. Missing preview credentials remain unconfigured; no production secret is copied. Dataset admission, exact revision lineage, withdrawal and GPT-6 runtime delivery are not marked verified without independent evidence. Legacy receipt paths missing on the current branch require reconciliation. Daily labeling no longer mounts automatic preview sync or raw env diagnostics. Retry uses the existing PDF/raster recovery path only for approved pages without a completed receipt; preview retry is blocked server-side. Recall remains disabled pending the version-specific withdrawal contract. No merge or DB migration.
