// Source contracts only; run against the checked-out repository with Node.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const checks=[
  [
    "Budget filters validate department ID",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-budget.service.ts",
    "department=filters.departmentRef?id(filters.departmentRef,\"departmentRef\"):null"
  ],
  [
    "Budget department association is realm and branch matched",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-budget.service.ts",
    "pr.branch_ref IS NOT DISTINCT FROM finance_budget.branch_id AND pr.department_ref=$13"
  ],
  [
    "Department budget aggregation uses approved budget facts",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-budget.service.ts",
    "FROM fact WHERE status='APPROVED' GROUP BY department_id"
  ],
  [
    "Budget report preserves authorized branch scope",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-budget.service.ts",
    "financeReportScope(bearer,\"finance.budgets.view\")"
  ],
  [
    "Web budget department filter",
    "apps/web/src/features/finance-accounting/finance-budget-workspace.tsx",
    "updateFilter(\"departmentRef\""
  ],
  [
    "Android budget department filter",
    "apps/android-internal/src/features/finance-accounting/finance-native-budgets.tsx",
    "departmentRef"
  ],
  [
    "Proxy forwards department filter",
    "apps/web/src/app/api/finance/[...parts]/route.ts",
    "\"yearRef\",\"branchRef\",\"projectRef\",\"departmentRef\""
  ],
  [
    "Claim source restricts managed list",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-expense-claim.service.ts",
    "($5::text='ALL' OR c.source_kind=$5)"
  ],
  [
    "Claim source restricts dashboard",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-expense-claim.service.ts",
    "($2::text='ALL' OR source_kind=$2)"
  ],
  [
    "Claim management retains permission",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-expense-claim.service.ts",
    "requireAction(bearer,\"finance.claims.manage\")"
  ],
  [
    "Web allowance mode distinguishes other claims",
    "apps/web/src/features/finance-accounting/finance-claim-management-workspace.tsx",
    "allowanceMode?\"HR_ALLOWANCE\":\"ALL\""
  ],
  [
    "Android allowance mode distinguishes other claims",
    "apps/android-internal/src/features/finance-accounting/finance-native-managed-claims.tsx",
    "allowanceMode?\"HR_ALLOWANCE\":\"ALL\""
  ],
  [
    "Android preserves idempotent request key",
    "apps/android-internal/src/features/finance-accounting/finance-native-managed-claims.tsx",
    "requestKey:cmd.key"
  ],
  [
    "Android managed allowance access is gated",
    "apps/android-internal/src/features/finance-accounting/finance-native-invoices.tsx",
    "allowanceTab===\"managed\"&&canManageAllowance"
  ],
  [
    "Web managed allowance access is gated",
    "apps/web/src/features/finance-accounting/finance-invoice-workspace.tsx",
    "canManageAllowance&&<FinanceClaimManagementWorkspace allowanceMode"
  ],
  [
    "Android expense management access is gated",
    "apps/android-internal/src/features/finance-accounting/finance-expense-claims-screen.tsx",
    "managedOpen&&canManage"
  ],
  [
    "Voucher list filter by branch project expense group",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-voucher-draft.service.ts",
    "AND ($8::uuid IS NULL OR v.branch_id=$8) AND ($9::uuid IS NULL OR v.project_ref=$9) AND ($10::uuid IS NULL OR g.id=$10)"
  ],
  [
    "Voucher list retains authorized scope",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-voucher-draft.service.ts",
    "financeReportScope(bearer,\"finance.vouchers.view\")"
  ],
  [
    "Voucher filters forwarded by proxy",
    "apps/web/src/app/api/finance/[...parts]/route.ts",
    "[\"branchRef\",\"projectRef\",\"groupRef\"]"
  ],
  [
    "Web voucher category filter",
    "apps/web/src/features/finance-accounting/finance-voucher-draft-workspace.tsx",
    "groupRef"
  ],
  [
    "Android voucher category filter",
    "apps/android-internal/src/features/finance-accounting/finance-voucher-draft-screen.tsx",
    "groupRef"
  ],
  [
    "Department staff ranking returned by backend",
    "apps/backend/src/modules/cg-02-foundation-structure/application/foundation-structure.service.ts",
    "topDepartments:ranked.rows"
  ],
  [
    "Web department ranks from summary",
    "apps/web/src/features/foundation-structure/foundation-structure-panel.tsx",
    "topDepartments"
  ],
  [
    "Android department ranks from summary",
    "apps/android-internal/src/features/foundation-structure/foundation-structure-screen.tsx",
    "deptSummary.topDepartments"
  ],
  [
    "Android department recent activities are server supplied",
    "apps/android-internal/src/features/foundation-structure/foundation-structure-screen.tsx",
    "setRecentDeptActivities(res.recentActivities??[])"
  ],
  [
    "Android branch block options follow real geography",
    "apps/android-internal/src/features/foundation-structure/branch-registration-screen.tsx",
    "ancestor(a.areaRef,\"DISTRICT\")?.areaRef===effectiveDistrict"
  ],
  [
    "Android branch geography pages are loaded",
    "apps/android-internal/src/features/foundation-structure/branch-registration-screen.tsx",
    "offset=page.nextOffset"
  ],
  [
    "Android branch type parity",
    "apps/android-internal/src/features/foundation-structure/branch-registration-screen.tsx",
    "const branchTypes=[\"Branch Office\",\"Regional Office\",\"Head Office\",\"District Hub\",\"City Center\"]"
  ]
];
for(const [name,path,expected] of checks)test(name,()=>assert.ok(readFileSync(new URL("../"+path,import.meta.url),"utf8").includes(expected),path+" missing expected contract"));
