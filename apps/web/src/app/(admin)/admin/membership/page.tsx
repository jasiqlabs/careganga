import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {FoundationAdminNav} from "../../../../shared/foundation-admin-nav";
import {UnavailablePage} from "../../../../shared/unavailable-page";
import {MembershipWorkspace} from "../../../../features/membership/membership-workspace";
import {MemberRoster} from "../../../../features/membership/member-roster";
export const dynamic="force-dynamic";
export default async function MembershipPage({searchParams}:{searchParams:Promise<{view?:string|string[];create?:string|string[]}>}){
 const params=await searchParams;
 const requestedMembers=params.view==="members";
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
  const canTiers=actions.includes("membership.tier.manage"),canMembers=actions.includes("membership.members.view"),canExport=actions.includes("membership.members.export"),canIssueDocs=actions.includes("membership.documents.issue");
  const canReview=["membership.applications.review","approvals.review","documents.files.view"].every(k=>actions.includes(k));
  if(params.create==="1"&&!canTiers)return <UnavailablePage title="Membership tier access unavailable" description="Your current role cannot create subscription tiers." linkLabel="Return to dashboard"/>;
  const membersView=requestedMembers||!canTiers;
  if(membersView&&!canMembers&&!canReview&&canIssueDocs)redirect("/admin/settings/documents");
  if((membersView&&!canMembers&&!canReview&&!canIssueDocs)||(!membersView&&!canTiers))return <UnavailablePage title="Membership access unavailable" description="Your current role cannot access membership plans or members." linkLabel="Return to dashboard"/>;
  return <div className="shell"><FoundationAdminNav active={membersView?"members":"membership"} initialActions={actions} displayName={actor.displayName} roleName={actor.roleName} canViewRoles={actions.includes("roles.view")} canViewAccounts={actions.includes("accounts.view")} canViewBranches={actions.includes("foundation.branches.view")} canViewFoundation={actions.includes("foundation.profile.view")}/><main className="workspace">{!membersView?<MembershipWorkspace canViewMembers={canMembers} canExport={canExport} canIssueDocs={canIssueDocs} canReview={canReview} initialCreate={params.create==="1"}/>:<div className="cg04-admin" style={{width:"100%",maxWidth:"none"}}>{canReview&&!canMembers&&<p><a href="/admin/membership/reviews">Review protected membership applications</a></p>}{canMembers&&<MemberRoster canExport={canExport} canIssueDocs={canIssueDocs} canReview={canReview}/>}</div>}</main></div>;
 }catch(e){if(e&&typeof e==="object"&&"digest" in e&&typeof e.digest==="string"&&e.digest.startsWith("NEXT_REDIRECT"))throw e;return <UnavailablePage title="Membership unavailable" description="We cannot confirm your membership access." linkLabel="Return to dashboard"/>;}
}
