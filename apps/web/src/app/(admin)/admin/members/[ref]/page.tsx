import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {FoundationAdminNav} from "../../../../../shared/foundation-admin-nav";
import {UnavailablePage} from "../../../../../shared/unavailable-page";
import {MemberDetail} from "../../../../../features/membership/member-detail";
export const dynamic="force-dynamic";
export const metadata={title:"Member Details | CareGanga Foundation",robots:{index:false,follow:false}};
export default async function MemberDetailsPage({params}:{params:Promise<{ref:string}>}){
 const {ref}=await params;
 if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(ref))return <UnavailablePage title="Member unavailable" description="Choose a member from the directory." linkLabel="Return to dashboard"/>;
 const token=(await cookies()).get("cg_staff_session")?.value;if(!token)redirect("/admin/login");
 const base=process.env.BACKEND_URL;
 try{
  if(!base)throw Error("Unavailable");
  const headers={Authorization:"Bearer "+token};
  const [me,rights]=await Promise.all([fetch(new URL("/api/identity/me",base),{headers,cache:"no-store",signal:AbortSignal.timeout(8000)}),fetch(new URL("/api/access/effective",base),{headers,cache:"no-store",signal:AbortSignal.timeout(8000)})]);
  if(me.status===401||rights.status===401)redirect("/admin/login");if(!me.ok||!rights.ok)throw Error("Access unavailable");
  const actor=await me.json(),access=await rights.json();
  if(typeof actor?.displayName!=="string"||typeof actor?.roleName!=="string"||!Array.isArray(access?.actions))throw Error("Access unavailable");
  const actions=access.actions.filter((x:unknown):x is {key:string}=>!!x&&typeof x==="object"&&"key" in x&&typeof x.key==="string").map((x:{key:string})=>x.key);
  const canMembers=actions.includes("membership.members.view"),canIssueDocs=actions.includes("membership.documents.issue");
  if(!canMembers)return <UnavailablePage title="Members access unavailable" description="Your current role cannot access member records or reviews." linkLabel="Return to dashboard"/>;
  return <div className="shell"><FoundationAdminNav active="members" initialActions={actions} displayName={actor.displayName} roleName={actor.roleName} canViewRoles={actions.includes("roles.view")} canViewAccounts={actions.includes("accounts.view")} canViewBranches={actions.includes("foundation.branches.view")} canViewFoundation={actions.includes("foundation.profile.view")}/><main className="workspace"><MemberDetail key={ref} memberRef={ref} canIssueDocs={canIssueDocs}/></main></div>;
 }catch(e){if(e&&typeof e==="object"&&"digest" in e&&typeof e.digest==="string"&&e.digest.startsWith("NEXT_REDIRECT"))throw e;return <UnavailablePage title="Membership unavailable" description="We cannot confirm your membership access." linkLabel="Return to dashboard"/>;}
}
