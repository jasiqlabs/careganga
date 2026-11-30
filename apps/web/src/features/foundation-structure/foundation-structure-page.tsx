import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FoundationAdminNav } from "../../shared/foundation-admin-nav";
import { FoundationStructurePanel } from "./foundation-structure-panel";
import { AccessDeniedView } from "../../shared/access-denied-view";
import { UnavailablePage } from "../../shared/unavailable-page";

export async function FoundationStructurePage({departmentRoute,initialDepartmentRef,initialSection}:{departmentRoute?:"list"|"new"|"detail";initialDepartmentRef?:string;initialSection?:"profile"|"geography"}={}){
  const token=(await cookies()).get("cg_staff_session")?.value;
  if(!token)redirect("/admin/login");
  const backend=process.env.BACKEND_URL;
  if(!backend)return <UnavailablePage title="Foundation information unavailable" description="Protected records stay hidden until the service is available." linkLabel="Return to my account" />;
  try{
    const headers={Authorization:"Bearer "+token};
    const [actorResult,rightsResult]=await Promise.all([
      fetch(new URL("/api/identity/me",backend),{headers,cache:"no-store",signal:AbortSignal.timeout(7000)}),
      fetch(new URL("/api/access/effective",backend),{headers,cache:"no-store",signal:AbortSignal.timeout(7000)})
    ]);
    if(actorResult.status===401||rightsResult.status===401)redirect("/admin/login");
    if(!actorResult.ok||!rightsResult.ok)throw new Error("Unverified Foundation access");
    const actor:unknown=await actorResult.json(),rights:unknown=await rightsResult.json();
    if(!actor||typeof actor!=="object"||!("displayName" in actor)||typeof actor.displayName!=="string"||
      !("roleName" in actor)||typeof actor.roleName!=="string"||
      !rights||typeof rights!=="object"||!("actions" in rights)||!Array.isArray(rights.actions))
      throw new Error("Unverified Foundation access");
    const actions=(rights.actions as unknown[])
      .filter((x):x is {key:string}=>Boolean(x)&&typeof x==="object"&&x!==null&&"key" in x&&typeof (x as {key:unknown}).key==="string")
      .map(x=>x.key);
    const canView=actions.some(key=>["foundation.profile.view","foundation.geography.view","foundation.departments.view"].includes(key));
    if(!canView||(departmentRoute&&!actions.includes("foundation.departments.view"))||(departmentRoute==="new"&&!actions.includes("foundation.departments.manage")))
      return <AccessDeniedView reason="You do not have permission to view this Foundation information." />;
    return <div className="shell">
      <FoundationAdminNav initialActions={Array.from(actions)} canViewFinance={actions.includes("finance.accounts.view")} canViewVouchers={actions.includes("finance.vouchers.view")} active="foundation" displayName={actor.displayName} roleName={actor.roleName}
        canViewRoles={actions.includes("roles.view")}
        canViewAccounts={actions.includes("accounts.view")}
        canManageSecurityPolicy={actions.includes("identity.security-policy.manage")}
        canViewSettings={actions.includes("platform.settings.view")}
        canViewAudit={actions.includes("platform.audit.view")}
        canViewRecovery={actions.includes("platform.recovery.view")}
        canViewFoundation={canView}/>
      <main className="workspace"><FoundationStructurePanel key={departmentRoute+":"+(initialDepartmentRef??"")+":"+(initialSection??"")} actions={actions} departmentRoute={departmentRoute} initialDepartmentRef={initialDepartmentRef} initialSection={initialSection}/></main>
    </div>;
  }catch(e){
    if(e&&typeof e==="object"&&"digest" in e&&typeof e.digest==="string"&&e.digest.startsWith("NEXT_REDIRECT"))throw e;
    return <UnavailablePage title="Foundation access cannot be verified" description="Protected information stays hidden until your role and session are confirmed." linkLabel="Return to my account" />;
  }
}
