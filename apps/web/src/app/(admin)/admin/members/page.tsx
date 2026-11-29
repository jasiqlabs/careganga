import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {FoundationAdminNav} from "../../../../shared/foundation-admin-nav";
import {UnavailablePage} from "../../../../shared/unavailable-page";
import {MemberStaffIntake} from "../../../../features/membership/member-staff-intake";
import {MemberRoster} from "../../../../features/membership/member-roster";
import {MemberReviewPanel} from "../../../../features/membership/member-review-panel";
import {MemberDocumentManager} from "../../../../features/membership/member-document-manager";
export const dynamic="force-dynamic";
export const metadata={title:"Members | CareGanga Foundation",robots:{index:false,follow:false}};
export default async function MembersPage({searchParams}:{searchParams:Promise<{view?:string|string[]}>}){
 const {view}=await searchParams;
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
  const canMembers=actions.includes("membership.members.view"),canExport=actions.includes("membership.members.export"),canIssueDocs=actions.includes("membership.documents.issue");
  const canReview=["membership.applications.review","approvals.review","documents.files.view"].every(k=>actions.includes(k));
  const canIntake=canMembers&&canReview;
  const showIntake=canIntake&&view==="intake";
  const showReviews=canReview&&(view==="pending"||!canMembers&&!canIssueDocs);
  if(!canMembers&&!canReview&&!canIssueDocs)return <UnavailablePage title="Members access unavailable" description="Your current role cannot access member records or reviews." linkLabel="Return to dashboard"/>;
  return <div className="shell"><FoundationAdminNav active="members" initialActions={actions} displayName={actor.displayName} roleName={actor.roleName} canViewRoles={actions.includes("roles.view")} canViewAccounts={actions.includes("accounts.view")} canViewBranches={actions.includes("foundation.branches.view")} canViewFoundation={actions.includes("foundation.profile.view")}/><main className="workspace"><div className="cg04-admin cg04-members-page"><header className="cg04-header"><div><h1>Members</h1><p className="cg04-muted">Membership management and application review</p></div>{canReview&&<a className="cg04-members-link" href="/admin/membership/reviews">All application reviews</a>}</header>{canMembers&&canReview&&<nav className="cg04-members-sections" aria-label="Member management views"><a aria-current={!showReviews&&!showIntake?"page":undefined} href="/admin/members">Approved Members</a><a aria-current={showReviews?"page":undefined} href="/admin/members?view=pending">Pending Applications</a>{canIntake&&<a aria-current={showIntake?"page":undefined} href="/admin/members?view=intake">Add Member / Import</a>}</nav>}{showIntake?<MemberStaffIntake/>:showReviews?<MemberReviewPanel key="pending" initialStatus="PENDING" canConfigure={actions.includes("approvals.process.manage")}/>:<>{canMembers&&<MemberRoster canExport={canExport} canIssueDocs={canIssueDocs} canLifecycle={canIntake&&actions.includes("foundation.branches.admin")}/>} {canIssueDocs&&!canMembers&&<MemberDocumentManager/>}</>}</div></main></div>;
 }catch(e){if(e&&typeof e==="object"&&"digest" in e&&typeof e.digest==="string"&&e.digest.startsWith("NEXT_REDIRECT"))throw e;return <UnavailablePage title="Membership unavailable" description="We cannot confirm your membership access." linkLabel="Return to dashboard"/>;}
}
