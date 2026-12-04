// Static checks for posted analysis and bounded export. Live database and UI QA are separate.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const checks=[
  [
    "Accounts monthly series uses real scoped posted entries",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-accounts.service.ts",
    [
      "MONTHLY_INCOME",
      "MONTHLY_EXPENSE",
      "MONTHLY_CASH_DEBIT",
      "MONTHLY_CASH_CREDIT",
      "AND ($3::boolean OR l.branch_id=ANY($4::uuid[]))"
    ]
  ],
  [
    "Accounts renders four charts",
    "apps/web/src/features/finance-accounting/finance-accounts-workspace.tsx",
    [
      "title=\"Income vs Expense\"",
      "title=\"Expense by Head\"",
      "title=\"Balance by Account Type\"",
      "title=\"Cash Flow\""
    ]
  ],
  [
    "Ledger totals and monthly scope share one grouping query",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-reports.service.ts",
    [
      "GROUP BY GROUPING SETS",
      "FROM grouped WHERE overall=1",
      "await Promise.all([rowRead,totalsRead])",
      "false,10"
    ]
  ],
  [
    "Web Ledger monthly chart",
    "apps/web/src/features/finance-accounting/finance-reports-workspace.tsx",
    [
      "title=\"Monthly Trend\"",
      "data={ledgerTotals.monthly??null}",
      "q.set(\"category\",ledgerCategory)"
    ]
  ],
  [
    "Native ledger category and monthly analysis",
    "apps/android-internal/src/features/finance-accounting/finance-native-reports.tsx",
    [
      "params.set(\"category\",ledgerCategory)",
      "title=\"Monthly debit / credit trend\""
    ]
  ],
  [
    "Native account monthly panels",
    "apps/android-internal/src/features/finance-accounting/finance-accounts-screen.tsx",
    [
      "MONTHLY_INCOME",
      "MONTHLY_CASH_CREDIT"
    ]
  ],
  [
    "Expense export is bounded and source scoped",
    "apps/web/src/features/finance-accounting/finance-claim-management-workspace.tsx",
    [
      "records.length>2000",
      "pageOffset=v.nextOffset",
      "source,month,category",
      "function exportClaims",
      "setDashboard(null)"
    ]
  ],
  [
    "Responsive financial analysis layout",
    "apps/web/src/app/finance-reference.css",
    [
      ".cg-account-analysis,.shell > .workspace .cg-ledger-analysis",
      "repeat(4,minmax(0,1fr))"
    ]
  ]
];
for(const [name,path,needles] of checks)test(name,()=>{const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");for(const expected of needles)assert.ok(source.includes(expected),path+" missing "+expected);});
