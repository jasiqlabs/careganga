import {cookies} from "next/headers";
import Link from "next/link";
import {redirect} from "next/navigation";
import {FoundationAdminNav} from "../../../../../shared/foundation-admin-nav";
import {financeReportEntry} from "../../../../../features/finance-accounting/finance-report-entry";
import {FinanceReportsWorkspace} from "../../../../../features/finance-accounting/finance-reports-workspace";
import {UnavailablePage} from "../../../../../shared/unavailable-page";
import {AccessDeniedView} from "../../../../../shared/access-denied-view";
export const dynamic="force-dynamic";

/** Original U35-U38 Foundation-only posted finance ledger and reconciliation. */
export default async function FinanceReportsPage({searchParams}:{searchParams:Promise<{view?:string|string[]}>}){
 const entry=financeReportEntry((await searchParams).view);
 const token=(await cookies()).get("cg_staff_session")?.value;
 if(!token)redirect("/admin/login");
 const backend=process.env.BACKEND_URL;
 if(!backend)return <UnavailablePage title="Reports temporarily unavailable" description="Foundation access cannot be verified. Try again when the service is available." linkLabel="Return to my account" />;
 try{
  const headers={Authorization:"Bearer "+token};
  const [me,right]=await Promise.all([
   fetch(new URL("/api/identity/me",backend),{headers,cache:"no-store",signal:AbortSignal.timeout(7000)}),
   fetch(new URL("/api/access/effective",backend),{headers,cache:"no-store",signal:AbortSignal.timeout(7000)})
  ]);
  if(me.status===401||right.status===401)redirect("/admin/login");
  if(!me.ok||!right.ok)throw Error("Current role unavailable");
  const actor:unknown=await me.json(),access:unknown=await right.json();
  if(!actor||typeof actor!=="object"||!("displayName" in actor)||
     !("roleName" in actor)||typeof actor.displayName!=="string"||
     typeof actor.roleName!=="string"||!access||typeof access!=="object"||
     !("actions" in access)||!Array.isArray(access.actions))
    throw Error("Current role could not be verified");
  const actions=access.actions.filter((v:unknown):v is {key:string}=>Boolean(v)&&
    typeof v==="object"&&v!==null&&"key" in v&&
    typeof (v as {key:unknown}).key==="string").map(v=>v.key);
  const canCreate=actions.includes("finance.reconciliation.manage");
  const canView=actions.includes("finance.reports.view");
  const canManage=canCreate;
  if(!canView)return <AccessDeniedView reason="Your role cannot open Foundation financial statements. Ask an Administrator for access." />;
  return <div className="shell">
   <FoundationAdminNav initialActions={Array.from(actions)} active={entry.active} displayName={actor.displayName}
    roleName={actor.roleName} canViewRoles={actions.includes("roles.view")}
    canViewAccounts={actions.includes("accounts.view")}
    canManageSecurityPolicy={actions.includes("identity.security-policy.manage")}
    canViewSettings={actions.includes("platform.settings.view")}
    canViewAudit={actions.includes("platform.audit.view")}
    canViewRecovery={actions.includes("platform.recovery.view")}
    canViewApprovals={actions.includes("approvals.view")||actions.includes("approvals.propose")}
    canViewDocuments={actions.includes("documents.files.view")&&actions.includes("documents.files.manage")}
    canViewCommunications={actions.includes("communications.notifications.view")}
    canViewSupport={actions.includes("support.cases.view")}
    canViewFoundation={actions.includes("foundation.profile.view")}
    canViewBranches={actions.includes("foundation.branches.view")}
    canViewFinance={actions.includes("finance.accounts.view")}
    canViewVouchers={actions.includes("finance.vouchers.view")}
    canViewClaims={actions.includes("finance.claims.view")}
    canViewFinanceReports={true}/>
   <main className="workspace"><FinanceReportsWorkspace key={entry.title} initialView={entry.initialView} entryTitle={entry.title} incomeOnly={entry.incomeOnly}
     showPayroll={actions.includes("payroll.runs.view")&&actions.includes("payroll.compensation.view")}
     showSalarySetup={actions.includes("payroll.compensation.view")} showClaimApprovals={actions.includes("finance.claims.manage")}
     canOpenJournal={actions.includes("finance.accounts.view")&&actions.includes("finance.journals.post")}
     quickActions={[
      ...(actions.includes("finance.vouchers.view")&&actions.includes("finance.vouchers.manage")?[{label:"Create Voucher",href:"/admin/finance/vouchers/new"}]:[]),
      ...(["approvals.review","finance.vouchers.view","documents.files.view"].every(k=>actions.includes(k))?[{label:"Approve Vouchers",href:"/admin/finance/voucher-approvals"}]:[]),
      ...(actions.includes("finance.invoices.view")&&actions.includes("finance.invoices.manage")?[{label:"Generate Invoice",href:"/admin/finance/invoices/new"}]:[]),
      ...(actions.includes("finance.invoices.view")?[{label:"Invoices & Receipts",href:"/admin/finance/invoices"}]:[]),
      {label:"Ledger Book",href:"/admin/finance/reports?view=general-ledger"},
      ...(actions.includes("payroll.runs.view")&&actions.includes("payroll.compensation.view")?[{label:actions.includes("payroll.runs.manage")?"Run Payroll":"Payroll",href:"/admin/payroll"}]:[]),
      ...(actions.includes("finance.vouchers.view")?[{label:"Vouchers & Payments",href:"/admin/finance/vouchers"}]:[]),
      ...(actions.includes("finance.budgets.view")?[{label:"Budgets",href:"/admin/finance/budgets"}]:[]),
      ...(actions.includes("finance.accounts.view")?[{label:"Accounts",href:"/admin/finance"}]:[]),
      ...(actions.includes("finance.claims.view")||actions.includes("finance.claims.create")?[{label:"Expenses",href:"/admin/finance/claims"}]:[]),
      ...(actions.includes("mis.reports.view")||actions.includes("mis.dashboard.view")?[{label:"MIS Reports",href:"/admin/mis"}]:[]),
      ...(actions.includes("platform.audit.view")?[{label:"Audit Logs",href:"/admin/audit"}]:[]),
      {label:"Income",href:"/admin/finance/reports?view=income"}
     ]}
     canReconcile={actions.includes("finance.reconciliation.manage")&&actions.includes("documents.files.manage")}
     canUploadStatement={actions.includes("finance.reconciliation.manage")&&actions.includes("documents.files.manage")}
     canVerify={actions.includes("finance.reconciliation.review")&&actions.includes("approvals.review")&&actions.includes("documents.files.view")}/></main>
  </div>;
 }catch(e){
  if(e&&typeof e==="object"&&"digest" in e&&typeof e.digest==="string"&&
   e.digest.startsWith("NEXT_REDIRECT"))throw e;
  return <UnavailablePage title="Cannot verify reports access" description="Financial statements remain inaccessible until the current Foundation role can be verified." linkLabel="Return to my account" />;
 }
}
