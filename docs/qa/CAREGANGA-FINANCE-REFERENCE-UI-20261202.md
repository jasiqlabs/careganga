# Finance reference UI tracker
Base: main 5710d841edc9694369b745d0182780222b00420a.
Feature branch: feature/careganga-finance-reference-ui-20261202. Reference: voucher_budget_expense_income_financedashboard_accounts_reference_UI.mov (176.57-second desktop recording).
## Observed screens and source mapping
| Screen | Existing owner and workflow | Reference elements |
| --- | --- | --- |
| Voucher Entry & Approval | CG09 voucher, CG03 protected reviews, CG19 evidence | KPIs, status donut, trend/category charts, filters, list, itemized editor |
| Finance Dashboard | CG09 posted journals, report APIs | KPIs, filters, income/expense and cash/bank trends, approvals, balances, recent transactions, budget utilization |
| Accounts | CG09 setup and ledger | Account category and balance summary, filters, account register, charts |
| Ledger | CG09 posted journal lines and manual journal | Filtered register, details, add entry |
| Invoices & Receipts | CG09 invoice/receipt and adjustment APIs; staff allowance is a separate workflow | Invoice cards, status filters, staged editor, receipts, allowance tab |
| Expense Management | CG09 claims, evidence and review | Cards, filtered register, claim entry |
| Budgets | CG09 budget, budget movement, project association | Budget utilization, search/status, project, committed/available amounts |
Use existing permission and branch-scope checks. Do not expose staff finance on public mobile app. Video does not establish actual completion of approvals or payment posting.
## Source implementation committed
- Voucher: scoped search, type/status filtering before pagination, exact status donut counts, refresh, web/native item amount and total previews; authoritative validation remains server-side.
- Dashboard: scoped posted financial trends, web charts, authorized quick actions, native monthly data, recent posted ledger rows; original report semantics retained.
- Accounts: native category summaries and existing web account setup.
- Ledger: details and authorized navigation to existing balanced manual journal creation.
- Invoice: scoped server-side search and status filtering, web/native editor entry and navigation, pending operation guards.
- Claims: existing personal scope preserved; web/native personal expense search/status and entry, web managed expense search/status.
- Budgets: scoped list search/status; reuse reversal-aware movement calculation to show utilized, committed and available per record; project labels and utilization display. Percentage may exceed 100; only bar display is capped.
- Shared pure calculation helpers and regression tests.
## Executed checks
The exact shared helper and regression test file were copied into a local isolated directory. TypeScript strict standalone compilation passed. Node 22 test runner: 10/10 passed. No full workspace build or live system test was executed; the repository could be accessed through GitHub connector but not cloned into the execution environment.
## Remaining acceptance criteria
- Compare rendered web and native screens with video at desktop and phone sizes; refine layout, icons, spacing and charts.
- Dashboard advanced date/project/payment filters, additional approval/budget/balance summaries, and complete report parity.
- Account filters/charts and native ledger detail parity; invoice staff allowance tab and remaining reference-specific form fields; managed claim mobile parity; budget department/project detail workflow and remaining reference filters/charts.
- Validate every existing permission, branch restriction, workflow and dependent module; no new approval bypasses.
## Local QA gate before merge
1. Check out feature branch, install locked dependencies and run repository build/typecheck/lint and existing tests for web, backend, and android-internal.
2. Run `node --experimental-strip-types --test scripts/finance-reference-preview.test.mjs` with Node 22.
3. On isolated QA database: exercise search defaults, invalid parameters, literal search, pagination, rapid filter changes, API errors, scope isolation and empty states; reconcile trend and budget numbers to posted journals and reversals.
4. Test voucher draft/submit/review/return/reject/payment/post; invoice create/approve/receipt; claim draft/evidence/review/settlement; budget creation/review/commit/utilization/reversal; manual balanced journal and reversal; permission-denied and pending-request cases.
5. Capture side-by-side web and Android screenshots, check responsive controls and confirm dependent donation, membership, payroll, healthcare, project and CSR workflows.
6. Resolve all issues, then merge only with verified acceptance. Do not run destructive tests against production.

## Continuation: advanced development (2026-12-02)
- Summary, trends, recent ledger and CSV now accept the same posting-date range, financial year and branch; new assets/liabilities/cash/bank net movements are labelled as movements, not closing balances. Existing scheduled readers keep their default unfiltered date contract.
- Web/Android dashboard includes role-authorized voucher and invoice approval backlogs (all permitted module scope, not date-filtered) and budget summary (selected year and branch).
- Invoices & Receipts now exposes the existing personal employment-scoped allowance flow, gated by claims/document permissions. Web retains the allowance workspace state when switching tabs; Android uses the existing allowance screen and back guard. This is not an unrestricted employee allowance register.
- Account charts use posted expense groups and account kinds, respecting year/branch selection and existing role scope. Native accounts use the existing setup filter contract. Account kind is not payment method.
- Budget register and overview support year, branch, project, expense group and min/max ceiling; search/status refine the register. Approved top-project summaries reuse the original budget event projection. Web/native open the original budget editor deliberately; stale-response guards and explicit loading/error states retain command safety.
- Native ledger includes expandable original posted line details.
## Reference screen comparison (source-level, not rendered)
| Reference | Source alignment | Remaining visual/functional gaps |
| --- | --- | --- |
| Voucher dashboard/editor | cards, chart, filters, item preview, original review | exact multi-column form/labels and attachment presentation |
| Finance dashboard | KPI cards, date/branch/year filters, two trends, approvals, budget, transactions, shortcuts | reference line charts, payment-mode and project/program filters over all postings, payroll-specific summary, exact card arrangement |
| Accounts | category, expense head, account type, year/branch filters, setup register | reference payment-mode semantics and exact chart styles/placement |
| Ledger | filters, original balanced entry, details on web/native | reference-specific columns, exact drawer and table presentation |
| Invoice & receipts | creation steps, status/search, allowance tab and protected docs | exact settings layout and any administrative all-staff allowance view |
| Expense management | personal/managed register, filters, claim entry/evidence | mobile managed register parity and exact right rail |
| Budgets | project filters, amounts, utilization, linked project chart, original create/review/movement | department allocation/funding-source filters and chart, historical utilization trend, exact layout |
The branch tree has no department module path, and the inspected project/finance model uses project and branch identities, not department associations. A real department allocation requires the canonical department owner and authorization/migration contract; do not label an expense category or branch as a department. Payment methods likewise cannot be inferred from general ledger account kind. No new department or payment-mode facts were fabricated.
This continuation intentionally did not compile or execute tests, per user instruction; run the existing local QA gate. Compare the desktop video with running web screens and responsive Android views. Source inspection alone cannot establish pixel parity or passing end-to-end tests.
