// Source contracts, not live UI or database acceptance tests.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const checks=[
  [
    "Existing permission and financial scope retained",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-voucher-draft.service.ts",
    [
      "financeReportScope(bearer,\"finance.vouchers.view\")",
      "await this.identity.assertCurrent(client,actor,\"finance.vouchers.manage\")",
      "safe.debitAccount,safe.creditAccount"
    ]
  ],
  [
    "Server-backed account group and creator",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-voucher-draft.service.ts",
    [
      "g.id AS \"groupRef\"",
      "creatorName:actor.displayName",
      "r.version=1"
    ]
  ],
  [
    "Recovery includes actor-scoped revision",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-voucher-draft.service.ts",
    [
      "r.actor_ref=$2 AND r.request_key=$3",
      "voucherRef:records.rows[0]?.voucher_id??null",
      "version:records.rows[0]?.version??null"
    ]
  ],
  [
    "Parallel dashboard reads and rolling compatibility",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-voucher-dashboard.service.ts",
    [
      "Promise.all([totalsRead,monthsRead,expenseRead,periodRead,categoryPeriodsRead])",
      "calendarMonthly:months.rows",
      "rollingStart",
      "categoryPeriods:categoryPeriods.rows"
    ]
  ],
  [
    "Reference voucher grid and item table",
    "apps/web/src/features/finance-accounting/finance-voucher-draft-workspace.tsx",
    [
      "cg-voucher-form-grid",
      "Employee / Created By",
      "Sub Category / Expense account",
      "cg-voucher-item-table",
      "Amount in Words",
      "data-submit-intent=\"review\""
    ]
  ],
  [
    "Evidence-first approval and account recovery",
    "apps/web/src/features/finance-accounting/finance-voucher-draft-workspace.tsx",
    [
      "FinanceVoucherSubmissionTools voucher={saved}",
      "saveLock.current",
      "selectedAccountRefs.current",
      "voucherRef\" in raw",
      "version\" in raw"
    ]
  ],
  [
    "Budget read uses existing permission",
    "apps/web/src/features/finance-accounting/finance-voucher-draft-workspace.tsx",
    [
      "!canViewBudget",
      "/api/finance/budgets/dashboard?",
      "d.cards.availableMinor"
    ]
  ],
  [
    "Permission is passed from current role",
    "apps/web/src/app/(admin)/admin/finance/vouchers/voucher-page-content.tsx",
    [
      "canViewBudget={actions.includes(\"finance.budgets.view\")}"
    ]
  ],
  [
    "Web account and claims reads are deferred",
    "apps/web/src/features/finance-accounting/finance-voucher-draft-workspace.tsx",
    [
      "accountSearch?250:0",
      "paymentSearch?250:0",
      "!canLinkClaims||!claimExpanded",
      "controller.abort()"
    ]
  ],
  [
    "Dashboard reference period filters and chart data",
    "apps/web/src/features/finance-accounting/finance-voucher-dashboard.tsx",
    [
      "Voucher status period",
      "Expense category period",
      "Voucher trend period",
      "calendarMonthly",
      "Array.from({length:12}"
    ]
  ],
  [
    "Export bounded and retains register filters",
    "apps/web/src/features/finance-accounting/finance-voucher-draft-workspace.tsx",
    [
      "rows.length>2000",
      "status:statusFilter,type:typeFilter,q:search,...registerFilters",
      "selectedRows.includes(v.voucherRef)"
    ]
  ],
  [
    "Mobile field parity and deferred fetches",
    "apps/android-internal/src/features/finance-accounting/finance-voucher-draft-screen.tsx",
    [
      "Employee / Created By",
      "Expense Category",
      "Payment Mode",
      "voucherAmountWords",
      "accountSearch?250:0",
      "claimExpanded"
    ]
  ],
  [
    "Responsive module-scoped reference styling",
    "apps/web/src/app/finance-reference.css",
    [
      ".cg-voucher-form-grid",
      "grid-template-columns:repeat(12,minmax(0,1fr))",
      ".cg-voucher-chart-title",
      ".cg-voucher-footer-totals"
    ]
  ]
];
for(const [name,path,needles] of checks)test(name,()=>{const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");for(const expected of needles)assert.ok(source.includes(expected),path+" missing "+expected);});
