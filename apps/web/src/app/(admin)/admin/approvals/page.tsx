import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {FoundationAdminNav} from "../../../../shared/foundation-admin-nav";
import {RegistrationInbox} from "../../../../features/registration-approvals/registration-inbox";
import {AccessDeniedView} from "../../../../shared/access-denied-view";
import {UnavailablePage} from "../../../../shared/unavailable-page";
export const dynamic="force-dynamic";

export default async function ApprovalsPage(){
  const token=(await cookies()).get("cg_staff_session")?.value;
  if(!token)redirect("/admin/login");
  const backend=process.env.BACKEND_URL;
  if(!backend)return <UnavailablePage title="Approvals unavailable" description="Foundation access cannot be verified." />;
  try{
    const headers={Authorization:"Bearer "+token};
    const [me,effective]=await Promise.all([
      fetch(new URL("/api/identity/me",backend),{headers,cache:"no-store",
        signal:AbortSignal.timeout(7000)}),
      fetch(new URL("/api/access/effective",backend),{headers,cache:"no-store",
        signal:AbortSignal.timeout(7000)})
    ]);
    if([me,effective].some(x=>x.status===401))redirect("/admin/login");
    if([me,effective].some(x=>x.status===403))
      return <AccessDeniedView reason="Protected approval records require permission." />;
    if(!me.ok||!effective.ok)throw Error("Cannot verify access");
    const actor:unknown=await me.json(),rights:unknown=await effective.json();
    if(!actor||typeof actor!=="object"||!("displayName" in actor)||
      typeof actor.displayName!=="string"||!("roleName" in actor)||
      typeof actor.roleName!=="string"||!rights||typeof rights!=="object"||
      !("actions" in rights)||!Array.isArray(rights.actions))
      throw Error("No verified permission evidence");
    const keys=(rights.actions as unknown[]).filter((x):x is {key:string}=>
      !!x&&typeof x==="object"&&"key" in x&&typeof x.key==="string").map(x=>x.key);
    const canAccess=keys.includes("approvals.view")||keys.includes("approvals.propose");
    const canMember=["approvals.review","membership.applications.review","documents.files.view"].every(k=>keys.includes(k));
    const canVolunteer=["approvals.review","volunteers.applications.review","documents.files.view"].every(k=>keys.includes(k));
    const canProjects=keys.includes("projects.view");
    const canVisits=keys.includes("projects.visits.view");
    if(!canAccess&&!canMember&&!canVolunteer&&!canProjects&&!canVisits)
      return <AccessDeniedView reason="Protected approval records require permission." />;
    return <div className="shell">
      <FoundationAdminNav initialActions={Array.from(keys)} canViewFinance={keys.includes("finance.accounts.view")} canViewVouchers={keys.includes("finance.vouchers.view")} active="approvals" displayName={actor.displayName}
        roleName={actor.roleName} canViewRoles={keys.includes("roles.view")}
        canViewAccounts={keys.includes("accounts.view")||
          (keys.includes("accounts.create")&&keys.includes("roles.assign"))}
        canManageSecurityPolicy={keys.includes("identity.security-policy.manage")}
        canViewSettings={keys.includes("platform.settings.view")}
        canViewAudit={keys.includes("platform.audit.view")}
        canViewRecovery={keys.includes("platform.recovery.view")}
        canViewApprovals canViewDocuments={keys.includes("documents.files.view")&&keys.includes("documents.files.manage")&&(keys.includes("approvals.view")||keys.includes("approvals.propose"))}
        canViewCommunications={keys.includes("communications.notifications.view")||
          keys.includes("communications.notices.manage")||
          keys.includes("communications.delivery.view")}
        canViewSupport={keys.includes("support.cases.view")||keys.includes("support.faq.manage")}/>
      <main className="workspace"><RegistrationInbox canAccess={canAccess} canMember={canMember} canVolunteer={canVolunteer}
        canProjects={canProjects} canVisits={canVisits}
        mayConfigure={keys.includes("approvals.process.manage")}
        mayPropose={keys.includes("approvals.propose")}
        mayReview={keys.includes("approvals.review")}/></main>
    </div>;
  }catch(error){
    if(error&&typeof error==="object"&&"digest" in error&&
      typeof error.digest==="string"&&error.digest.startsWith("NEXT_REDIRECT"))throw error;
    return <UnavailablePage title="Cannot verify approvals" description="Protected approval data remains hidden until your session is verified." />;
  }
}
