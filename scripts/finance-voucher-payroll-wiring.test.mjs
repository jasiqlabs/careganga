// Static wiring contracts; run alongside the isolated preview tests and live integration suite.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const checks=[
  [
    "Vendor metadata is revisioned",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-voucher-draft.service.ts",
    "...(safe.details?{details:safe.details}:{})"
  ],
  [
    "GST validation",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-voucher-draft.service.ts",
    "details.gstNumber.toUpperCase()"
  ],
  [
    "Tax percentage uses integer rounding",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-voucher-draft.service.ts",
    "tax=(gross*basisPoints+5000n)/10000n"
  ],
  [
    "Item units are included in normalized snapshots",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-voucher-draft.service.ts",
    "...(unit?{unit}:{})"
  ],
  [
    "Creator is server-derived",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-voucher-draft.service.ts",
    "await currentVoucherEmployee(client,actor)"
  ],
  [
    "Creator is saved in revision",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-voucher-draft.service.ts",
    "...(preparedByEmployee?{preparedByEmployee}:{})"
  ],
  [
    "Employee lookup is own account scoped",
    "apps/backend/src/modules/cg-10-human-resources/application/hr-voucher-creator-source.ts",
    "e.root_realm_id=$1 AND e.account_ref=$2"
  ],
  [
    "Project code is canonical",
    "apps/backend/src/modules/cg-05-projects-field-operations/application/project-finance-source.ts",
    "code:p.code_norm"
  ],
  [
    "Project code saved in revision",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-voucher-draft.service.ts",
    "projectCode:project?.code"
  ],
  [
    "Web employee section",
    "apps/web/src/features/finance-accounting/finance-voucher-draft-workspace.tsx",
    "Employee / Creator Information"
  ],
  [
    "Android employee section",
    "apps/android-internal/src/features/finance-accounting/finance-voucher-draft-screen.tsx",
    "Employee / Creator Information"
  ],
  [
    "Web review snapshot",
    "apps/web/src/features/finance-accounting/finance-voucher-reviewer-workspace.tsx",
    "voucher.header.preparedByEmployee.employeeCode"
  ],
  [
    "Android review snapshot",
    "apps/android-internal/src/features/finance-accounting/finance-voucher-native-reviewer.tsx",
    "original.header.preparedByEmployee.employeeCode"
  ],
  [
    "Web unit and tax preview",
    "apps/web/src/features/finance-accounting/finance-voucher-draft-workspace.tsx",
    "voucherPreview(items,form.tax,form.charges,form.taxPercent)"
  ],
  [
    "Android unit and tax preview",
    "apps/android-internal/src/features/finance-accounting/finance-voucher-draft-screen.tsx",
    "voucherPreview(items,form.tax,form.charges,form.taxPercent)"
  ],
  [
    "Report filter uses verified payment evidence",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-reports.service.ts",
    "pv.status='VERIFIED'"
  ],
  [
    "Report filters include reversals",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-reports.service.ts",
    "vp.journal_id=COALESCE(j.reversal_of_id,j.id)"
  ],
  [
    "Web payroll permission gating",
    "apps/web/src/app/(admin)/admin/finance/reports/page.tsx",
    "showPayroll={actions.includes(\"payroll.runs.view\")&&actions.includes(\"payroll.compensation.view\")}"
  ],
  [
    "Android payroll permission gating",
    "apps/android-internal/src/features/identity-access/staff-authentication-screen.tsx",
    "showPayroll={roleActions.includes(\"payroll.runs.view\")&&roleActions.includes(\"payroll.compensation.view\")}"
  ],
  [
    "Web payroll existing API",
    "apps/web/src/features/finance-accounting/finance-reports-workspace.tsx",
    "/api/payroll/runs/dashboard?"
  ],
  [
    "Android payroll existing API",
    "apps/android-internal/src/features/finance-accounting/finance-native-reports.tsx",
    "/api/v1/payroll/runs/dashboard?"
  ],
  [
    "Web budget project filter",
    "apps/web/src/features/finance-accounting/finance-reports-workspace.tsx",
    "budgetQuery.set(\"projectRef\",projectRef)"
  ],
  [
    "Android budget project filter",
    "apps/android-internal/src/features/finance-accounting/finance-native-reports.tsx",
    "...(projectRef?{projectRef}:{})})"
  ],
  [
    "Payroll owner permission remains enforced",
    "apps/backend/src/modules/cg-11-payroll-compensation/application/payroll-run.service.ts",
    "await this.identity.assertCurrent(tx,a,\"payroll.compensation.view\")"
  ]
];
for(const [name,path,expected] of checks)test(name,()=>assert.ok(readFileSync(new URL("../"+path,import.meta.url),"utf8").includes(expected),path+" missing expected contract"));
