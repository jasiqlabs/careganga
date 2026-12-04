# Department, Branch and Finance combined reference review — 2026-12-02

Base: merged feature commit 41eb1ccb9f801208fe58c742f674bd936cc67571. Work stays on feature/careganga-finance-reference-ui-20261202.

## Reference review
Both supplied desktop recordings were reopened and sampled at five-second intervals (approximately 71 seconds for department/branch and 177 seconds for finance). Key forms were inspected at larger size. Mobile is a responsive adaptation of the desktop reference, not a captured client mobile UI.

| Reference screen | Source implementation / changes | Remaining verification or gap |
|---|---|---|
| Departments directory, editor and detail (0–25s) | Existing three-stage approval, team, project and compliance flows retained; backend staffing rank, mobile KPIs and activity cards improved | Rendered layout, all role and document flows |
| Branch directory and registration (30–65s) | Existing seven-stage workflow retained; filter reset, date validation, status segments, stale-read guards, mobile type/state/district/block selectors | Regional geography concept not independently modeled; GPS, upload and approval runtime |
| Voucher register and create (0–20s) | Scoped branch/project/expense-category filtering and labels; existing draft/approval/posting protections retained | Reference vendor/GST/address, invoice/reference fields, employee/designation/ITPA, unit/tax-percent fields and exact form arrangement require further mapping |
| Finance dashboard (21–72s) | Existing scoped summaries, date filters, charts and approval counts retained | Project/payment-mode and payroll-specific dashboard mapping; visual parity |
| Accounts (72–90s), ledger (90–117s) | Existing account filters/charts and entry details retained | Live data, reconciliation and permissions |
| Invoices and Staff Allowance (120–150s) | Separate managed HR allowance and personal requests; managed source filter and original claim reconciliation/voucher flow | Role/approval/payout runtime and exact table/card layout |
| Expense Management (150–162s) | Android managed register, pagination, request-key protection and original payable/payout workflow | Live approval/retry and settlement |
| Budgets (162–176s) | Department/project filter and approved department totals use canonical project mapping from 10021; unmapped shown separately | Test current association, branch transfer, unmapped budgets and utilization after reversal against PostgreSQL |

## Checks executed
28/28 source contract checks against actual remote files at 32aa105714a46fc966ba116e554e175195e3dfcf. Persisted in scripts/department-finance-reference-contract.test.mjs; run with node --test scripts/department-finance-reference-contract.test.mjs. These are source assertions, not compiled or runtime tests. No new schema needed for this batch; the merged branch already contains the project-to-department migration.

## Local acceptance gate
- Apply merged migrations to a disposable/test database, then check schema and seeded data.
- Build backend, web and internal Android; run existing module and integration suites plus the new source suite.
- Verify departments, teams, committees, branches, geographic hierarchy, project mapping, uploads, review and permissions as admin/manager/staff and denied roles.
- Verify voucher filter combinations and pagination, draft/submit/approve/post, immutable revisions, cash/bank verification and retry safety; verify budgets and approved department totals without double-counting.
- Verify personal allowance isolation, managed allowance-only register, expense claim transitions, original payable/payout linkage and duplicate prevention, invoice/payment/receipt flows, and existing donor/beneficiary/payroll integrations.
- Compare rendered web and Android screens with reference video; test desktop, tablet and mobile widths, keyboard/back navigation, empty/error/loading states.

Full compilation, database execution, rendered comparison and end-to-end tests remain unverified in this environment (private repository connector available, local clone/runtime unavailable). Do not treat source checks as release approval.

## Managed expense / allowance continuation — 2026-12-02
- Android now renders all existing managed claim dashboard totals, monthly counts and amounts, category amounts, and the backend explanation. Dashboard errors are isolated from the register.
- Web and Android voucher selection now exposes loading, retry and empty states; web ignores stale detail responses, locks selections during an unresolved write, and closes the drawer after confirmed posting/link/reconcile updates (including command-status recovery). Existing idempotent request keys, authorization and source restrictions remain intact.
- 16/16 static source assertions passed against fetched committed web/native/backend files. Persisted as `scripts/finance-managed-claims-parity.test.mjs` (run `node --test scripts/finance-managed-claims-parity.test.mjs` in the repository). This is not a compiled/runtime result.
- Remaining: voucher vendor/GST/invoice/employee/designation/ITPA and tax-unit field mapping; finance dashboard project/payment-mode/payroll mapping; rendered reference comparisons, full compilation, disposable database migration and role-based workflow QA. No production database or main changes.

