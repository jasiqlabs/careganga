// Source wiring checks; not browser or database acceptance tests.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const checks=[
  [
    "Reusable semantic table and pagination",
    "apps/web/src/shared/admin-data-table.tsx",
    [
      "export function AdminDataTable",
      "export function AdminTablePagination",
      "export function AdminStatus",
      "nextOffset===null"
    ]
  ],
  [
    "Voucher register uses one focused workflow, not one per row",
    "apps/web/src/features/finance-accounting/finance-voucher-draft-workspace.tsx",
    [
      "<AdminDataTable label=\"Voucher register\"",
      "<AdminTablePagination",
      "onClick={()=>setFocused(v)}>Submit for Approval",
      "<FinanceVoucherSubmissionTools voucher={focused}",
      "<FinanceVoucherPaymentTools voucher={focused}",
      "onLockChange={setActionLocked}"
    ]
  ],
  [
    "Guided submission retains versioned private evidence",
    "apps/web/src/features/finance-accounting/finance-voucher-submission-tools.tsx",
    [
      "voucherVersion:voucher.version",
      "cleanVerified!==true",
      "proofVersion:selectable.fileVersion",
      "expectedVersion:voucher.version",
      "Check original action",
      "Retry exact original request",
      "if(lock.current)return",
      "cg-approval-steps"
    ]
  ],
  [
    "Reviewer retains original revision and password confirmation",
    "apps/web/src/features/finance-accounting/finance-voucher-reviewer-workspace.tsx",
    [
      "/revisions/\"+d.sourceVersion",
      "expectedRevision:open.revision",
      "currentPassword:password",
      "if(writeLock.current)return",
      "Review & decide",
      "<AdminDataTable",
      "Choose your decision"
    ]
  ],
  [
    "Accounts tables and analytics layout",
    "apps/web/src/features/finance-accounting/finance-accounts-workspace.tsx",
    [
      "<AdminDataTable label=\"Financial accounts\"",
      "<AdminDataTable label=\"Account groups\"",
      "<AdminDataTable label=\"Financial years\"",
      "<AdminDataTable label=\"Opening entries\"",
      "cg-accounts-main",
      "FinanceAccountsRelatedPanels"
    ]
  ],
  [
    "Related summaries use authorized APIs",
    "apps/web/src/features/finance-accounting/finance-accounts-related-panels.tsx",
    [
      "/api/finance/vouchers/dashboard",
      "/api/finance/budgets/dashboard?",
      "payrollDashboardPanel",
      "/api/finance/reports/general-ledger?",
      "ctrl.abort()"
    ]
  ],
  [
    "Ledger filters apply on submit and export",
    "apps/web/src/features/finance-accounting/finance-reports-workspace.tsx",
    [
      "applyLedger(ledgerDraft)",
      "q.set(\"groupRef\",ledgerGroup)",
      "q.set(\"min\",ledgerMin)",
      "q.set(\"max\",ledgerMax)",
      "<AdminDataTable",
      "Top Account Heads"
    ]
  ],
  [
    "Ledger range and grouping use identical parameterized scope",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-reports.service.ts",
    [
      "g.id=$13",
      "GREATEST(l.debit_minor,l.credit_minor)>=$14::bigint",
      "GREATEST(l.debit_minor,l.credit_minor)<=$15::bigint",
      "LIMIT $17 OFFSET $16",
      "FROM grouped WHERE overall=1 AND all_accounts=1",
      "v.category,v.group,v.min,v.max"
    ]
  ],
  [
    "Ledger filter proxy",
    "apps/web/src/app/api/finance/[...parts]/route.ts",
    [
      "\"q\",\"side\",\"category\",\"groupRef\",\"min\",\"max\""
    ]
  ],
  [
    "Common dashboard register",
    "apps/web/src/features/finance-accounting/finance-dashboard-transactions.tsx",
    [
      "<AdminDataTable label=\"Recent finance transactions\"",
      "financeCsvCell"
    ]
  ],
  [
    "Drawer layering and responsive card grids",
    "apps/web/src/app/finance-reference.css",
    [
      ".drawer-backdrop:has(.cg-approval-drawer)",
      ".cg-admin-table-scroll",
      ".cg-accounts-related",
      ".cg-ledger-apply"
    ]
  ],
  [
    "Reviewer access gate",
    "apps/web/src/app/(admin)/admin/finance/vouchers/voucher-page-content.tsx",
    [
      "canReview={actions.includes(\"approvals.review\")&&actions.includes(\"documents.files.view\")}"
    ]
  ]
];
for(const [name,path,needles] of checks)test(name,()=>{const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");for(const expected of needles)assert.ok(source.includes(expected),path+" missing "+expected);});
