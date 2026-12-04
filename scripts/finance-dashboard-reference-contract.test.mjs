// Source contracts only, not a runtime or visual acceptance result.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const checks=[
  [
    "Posted journal scope and real pagination",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-reports.service.ts",
    [
      "async dashboardTransactions",
      "GROUP BY j.id ORDER BY",
      "count(DISTINCT j.id)",
      "await this.actor(bearer);await this.verifyFilterScope",
      "pv.status='VERIFIED'"
    ]
  ],
  [
    "Expense grouping reuses date and voucher filters",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-reports.service.ts",
    [
      "const [result,expense]=await Promise.all([trendRead,expenseRead])",
      "expenseGroups:expense.rows",
      "voucherReportClause(6,7)"
    ]
  ],
  [
    "Authorized route",
    "apps/backend/src/modules/cg-09-finance-accounting/http/finance-reports.controller.ts",
    [
      "@Get(\"dashboard-transactions\")",
      "this.reports.dashboardTransactions(auth,q)"
    ]
  ],
  [
    "Proxy preserves query filters",
    "apps/web/src/app/api/finance/[...parts]/route.ts",
    [
      "\"dashboard-trends\",\"dashboard-transactions\",\"recent-ledger\"",
      "parts[1]===\"dashboard-transactions\"?[\"pageSize\"]:[]"
    ]
  ],
  [
    "Reference dashboard layout and explicit filters",
    "apps/web/src/features/finance-accounting/finance-reports-workspace.tsx",
    [
      "cg-fd-metrics",
      "cg-fd-top-grid",
      "cg-fd-secondary-grid",
      "applyDashboard",
      "Apply Filters",
      "dashboardMonths(trends",
      "Net Cash Flow",
      "ExpenseBreakdown",
      "Salary Structure Overview",
      "Reports Center"
    ]
  ],
  [
    "Protected dashboard owner sources",
    "apps/web/src/features/finance-accounting/finance-reports-workspace.tsx",
    [
      "showClaimApprovals",
      "showSalarySetup",
      "/api/payroll/employee-options?",
      "/api/platform/audit?source=CG-21&category=PAYROLL&limit=5",
      "budgetQuery.set(\"projectRef\",projectRef)"
    ]
  ],
  [
    "Quick actions permission gated",
    "apps/web/src/app/(admin)/admin/finance/reports/page.tsx",
    [
      "actions.includes(\"finance.vouchers.manage\")",
      "href:\"/admin/finance/vouchers/new\"",
      "href:\"/admin/finance/invoices/new\"",
      "href:\"/admin/finance/voucher-approvals\""
    ]
  ],
  [
    "Export and paging use real records",
    "apps/web/src/features/finance-accounting/finance-dashboard-transactions.tsx",
    [
      "dashboard-transactions?",
      "BigInt(p.total)>2000n",
      "financeCsvCell",
      "page.nextOffset",
      "AbortController"
    ]
  ],
  [
    "Native same journal and category source",
    "apps/android-internal/src/features/finance-accounting/finance-native-reports.tsx",
    [
      "dashboard-transactions?",
      "expenseBreakdown",
      "dashboardMonths(trends,from,to)"
    ]
  ],
  [
    "Module scoped responsive layout",
    "apps/web/src/app/finance-reference.css",
    [
      "cg-fd-secondary-grid",
      "repeat(7,minmax(0,1fr))",
      "repeat(5,minmax(0,1fr))",
      ".cg-fd-register"
    ]
  ]
];
for(const [name,path,needles] of checks)test(name,()=>{const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");for(const expected of needles)assert.ok(source.includes(expected),path+" missing "+expected);});
