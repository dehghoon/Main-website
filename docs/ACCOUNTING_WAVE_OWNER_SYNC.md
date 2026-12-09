# Wave owner sync — staging only
Base: PR #119. Evidence (2026-12-09): Wave Playground created invoice #1 DRAFT for CAD 1.00 in Linkoteq; the owner confirmed it in Wave UI. Existing Production Command Center probe returned two businesses and 47 accounts for Linkoteq. Server authentication/read verified; server write NOT verified.
## New scope
- Fixed Linkoteq business ID (not a secret); rejects mismatched name/ID. Legacy read-only endpoints are unchanged; new workspace never offers Personal.
- Owner-only account mapping against returned Wave accounts and existing active local chart; no automatic mapping or overwrite. Existing one-to-one uniqueness is retained, so consolidated mappings need separate design.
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
