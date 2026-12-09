# Ontario payroll engine — staged shadow implementation

## Source and scope
This implementation is based on the saved Linkoteq Deep Research report, 2026-12-09, specifically T4127 editions 123 (July 2026) and 124 (January 2027). CRA source links are attached to rate sets in rates.ts. The report includes contribution rates and caps and truncated period CPP exemptions. It does not contain the complete official federal/provincial bracket constants, annualization factors, TD1 tables, Ontario health premium/reduction schedules or independently captured PDOC output. Direct web verification is unavailable in the current session.

- No external dependencies, no bank integration, no AI calls, no secrets.
- Only ordinary regular cash earnings, Ontario, unchanged full-year contribution eligibility, standard employer EI, explicit year-to-date history.
- Select rate by **pay date**, not work month. 2027 set expires conservatively June 30 pending mid-year CRA review.
- All monetary operations use integer cents or scaled BigInt. CPP exemption truncated to cents. Contributions rounded half-up, capped using YTD.
- CPP2 uses the portion of the current pay within the YMPE–YAMPE band.
- Owner/employee EI exemption is explicit, never inferred from job title.
- Tax primitives accept supplied parameters and preserve scaled sub-cent precision. They are building blocks, NOT a completed T4127 withholding engine. No fabricated tax constants or default claims are shipped.
- Shadow result always returns null income tax/net/remittance and canFinalize=false. Existing owner-reviewed PDOC workflow remains authoritative.
- YTD is explicit, caller-supplied **for preview only**; nextYtd is an output, not a finalized ledger write.
- Do not use a shadow result to issue a statutory statement, post an accounting entry, update live YTD, transfer to Wave, or pay CRA.

## Release gates
1. Acquire complete official T4127 tables and formula text for each effective date; record source and hash. Verify every parameter and special rounding operation.
2. Implement full annualization and credit formulas, including TD1/TD1ON components, CPP base credit/additional deduction, EI, Ontario tax/surtax/reduction/OHP, bonus/retro, special earnings and unsupported-case guards.
3. Independent PDOC golden fixtures captured from the official calculator with pay date, profile, YTD and expected results. No scraper dependency and no synthetic cases labeled official. Test penny-level results including thresholds, 2026/2027 rollover, EI exemption, all supported periods, midyear employment and special cases before expanding scope.
4. Persist private authoritative YTD events and rate snapshots, opening balances verified against existing pay records, transaction-locked finalization, immutable adjustments and reversal, RLS/role checks. Shadow preview never changes balances.
5. Integrate approved calculations with private payslip, balanced payroll accrual, CRA remittance draft and reconciliation. No bank or CRA direct payment, no unsupported Wave journal mutation.
6. Review employee tax/employment profiles and official remitter status before production use.

The tests included with this PR validate arithmetic, guardrails and synthetic cases. They do NOT establish legal or PDOC equivalence. The owner-only existing payroll-draft route accepts shadow_calculate using server-verified compensation and current approved time. The UI displays the separate preview, never writes history or copies deductions into the manual PDOC path. The official fixture manifest is contracts/command-center/payroll-pdoc-validation-v1.json; it intentionally contains zero official cases. Existing PR #123 is the stacked base; no production migration or release is requested by this change.
