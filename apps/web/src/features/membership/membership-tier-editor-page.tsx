import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {FoundationAdminNav} from "../../shared/foundation-admin-nav";
import {UnavailablePage} from "../../shared/unavailable-page";
import {MembershipWorkspace} from "./membership-workspace";
import type {CG04Tier} from "@careganga/api-contracts";

export async function MembershipTierEditorPage({tierRef:ref}:{tierRef?:string}){
 if(ref&&!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(ref))return <UnavailablePage title="Membership plan unavailable" description="Choose a current plan from Membership." linkLabel="Return to dashboard"/>;
 const token=(await cookies()).get("cg_staff_session")?.value;if(!token)redirect("/admin/login");
 try{
  const base=process.env.BACKEND_URL;if(!base)throw Error("Unavailable");
  const headers={Authorization:"Bearer "+token};
  const [me,rights]=await Promise.all([fetch(new URL("/api/identity/me",base),{headers,cache:"no-store",signal:AbortSignal.timeout(8000)}),fetch(new URL("/api/access/effective",base),{headers,cache:"no-store",signal:AbortSignal.timeout(8000)})]);
  if(me.status===401||rights.status===401)redirect("/admin/login");
  if(!me.ok||!rights.ok)throw Error("Unavailable");
  const actor=await me.json(),access=await rights.json();
  if(typeof actor?.displayName!=="string"||typeof actor?.roleName!=="string"||!Array.isArray(access?.actions))throw Error("Unavailable");
  const actions=(access.actions as unknown[]).filter((x):x is {key:string}=>!!x&&typeof x==="object"&&"key" in x&&typeof x.key==="string").map(x=>x.key);
  if(!actions.includes("membership.tier.manage"))return <UnavailablePage title="Membership access unavailable" description="Your current role cannot manage subscription tiers." linkLabel="Return to dashboard"/>;
  let tier:CG04Tier|undefined;
  if(ref){const res=await fetch(new URL("/api/v1/membership/tiers/"+encodeURIComponent(ref),base),{headers,cache:"no-store",signal:AbortSignal.timeout(8000)});if(res.status===401)redirect("/admin/login");if(!res.ok)throw Error("Unavailable");tier=await res.json() as CG04Tier;if(tier.ref!==ref||!Number.isSafeInteger(tier.version))throw Error("Unavailable");}
  return <div className="shell"><FoundationAdminNav active="membership" initialActions={actions} displayName={actor.displayName} roleName={actor.roleName} canViewRoles={actions.includes("roles.view")} canViewAccounts={actions.includes("accounts.view")} canViewBranches={actions.includes("foundation.branches.view")} canViewFoundation={actions.includes("foundation.profile.view")}/><main className="workspace"><MembershipWorkspace key={ref??"new"} initialMode={ref?"edit":"create"} initialTier={tier} canViewMembers={actions.includes("membership.members.view")}/></main></div>;
 }catch(e){if(e&&typeof e==="object"&&"digest" in e&&typeof e.digest==="string"&&e.digest.startsWith("NEXT_REDIRECT"))throw e;return <UnavailablePage title="Membership plan unavailable" description="The current plan or access could not be confirmed." linkLabel="Return to dashboard"/>;}
}
