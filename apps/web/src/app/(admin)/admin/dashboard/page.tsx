import { cookies } from "next/headers";
import {Suspense} from "react";
import { redirect } from "next/navigation";
import { FoundationAdminNav } from "../../../../shared/foundation-admin-nav";
import { AuthWelcomeListener } from "../../../../shared/auth-notification";
import { AccessVerificationView } from "../../../../shared/access-verification-view";
import { verifiedActionKeys } from "../../../../shared/verified-action-keys";
import { MisDashboardPanel } from "../../../../features/mis-reporting/mis-dashboard-panel";
import {FoundationDashboardQuickActions} from "../../../../features/mis-reporting/foundation-dashboard-overview";
import {CmsAdminWorkspace,CmsPageListProvider} from "../../../../features/cms-public-content/cms-admin-workspace";
import {publishedCmsNavigation} from "../../../../features/cms-public-content/cms-public-source";
async function DashboardWebsiteVisibility({canManage}:{canManage:boolean}){
 return <CmsPageListProvider><CmsAdminWorkspace visibilityOnly navigation={await publishedCmsNavigation()} canManage={canManage} canPublish={false} canReview={false}/></CmsPageListProvider>;
}


export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const token = (await cookies()).get("cg_staff_session")?.value;
  if (!token) redirect("/admin/login");

  const backend = process.env.BACKEND_URL;
  let current: { displayName: string; roleName: string; scope: string } | null = null;
  let invalidSession = false;
  let canViewRoles = false;
  let canViewAccounts = false;
  let canManageSecurityPolicy = false;
  let canViewSettings = false;
  let canViewAudit = false;
  let canViewRecovery = false;
  let canViewApprovals = false;
  let canViewDocuments = false;
  let canViewCommunications = false;
  let canViewSupport = false;
  let canViewFinance = false;
  let canViewVouchers = false;
  let canViewFoundation = false;
  let canViewBranches = false;
  // Already verified by the backend for this request; avoids temporary missing
  // healthcare/CMS/finance navigation before the shared sidebar rechecks access.
  let verifiedActions: string[] | undefined;

  if (backend) {
    try {
      const response = await fetch(new URL("/api/identity/me", backend), {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
        signal: AbortSignal.timeout(7000)
      });
      if (response.status === 401) invalidSession = true;
      if (response.ok) {
        const permissions = await fetch(new URL("/api/access/effective", backend), {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
          signal: AbortSignal.timeout(7000)
        });
        if (permissions.status === 401) invalidSession = true;
        if (permissions.ok) {
          const effective=verifiedActionKeys(await permissions.json());
          if(!effective)throw Error("Current permissions cannot be verified");
          const keys=Array.from(effective);
          verifiedActions=keys;
          canViewRoles = keys.includes("roles.view");
          canViewFinance = keys.includes("finance.accounts.view");
          canViewVouchers = keys.includes("finance.vouchers.view");
          canViewAccounts =
            keys.includes("accounts.view") ||
            (keys.includes("accounts.create") && keys.includes("roles.assign"));
          canManageSecurityPolicy = keys.includes("identity.security-policy.manage");
          canViewSettings = keys.includes("platform.settings.view");
          canViewAudit = keys.includes("platform.audit.view");
          canViewRecovery = keys.includes("platform.recovery.view");
          canViewApprovals = keys.includes("approvals.view") || keys.includes("approvals.propose");
          canViewDocuments =
            ["documents.files.view", "documents.files.manage"].every(key => keys.includes(key)) &&
            canViewApprovals;
          canViewSupport = keys.includes("support.cases.view") || keys.includes("support.faq.manage");
          canViewCommunications = keys.some(x =>
            [
              "communications.notifications.view",
              "communications.notices.manage",
              "communications.delivery.view"
            ].includes(x)
          );
          canViewFoundation = ["foundation.profile.view", "foundation.geography.view", "foundation.departments.view"].some(k => keys.includes(k));
          canViewBranches = keys.includes("foundation.branches.view");
        }
        const data: unknown = await response.json();
        if (
          data &&
          typeof data === "object" &&
          "displayName" in data &&
          "roleName" in data &&
          "scope" in data &&
          typeof data.displayName === "string" &&
          typeof data.roleName === "string" &&
          typeof data.scope === "string"
        ) {
          current = { displayName: data.displayName, roleName: data.roleName, scope: data.scope };
        }
      }
    } catch {
      /* Offline is not permission to show protected data. */
    }
  }

  if (invalidSession) redirect("/admin/login");
  if (!current || verifiedActions === undefined) {
    return <AccessVerificationView mode="unconfirmed-session" />;
  }

  return (
    <div className="shell">
      <AuthWelcomeListener displayName={current.displayName} roleName={current.roleName} />
      <FoundationAdminNav
        initialActions={verifiedActions}
        active="dashboard"
        displayName={current.displayName}
        roleName={current.roleName}
        canViewRoles={canViewRoles}
        canViewAccounts={canViewAccounts}
        canManageSecurityPolicy={canManageSecurityPolicy}
        canViewSettings={canViewSettings}
        canViewAudit={canViewAudit}
        canViewRecovery={canViewRecovery}
        canViewApprovals={canViewApprovals}
        canViewDocuments={canViewDocuments}
        canViewCommunications={canViewCommunications}
        canViewSupport={canViewSupport}
        canViewFinance={canViewFinance}
        canViewVouchers={canViewVouchers}
        canViewFoundation={canViewFoundation}
        canViewBranches={canViewBranches}
      />
      <main className="workspace">
        {!verifiedActions.includes("mis.dashboard.view")&&<section aria-label="Your workspace"><h1>Welcome, {current.displayName}</h1><p>Open the workspace available to your current role: {current.roleName}.</p></section>}
        {verifiedActions.includes("mis.dashboard.view")&&<MisDashboardPanel foundationLayout/>}
        <FoundationDashboardQuickActions actions={verifiedActions??[]}/>
        {verifiedActions?.includes("cms.content.view")&&<Suspense fallback={<p role="status">Checking published website visibility…</p>}><DashboardWebsiteVisibility canManage={verifiedActions.includes("cms.content.manage")}/></Suspense>}
        <details style={{marginTop:16}}><summary>Current access and session details</summary><p>Role: {current.roleName} · Scope: {current.scope} · Session verified</p></details>
      </main>
    </div>
  );
}
