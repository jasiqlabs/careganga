// Source contract checks, not runtime or PostgreSQL integration tests.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const checks=[
  [
    "Expense dashboard and register use actual expense dates",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-expense-claim.service.ts",
    [
      "expense_date >= $3::date",
      "c.expense_date >= $6::date",
      "c.category_label=$7",
      "c.id=$8"
    ]
  ],
  [
    "Payable excludes reversed and verified payout facts",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-expense-claim.service.ts",
    [
      "AS \\\"payableMinor\\\"",
      "l.link_kind='PAYABLE'",
      "l.link_kind='PAYOUT'",
      "p.voucher_revision=v.version",
      "rev.original_journal_id=l.ledger_journal_id"
    ]
  ],
  [
    "Managed detail keeps original manager authorization",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-expense-claim.service.ts",
    [
      "requireAction(bearer,\"finance.claims.manage\")",
      "this.managed(bearer,\"0\",\"ALL\",\"\",\"ALL\",\"\",\"\",keyOf(claimInput))"
    ]
  ],
  [
    "Controller exposes scoped month and category",
    "apps/backend/src/modules/cg-09-finance-accounting/http/finance-expense-claim.controller.ts",
    [
      "@Query(\"month\")month?:string",
      "@Query(\"category\")category?:string",
      "@Get(\":claimRef/managed-detail\")"
    ]
  ],
  [
    "Web expense proxy validates new filters",
    "apps/web/src/app/api/finance/[...parts]/route.ts",
    [
      "target.searchParams.set(\"month\",month)",
      "target.searchParams.set(\"category\",category)",
      "\"managed-detail\""
    ]
  ],
  [
    "Personal detail retains original own-claim authorization",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-expense-claim.service.ts",
    [
      "await assertOwnClaimOrigin(tx,actor,claimRef)",
      "c.requested_by=$3"
    ]
  ],
  [
    "Expense route permission gates",
    "apps/web/src/app/(admin)/admin/finance/claims/expense-page-content.tsx",
    [
      "if(create&&!canCreate||claimRef&&(managed?!canManage:!canView))",
      "canUploadBill={actions.includes(\"documents.files.manage\")&&actions.includes(\"documents.files.view\")}"
    ]
  ],
  [
    "Expense editor restores original claim after confirmation",
    "apps/web/src/features/finance-accounting/finance-expense-claim-workspace.tsx",
    [
      "router.replace(\"/admin/finance/claims/\"+encodeURIComponent(result.claimRef))",
      "if(initialCreate)return;"
    ]
  ],
  [
    "Expense managed filter and payable display",
    "apps/web/src/features/finance-accounting/finance-claim-management-workspace.tsx",
    [
      "source,month,category",
      "money(dashboard.cards.payableMinor??\"\")",
      "if(initialRef)return;",
      "setPending(null);closeDetail();"
    ]
  ],
  [
    "Android expense filter and payable parity",
    "apps/android-internal/src/features/finance-accounting/finance-native-managed-claims.tsx",
    [
      "q,source,month,category",
      "money(cards.payableMinor??\"\")"
    ]
  ],
  [
    "Ledger category is parameter-bound and pagination matches",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-reports.service.ts",
    [
      "g.category::text=$12",
      "v.mode,v.category",
      "LIMIT $17 OFFSET $16",
      "finance.reports.view"
    ]
  ],
  [
    "Income register uses existing posted ledger",
    "apps/web/src/features/finance-accounting/finance-reports-workspace.tsx",
    [
      "useState(incomeOnly?\"INCOME\":\"\")",
      "q.set(\"category\",ledgerCategory)",
      "Net recognized income"
    ]
  ],
  [
    "Accounts prevents stale responses and conflicting commands",
    "apps/web/src/features/finance-accounting/finance-accounts-workspace.tsx",
    [
      "generation===loadGeneration.current",
      "if(busy||pending)return;",
      "if(!drawer||busy||pending)return;"
    ]
  ],
  [
    "Department deferred reads",
    "apps/web/src/features/foundation-structure/foundation-structure-panel.tsx",
    [
      "tab===\"profile\"&&can(\"foundation.profile.view\")",
      "departmentEditorOpen&&can(\"foundation.departments.manage\")",
      "detailTab!==\"team\""
    ]
  ],
  [
    "Voucher detail uses protected revision",
    "apps/web/src/app/(admin)/admin/finance/vouchers/voucher-page-content.tsx",
    [
      "actions.includes(\"finance.vouchers.view\")",
      "\"/api/finance-accounting/vouchers/drafts/\"+encodeURIComponent(voucherRef)",
      "<FinanceVoucherDetailPage raw={data}/>"
    ]
  ]
];
for(const [name,path,needles] of checks)test(name,()=>{const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");for(const expected of needles)assert.ok(source.includes(expected),path+" missing "+expected);});
