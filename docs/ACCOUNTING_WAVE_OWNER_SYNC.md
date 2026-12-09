# Wave owner sync — staging only
Base: PR #119. Evidence (2026-12-09): Wave Playground created invoice #1 DRAFT for CAD 1.00 in Linkoteq; the owner confirmed it in Wave UI. Existing Production Command Center probe returned two businesses and 47 accounts for Linkoteq. Server authentication/read verified; server write NOT verified.
## New scope
- Fixed Linkoteq business ID (not a secret); rejects mismatched name/ID. Legacy read-only endpoints are unchanged; new workspace never offers Personal.
- Owner-only account mapping against returned Wave accounts and existing active local chart; no automatic mapping or overwrite. A staged follow-up migration permits explicit many-to-one consolidation only for active revenue/expense accounts of the same class, group, normal balance and currency; audit is atomic. The owner must verify remote account purpose manually; the provider read currently returns only names and IDs. Control accounts cannot be consolidated. No automatic mapping.
- Owner-only local single-line CAD invoice draft, explicit no-tax confirmation, existing customers/sale products only; no real tax calculation. Local approval, separate confirmation for Wave DRAFT transfer; no send/payment/approval in Wave.
- Transfer disabled by default unless WAVE_DRAFT_WRITE_ENABLED=true. Do not enable in Production until reviewed, migrated and tested. Atomic claim prevents retry of same draft, including unknown outcomes. Unique local invoice number is used for manual reconciliation, which only checks returned invoice page; not proof of absence or full ledger reconciliation.
## Acceptance before release
1. Run npm ci, npm run typecheck and npm run test:command-center; review new tests and security.
2. Verify provider input constraints (custom invoice number length, date, decimal, taxes), pagination and account class compatibility. Confirm tax treatment with owner. Review legacy read endpoints separately.
3. Apply additive migration only after review, verify RLS and no existing data changed. No migration applied by this branch.
4. Deploy with transfer flag absent; validate owner/denied access, mappings and local draft workflow.
5. Do NOT create a second live invoice without explicit owner approval. Existing invoice #1 remains untouched. Verify production server write separately only with approved test scope; reconcile uncertain outcomes manually.
6. Journal/expense/payroll transfer and complete reporting remain blocked until official API operations and accounting semantics are verified. Do not treat a generic journal as an invoice or post duplicate revenue.
No token extraction, no new credentials, no merge or explicit deploy.

## Consolidation release gate
The production catalog showed 73 active local accounts, 47 Wave accounts (owner UI), zero mappings. Do not assume every account must map. The staged mapping migration and isolated PGlite tests require CI acceptance before any live schema change. Bank, receivable, payable, liability, equity and tax accounts must remain distinct or unmapped; no automatic mapping, account creation or financial posting. The RPC requires the server to verify the Wave account belongs to Linkoteq; it does not contact Wave itself. Existing legacy read endpoints remain read-only. Browser roles cannot execute the RPC. Service role is trusted and must never be exposed. Full CI and actual provider schema remain release gates.
