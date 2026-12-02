# Finance reference UI tracker
Base main 5710d841edc9694369b745d0182780222b00420a. Reference video 176.57 seconds (desktop). 
## Observed screens
- 00:00–00:20 Voucher Entry & Approval: cards, donut, trend, categories, filters, status tabs, list, voucher editor with type, payee, project, purpose, items, totals and draft/submit.
- 00:21–01:12 Finance Dashboard: KPI cards, filters, income/expense and cashflow charts, budget utilization, quick actions, balances, approvals, transactions and reports.
- 01:12–01:30 Accounts: KPIs, filters, account summary and tables, charts and actions.
- 01:30–01:57 Ledger: filter panel, ledger rows, details and add entry drawer. Preserve double-entry balance.
- 02:00–02:27 Invoices & Receipts: invoice and staff allowance tabs, filters, status cards, table, invoice settings, items, payment terms, documents and approval.
- 02:30–02:42 Expense Management: cards, claim drawer, filters and list.
- 02:42–02:56 Budgets: overview, filters, budget records, linked projects and utilization charts. Project detail unavailable in recording; this is not intended behavior.
## Source mapping
Reuse CG09 accounts, reports, vouchers, invoices, expenses, budgets, CG03 reviews and CG19 evidence. Native staff Android has existing finance workspaces. Do not confuse identity /admin/accounts with finance /admin/finance or expose staff data to public app.
## Implemented in first increment
Server-side status, type and literal search filters before pagination; web proxy forwards validated parameters; web and Android filter controls and stale-response guard; native summary cards; reference sidebar labels/order. Preserve actor and branch scope and existing mutation workflows.
- Second increment: exact status counts added without removing old keys, non-overlapping donut, explicit unavailable state if breakdown cannot reconcile, and dashboard refresh on list refresh.
## Remaining
Voucher editor layout and fields; finance dashboard charts and transaction presentation; accounts, ledger, invoices, expenses and budgets layout and mobile parity. Map fields to existing APIs; do not weaken approvals or invent data. 
## QA not executed
Build/typecheck all workspaces. Test defaults, invalid parameters, special characters, branch isolation, pagination, rapid filter changes, empty/error results; all voucher transitions, payment verification and posting; mobile small-screen layouts; regression for donations, membership, payroll, healthcare, projects, CSR and reconciliation. Use isolated DB; no merge until passed.