## Voucher, project filters and payroll continuation — 2026-12-04
- Inspected the current branch's existing vendor type, GSTIN, address, reference/invoice number and date, remarks, item unit and percentage tax fields. Both clients send the existing normalized input; the backend validates and stores metadata in immutable revision JSON. Tax is rounded in integer minor units; percentage and fixed-tax input are mutually exclusive on the backend. Existing review screens render frozen values.
- Added own active HR employee / employee code / department / designation projection for authenticated voucher preparers. The backend snapshots the current actor's real HR information into the revision; a non-employee administrator can still prepare a voucher. Both voucher editors and both frozen approval screens use their existing component styles. No arbitrary employee selection or payroll private information is exposed. Existing creator audit and approval logic are retained.
- Extended the canonical project picker to return and preserve the actual project code in the approval revision. The reference combines Project/ITPA code; the current project model supplies the project code. No independent ITPA master or separate ITPA semantics were verified, so no fabricated code or extra master was created.
- Existing project and verified voucher payment-mode filters were inspected on web/native, controller, proxy and report queries. Added selected project filtering to the canonical budget dashboard panel in both clients. Filtered ledger amounts are limited to posted voucher provenance and reversals, not every donation/membership/manual journal; payment method is not inferred from cash/bank account type.
- Finance dashboard now displays a protected current-period salary summary using the existing CG11 dashboard (web and Android). Both payroll.runs.view and payroll.compensation.view are required; existing payroll owner enforces its own scope. Summary clearly separates gross/net, deductions, paid, outstanding and unresolved payouts from posted GL expense. Current payroll period/authorized branch scope is independent of the ledger's date, project and mode filters.
- No additional migration, payment/approval state change or unrelated layout rewrite was made in this continuation.
### Verification
- Ran 12/12 isolated Node 22 regression tests with the exact three fetched source files (blob hashes matched). Tests cover payroll response validation, canonical totals, missing data, scoped employee query using a mock, tax rounding, fixed-tax compatibility and invalid percentages. Strict standalone TypeScript compile passed for both shared finance preview files.
- 24/24 static wiring assertions passed against fetched branch sources. Stored as scripts/finance-voucher-payroll-wiring.test.mjs; the isolated executable tests are in scripts/finance-payroll-creator-preview.test.mjs.
- Local reproduction: node --experimental-strip-types --test scripts/finance-payroll-creator-preview.test.mjs; node --test scripts/finance-voucher-payroll-wiring.test.mjs.
### Remaining release gates
- Confirm separate ITPA semantics only if required beyond the canonical project code; verify other non-voucher payment-source mappings where authoritative links exist.
- Full web/backend/Android build, PostgreSQL integration, voucher save/edit/review and posting/reversal regression, payroll permission and totals reconciliation, and rendered reference visual QA remain unexecuted. The local environment cannot resolve github.com, so a full repository checkout is unavailable.
- Main has advanced and diverged; safely integrate main with the feature in a full checkout, resolve conflicts and repeat the tests before release. No main merge, deployment or production database mutation was performed.

## Reference recording continuation — Expense, Income, Accounts and Ledger
Reopened the December 4 current screen recording and both client reference recordings, including the expense reference at 02:35, accounts at 01:15–01:25 and ledger at 01:30–01:55.
- Expense Management: dedicated create, own detail and manager detail URLs; source-authorized month/category/status filtering, five amount cards, summary rail, approval tabs, quick actions and bounded filtered CSV export. Claim creation retains the original verified bill and protected approval workflow. Unpaid linked payables exclude reversed postings and verified non-reversed payouts. Android uses the same month/category filters and amount fields. Initial management/personal tabs no longer fetch both registers until visited.
- Income: dedicated report entry at /admin/finance/reports?view=income, reached through Finance Dashboard quick actions. The reference recording does not show a standalone income editor; this is a read-only register based on posted INCOME journal lines and reversing debits, not an independent income-write workflow.
- Voucher details: dedicated protected detail URL, read-only immutable revision display. Existing register editing, evidence and posting tools retained.
- Accounts: four analysis panels (income vs expense, expense head, account type and cash/bank movements) using existing authorized posted ledger scope; monthly values also exposed in Android. Account list uses stale-generation guard and pending command protection.
- Ledger: account-category filter in web and Android, same scope for CSV export, monthly debit/credit trend included in the existing aggregate query. Rows and aggregate read concurrently; recent-ledger continues to skip aggregate work.
- Department screens: skip unrelated Foundation profile, creation options, and team read requests until the relevant section is used. Existing separate directory/create/detail routes and approval workflow retained.
- Source-level verification: 15/15 expense/income/department/voucher contracts, plus 8/8 analysis/export contracts checked against fetched branch files. Tests persisted in scripts/finance-expense-income-reference-contract.test.mjs and scripts/finance-reference-analysis-contract.test.mjs. These are source assertions, not compilation, runtime, SQL integration or visual acceptance results.
- Release gates still open: live web and Android visual comparisons and real workflow testing, full build and database integration, measured performance, conflict-checked integration from main. Reference Live Tracking and reviewer-name source integration were not established; no invented location/approver data was added. Separate ITPA semantics and non-voucher payment mode mapping remain unverified. Exact sidebar and all reference fields/charts cannot be certified from source inspection alone. Repository DNS lookup fails from this execution environment; no CI build result was observed. Main and production database were not modified.
