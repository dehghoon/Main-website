# Employee, Timesheet and Payroll workflow redesign

Owner request: centralized employee compensation and manager assignment; monthly / twice-monthly pay schedule; manager review, comments, reject and approve before showing work in payroll; professional branded PDF; outstanding net salary owed to employee until actually paid.

## Accounting boundary
An approved but unissued draft does not create a posted expense. On controlled issuance, debit wages expense and employer payroll contributions, credit 2100 Wages payable (employee subledger) and the CRA liabilities 2110/2120/2130/2140. The employee sees a **receivable** from the company, but the company's ledger records a **payable**. Actual bank payment debits wages payable and credits cash; never duplicate the expense. CRA remittance is separate. Wave remains the official ledger until its manual posting and reconciliation workflow is explicitly verified. Prepared/issued/paid are distinct states; only actual paid dates update YTD. No bank or CRA payment initiated by software.

## Rollout constraints
- Default manager is the verified auth user dehghani.pmp@gmail.com, effective for every employee without an override; only a verified manager/admin may review assigned employees. Manager assignment must never grant owner access or expose salary/TD1 to reviewers.
- Review source snapshot, audit action, comments and reviewer; approval is period-specific. Reject/comment must not accidentally allow payroll; edits invalidate approval; lock after prepared/issued. Existing legacy approvals preserved and re-reviewed in new workflow.
- Employee setup holds effective-dated agreement, pay schedule, CPP (CPP2 calculated automatically from threshold, not a separate elective rate), EI, TD1/TD1ON and explicit eligibility. No invented payroll amounts or tax history. Year-specific tax review and evidence required.
- Monthly first-day payroll: work month paid on first of following month. Twice monthly: explicit half-month periods, 1st and 16th payment dates, 24 periods/year, distinct event keys, approval snapshots and year rollover. Existing month-key/12-pay engine and SQL must not be reused for twice-monthly issuance until migrated and tested.
- Professional draft layout uses exact official site logo, employee, period, proposed date, gross/net, deductions, employer portion, approval hours and source. Statutory employer name and all applicable required wages/rates/vacation information must be confirmed before official issuance. No unofficial draft marked issued.
- Employee-facing pay statements/payables must be owner- or employee-scoped; no unrestricted financial list. No SIN or banking details in application or PDF.

## Monthly scope and accounting issuance
Only monthly first-of-next-month schedule is selectable. Issue internal journal after owner confirmation, on or after scheduled date. Full actual settlement in same calendar month posts debit 2100 / credit 1010 or 1030 and appends actual pay-date YTD atomically. No partial settlement or cross-month correction yet; do not invent dates or amounts. PDF remains marked draft, not a statutory issued statement. Wave separate/manual. Accounting recognition uses scheduled pay date; prior-month accrual adjustments require accountant review.
