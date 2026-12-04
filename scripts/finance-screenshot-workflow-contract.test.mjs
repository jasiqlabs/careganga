// Source wiring regression checks (not live application acceptance tests).
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const checks=[
  [
    "ledger entry uses real posting API and same request recovery",
    "apps/web/src/features/finance-accounting/finance-manual-journal-workspace.tsx",
    [
      "ledgerSimpleLines(amount,direction",
      "ledgerEntryTotals(lines)",
      "[\"Amount\",\"Allocation\",\"References\"]",
      "endpoint+\"/manual-journals\"",
      "postingLock.current",
      "commands/GENERAL_POST/",
      "!balanced||!validDate",
      "disabled={busy||Boolean(pending)}"
    ]
  ],
  [
    "ledger page opens shared drawer directly",
    "apps/web/src/features/finance-accounting/finance-reports-workspace.tsx",
    [
      "<FinanceManualJournalWorkspace compact",
      "canPost={canOpenJournal}",
      "y.status===\"OPEN\"",
      "onUpdated={()=>void load()}"
    ]
  ],
  [
    "report options return actual year status",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-reports.service.ts",
    [
      "endOn:string;status:string",
      "AS \\\"endOn\\\",status"
    ]
  ],
  [
    "invoice editor shows all four sections and prevents stale submit",
    "apps/web/src/features/finance-accounting/finance-invoice-workspace.tsx",
    [
      "id=\"cg-invoice-section-INFO\"",
      "id=\"cg-invoice-section-ITEMS\"",
      "id=\"cg-invoice-section-PAYMENT\"",
      "id=\"cg-invoice-section-REVIEW\"",
      "savedSections[s]===JSON.stringify(payload(s))",
      "every(sectionSaved)",
      "name===\"submit\"&&!allSectionsSaved",
      "</form></details>}",
      "expectedVersion:active?.version"
    ]
  ],
  [
    "expense summary, shared table and genuine quick upload",
    "apps/web/src/features/finance-accounting/finance-claim-management-workspace.tsx",
    [
      "This Month Summary",
      "<AdminDataTable label=\"Expense categories\"",
      "<AdminDataTable label=\"Expense claim register\"",
      "Create Expense Claim — Quick Upload",
      "router.push(\"/admin/finance/claims/new\")"
    ]
  ],
  [
    "budget funding note restored and real over-budget action",
    "apps/web/src/features/finance-accounting/finance-budget-workspace.tsx",
    [
      "fundingNote:info.fundingNote??\"\"",
      "setStatusFilter(\"OVER_BUDGET\")",
      "canRecordExpense&&",
      "collectRegisterRows<Budget>",
      "<AdminDataTable label=\"Budget register\""
    ]
  ],
  [
    "budget backend filter uses real movement data",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-budget.service.ts",
    [
      "$5='OVER_BUDGET'",
      "GREATEST(0,COALESCE(bm.committed,0)-COALESCE(bm.released,0)-COALESCE(bm.applied,0))+COALESCE(bm.utilized,0)>finance_budget.approved_ceiling_minor",
      "funding_note AS \\\"fundingNote\\\"",
      "scope.all,scope.branchRefs,statusInput"
    ]
  ],
  [
    "budget status allowed through proxy",
    "apps/web/src/app/api/finance/[...parts]/route.ts",
    [
      "\"ARCHIVED\",\"OVER_BUDGET\"].includes(status)",
      "target.searchParams.set(\"status\",status)"
    ]
  ],
  [
    "budget claim quick action permission",
    "apps/web/src/app/(admin)/admin/finance/budgets/budget-page-content.tsx",
    [
      "canRecordExpense={actions.includes(\"finance.claims.create\")}"
    ]
  ],
  [
    "reference styles scoped to finance",
    "apps/web/src/app/finance-reference.css",
    [
      ".cg-ledger-entry-drawer",
      ".cg-invoice-reference-steps",
      ".cg-fin-reference-filter-card",
      ".cg-fin-reference-quick-upload",
      "@media(max-width:520px)"
    ]
  ]
];
for(const [name,path,needles] of checks)test(name,()=>{const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");for(const needle of needles)assert.ok(source.includes(needle),path+" missing "+needle);});
