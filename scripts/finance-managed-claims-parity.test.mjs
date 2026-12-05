// Static source contracts; these do not replace runtime integration tests.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const checks=[
  [
    "Native trends use original API",
    "apps/android-internal/src/features/finance-accounting/finance-native-managed-claims.tsx",
    "request<Dashboard>(token,base+\"/dashboard?source=\"+source+\"&month=\"+encodeURIComponent(month))"
  ],
  [
    "Native monthly values use server data",
    "apps/android-internal/src/features/finance-accounting/finance-native-managed-claims.tsx",
    "dashboardData.monthly.map(m=>"
  ],
  [
    "Native categories use server data",
    "apps/android-internal/src/features/finance-accounting/finance-native-managed-claims.tsx",
    "dashboardData.categories.map(x=>"
  ],
  [
    "Native approved amounts use server data",
    "apps/android-internal/src/features/finance-accounting/finance-native-managed-claims.tsx",
    "money(cards.approvedMinor)"
  ],
  [
    "Native dashboard failure isolated from register",
    "apps/android-internal/src/features/finance-accounting/finance-native-managed-claims.tsx",
    "setDashboardError(problem(e))"
  ],
  [
    "Native stale voucher fetch ignored",
    "apps/android-internal/src/features/finance-accounting/finance-native-managed-claims.tsx",
    "if(gen===detailGeneration.current)setVouchers(result.vouchers)"
  ],
  [
    "Native voucher retry available",
    "apps/android-internal/src/features/finance-accounting/finance-native-managed-claims.tsx",
    "label=\"Retry eligible vouchers\""
  ],
  [
    "Native original request key retained",
    "apps/android-internal/src/features/finance-accounting/finance-native-managed-claims.tsx",
    "requestKey:cmd.key"
  ],
  [
    "Web detail responses guarded",
    "apps/web/src/features/finance-accounting/finance-claim-management-workspace.tsx",
    "if(current===detailGeneration.current)setVouchers"
  ],
  [
    "Web close invalidates old reads",
    "apps/web/src/features/finance-accounting/finance-claim-management-workspace.tsx",
    "function closeDetail(){detailGeneration.current++;"
  ],
  [
    "Web confirmed update closes drawer",
    "apps/web/src/features/finance-accounting/finance-claim-management-workspace.tsx",
    "setPending(null);closeDetail();"
  ],
  [
    "Web voucher selection disabled while uncertain",
    "apps/web/src/features/finance-accounting/finance-claim-management-workspace.tsx",
    "disabled={busy||Boolean(pending)||detailLoading||Boolean(detailError)}"
  ],
  [
    "Web voucher retry available",
    "apps/web/src/features/finance-accounting/finance-claim-management-workspace.tsx",
    "Retry eligible vouchers"
  ],
  [
    "Backend manager permission retained",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-expense-claim.service.ts",
    "requireAction(bearer,\"finance.claims.manage\")"
  ],
  [
    "Backend managed register retains source restriction",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-expense-claim.service.ts",
    "($5::text='ALL' OR c.source_kind=$5)"
  ],
  [
    "Backend dashboard retains source restriction",
    "apps/backend/src/modules/cg-09-finance-accounting/application/finance-expense-claim.service.ts",
    "($2::text='ALL' OR source_kind=$2)"
  ]
];
for(const [name,path,expected] of checks)test(name,()=>assert.ok(readFileSync(new URL("../"+path,import.meta.url),"utf8").includes(expected),path+" missing expected contract"));
