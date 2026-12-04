// Source contracts: not a browser or database acceptance test.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const checks=[
  [
    "Invoice register, item table and staged filters",
    "apps/web/src/features/finance-accounting/finance-invoice-workspace.tsx",
    [
      "<AdminDataTable label=\"Invoice register\"",
      "<AdminDataTable label=\"Invoice items\"",
      "setRegisterFilters({...filterDraft})",
      "collectRegisterRows<Invoice>",
      "expectedPaymentMethod:form.expectedPaymentMethod",
      "unit:String(r.unit??\"\")",
      "category:String(r.category??\"\")"
    ]
  ],
  [
    "Invoice backend validation and snapshot metrics",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-invoice-draft.service.ts",
    [
      "valid(raw,[\"description\",\"quantity\",\"unitRate\",\"unit\",\"category\"])",
      "unit:text(x.unit,\"unit\",1,40)",
      "category:text(x.category,\"category\",2,80)",
      "expectedPaymentMethod:method",
      "createdLast24h",
      "postedOrIssued",
      "normalized=parseStage(stage,body.data)"
    ]
  ],
  [
    "Android preserves invoice fields",
    "apps/android-internal/src/features/finance-accounting/finance-native-invoices.tsx",
    [
      "unit:String(r.unit??\"\")",
      "category:String(r.category??\"\")",
      "expectedPaymentMethod:form.expectedPaymentMethod",
      "r.unit?{unit:r.unit}"
    ]
  ],
  [
    "Invoice reviewer reads frozen source",
    "apps/web/src/features/finance-accounting/finance-invoice-review-workspace.tsx",
    [
      "<AdminDataTable label=\"Invoice review queue\"",
      "<AdminDataTable label=\"Frozen invoice items\"",
      "expectedRevision:current.revision",
      "currentPassword:password",
      "Choose your decision"
    ]
  ],
  [
    "Budget register, server filters and exports",
    "apps/web/src/features/finance-accounting/finance-budget-workspace.tsx",
    [
      "<AdminDataTable label=\"Budget register\"",
      "setSelectionFilters({...selectionDraft})",
      "collectRegisterRows<Budget>",
      "Total approved budget",
      "Budget utilization"
    ]
  ],
  [
    "Expense register and refresh",
    "apps/web/src/features/finance-accounting/finance-claim-management-workspace.tsx",
    [
      "<AdminDataTable label=\"Expense claim register\"",
      "refreshToken",
      "exportClaims()",
      "eligible-vouchers"
    ]
  ],
  [
    "Personal expense register",
    "apps/web/src/features/finance-accounting/finance-expense-claim-workspace.tsx",
    [
      "<AdminDataTable label=\"My expense claims\"",
      "FinanceClaimBillTools",
      "refreshToken"
    ]
  ],
  [
    "Evidence request recovery",
    "apps/web/src/features/finance-accounting/finance-claim-bill-tools.tsx",
    [
      "uploadKey.current??crypto.randomUUID()",
      "submissionKey??crypto.randomUUID()",
      "billVersion:checked.fileVersion",
      "cleanVerified===true",
      "if(!checked||busy||lock.current)return"
    ]
  ],
  [
    "Volunteer intake reuse",
    "apps/web/src/features/finance-accounting/finance-volunteer-claim-intake.tsx",
    [
      "/api/volunteers/roster?",
      "status:\"ACTIVE\"",
      "<VolunteerReimbursementPanel",
      "ctrl.abort()"
    ]
  ],
  [
    "Volunteer capability gate",
    "apps/web/src/app/(admin)/admin/finance/claims/expense-page-content.tsx",
    [
      "canReimburseVolunteer={[\"volunteers.view\",\"finance.claims.create\",\"finance.claims.view\",\"documents.files.view\",\"documents.files.manage\"].every"
    ]
  ],
  [
    "Manual journal table keeps existing posting",
    "apps/web/src/features/finance-accounting/finance-manual-journal-workspace.tsx",
    [
      "<AdminDataTable label=\"Manual journal register\"",
      "GENERAL_POST",
      "reversal-commands"
    ]
  ],
  [
    "Shared bounded export",
    "apps/web/src/shared/admin-register-export.ts",
    [
      "rows.length>limit",
      "page.nextOffset<=offset",
      "financeCsvCell",
      "downloadRegisterCsv"
    ]
  ]
];
for(const [name,path,needles] of checks)test(name,()=>{const s=readFileSync(new URL("../"+path,import.meta.url),"utf8");for(const value of needles)assert.ok(s.includes(value),path+" missing "+value);});
