import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import Link from "next/link";
import {FoundationAdminNav} from "../../../../shared/foundation-admin-nav";
import {hrReferenceLinks,isHrReferenceView,hrCardholderOptions,hrCardholderSelection} from "../../../../shared/hr-reference-navigation";
import {UnavailablePage} from "../../../../shared/unavailable-page";
import {HrEnrollmentWorkspace} from "../../../../features/human-resources/hr-enrollment-workspace";
import {HrAttendance} from "../../../../features/human-resources/hr-attendance";
import {MemberRoster} from "../../../../features/membership/member-roster";
import {VolunteerStaffWorkspace} from "../../../../features/volunteers/volunteer-staff-workspace";
import {HrDocuments} from "../../../../features/human-resources/hr-documents";
import {HrEmploymentChanges} from "../../../../features/human-resources/hr-employment-changes";
import {HrAppraisalWorkspace,HrMyAppraisals} from "../../../../features/human-resources/hr-appraisals";
import {HrWorkspaceNavigation} from "../../../../features/human-resources/hr-workspace-navigation";
import {HrMyProfile} from "../../../../features/human-resources/hr-my-profile";
import {HrEnrollmentReviews} from "../../../../features/human-resources/hr-enrollment-reviews";
export const dynamic="force-dynamic";

/** Original CareGanga private HR home — no public employee master. */
export default async function FoundationHrPage({searchParams}:{searchParams:Promise<{view?:string|string[];cardholder?:string|string[]}>}){
 const params=await searchParams;
 const requested=params.view;
 const view=isHrReferenceView(requested)?requested:undefined;
 const token=(await cookies()).get("cg_staff_session")?.value;
 if(!token)redirect("/admin/login");
 const endpoint=process.env.BACKEND_URL;
 if(!endpoint)return <UnavailablePage title="Employee records unavailable"
  description="We cannot verify current staff permissions." linkLabel="Return to dashboard"/>;
 try{
  const headers={Authorization:"Bearer "+token};
  const [me,rights]=await Promise.all([
   fetch(new URL("/api/identity/me",endpoint),{headers,cache:"no-store",
    signal:AbortSignal.timeout(8000)}),
   fetch(new URL("/api/access/effective",endpoint),{headers,cache:"no-store",
    signal:AbortSignal.timeout(8000)})
  ]);
  if(me.status===401||rights.status===401)redirect("/admin/login");
  if(!me.ok||!rights.ok)throw Error("Access unavailable");
  const actor:unknown=await me.json(),access:unknown=await rights.json();
  if(!actor||typeof actor!=="object"||!("displayName" in actor)||!("roleName" in actor)||
   typeof actor.displayName!=="string"||typeof actor.roleName!=="string"||
   !access||typeof access!=="object"||!("actions" in access)||!Array.isArray(access.actions))
   throw Error("Permissions unavailable");
  const actions=access.actions.filter((v:unknown):v is {key:string}=>Boolean(v)&&
   typeof v==="object"&&v!==null&&"key" in v&&
   typeof (v as {key:unknown}).key==="string").map(v=>v.key);
  const has=(key:string)=>actions.includes(key);
  const referenceLinks=hrReferenceLinks(has);
  const directLink=referenceLinks.find(link=>link.view===view);
  const cardholder=view==="id-generator"?hrCardholderSelection(has,params.cardholder):null;
  if(view==="id-generator"&&!cardholder)return <UnavailablePage title="ID card access unavailable" description="Your current role cannot access the selected cardholder workflow." linkLabel="Return to dashboard"/>;
  if(view==="leave"&&!directLink)redirect("/admin/hr?view=my-leave");
  if(requested!==undefined&&!directLink)return <UnavailablePage title="HR access unavailable" description="Your current Foundation role cannot access this HR workflow." linkLabel="Return to dashboard"/>;
  const active=directLink?.key??(has("hr.employees.view")?"hr":"hrProfile");
  const title=directLink?.label??(has("hr.employees.view")?"HR Dashboard":"My employment");
  const letterKind=view==="appointment-letter"?"APPOINTMENT":view==="offer-letter"?"OFFER":view==="joining-letter"?"JOINING":view==="experience-letter"?"EXPERIENCE":view==="relieving-letter"?"RELIEVING":undefined;
  const directContent=view==="my-documents"?<HrDocuments key={view} mode="own"/>
   :view==="my-leave"?<HrAttendance key={view} view="leave"/>
   :view==="allowance"?<HrMyProfile key={view} canViewAllowances={has("finance.claims.view")} canRequestAllowances={has("finance.claims.create")} canUploadAllowanceBill={has("documents.files.manage")&&has("documents.files.view")}/>
   :view==="attendance"||view==="leave"?<HrAttendance key={view} view={view}
    canViewStaff={view==="attendance"&&has("hr.attendance.view")} canCorrect={view==="attendance"&&has("hr.attendance.correct")}
    canReviewCorrection={view==="attendance"&&has("hr.attendance.review")&&has("approvals.review")}
    canReviewLeave={view==="leave"&&has("hr.leave.view")} canManageLeave={view==="leave"&&has("hr.leave.policies.manage")}
    canConfigure={view==="attendance"&&has("hr.shifts.manage")&&has("hr.attendance.view")&&has("hr.employees.view")}/>
   :view==="registration"||view==="directory"?<HrEnrollmentWorkspace key={view} canViewApps={view==="registration"&&has("hr.applications.view")}
    canManage={view==="registration"&&has("hr.applications.manage")} canViewEmployees={view==="directory"&&has("hr.employees.view")}
    canSelectAccounts={view==="registration"&&has("accounts.select")} canSelectRoles={view==="registration"&&has("roles.select")}
    canViewPrivate={has("hr.employees.private.view")} canManagePrivate={has("hr.employees.private.manage")}/>
   :view==="verification"?<HrEnrollmentWorkspace key="verification" verificationOnly canViewApps={has("hr.applications.view")} canManage={has("hr.applications.manage")} canViewEmployees={false} canSelectAccounts={false} canSelectRoles={false} canViewPrivate={has("hr.employees.private.view")} canManagePrivate={false}/>
   :view==="approvals"?<HrEnrollmentReviews canConfigure={has("approvals.process.manage")}/>
   :view==="performance"?<><HrMyAppraisals/>{has("hr.appraisals.manage")&&<HrAppraisalWorkspace/>}</>
   :view==="create-letter"||letterKind?<HrDocuments key={view} mode="manage" family="LETTERS" fixedKind={letterKind} initialWorkspace="create" canIssue={has("documents.letters.issue")} canApproveTemplate={has("hr.documents.review")} canRevoke={has("documents.letters.revoke")}/>
   :view==="id-generator"?<div key={view+cardholder} style={{display:"grid",gap:14,minWidth:0}}>
    <section style={{padding:14,background:"#fff",border:"1px solid #e1e5eb",borderRadius:13}} aria-label="Select cardholder">
     <h2 style={{fontSize:15,margin:"0 0 10px"}}>1. Select Cardholder</h2>
     <nav aria-label="Cardholder categories" style={{display:"flex",flexWrap:"wrap",gap:8}}>{hrCardholderOptions(has).map(option=><Link key={option.value} href={"/admin/hr?view=id-generator&cardholder="+option.value} aria-current={cardholder===option.value?"page":undefined} style={{flex:"1 1 130px",padding:10,textAlign:"center",borderRadius:8,background:cardholder===option.value?"#edf3ff":"#f8fafc",color:cardholder===option.value?"#244a9f":"#475569",fontWeight:cardholder===option.value?700:500}}>{option.label}</Link>)}</nav>
     <p style={{fontSize:12,color:"#64748b",marginBottom:0}}>Choose an approved record. Each category uses its existing protected document workflow.</p>
    </section>
    {cardholder==="employee"&&has("hr.documents.manage")&&<HrDocuments mode="manage" family="EMPLOYEE_ID" initialWorkspace="create" canIssue={has("documents.letters.issue")} canApproveTemplate={has("hr.documents.review")} canRevoke={has("documents.letters.revoke")}/>}
    {cardholder==="member"&&has("membership.members.view")&&has("membership.documents.issue")&&<MemberRoster canExport={false} canIssueDocs/>}
    {cardholder==="volunteer"&&has("volunteers.view")&&has("volunteers.documents.issue")&&<VolunteerStaffWorkspace canReview={false} canRoster canExport={false} canConfigure={false} canIssueCards canReimburse={false} canImport={false}/>}
   </div>
   :view==="id-management"||view==="letters"?<div key={view} style={{display:"grid",gap:18,minWidth:0}}>
    {has("hr.documents.manage")&&<HrDocuments mode="manage" family={view==="letters"?"LETTERS":"EMPLOYEE_ID"} initialWorkspace="register" canIssue={has("documents.letters.issue")} canApproveTemplate={has("hr.documents.review")} canRevoke={has("documents.letters.revoke")}/>}
    {has("hr.documents.review")&&has("approvals.review")&&<HrDocuments mode="review" family={view==="letters"?"LETTERS":"EMPLOYEE_ID"}/>}
   </div>
   :view==="transfer"||view==="exit"?<div key={view} style={{display:"grid",gap:18,minWidth:0}}>
    {has("hr.changes.manage")&&<HrEmploymentChanges mode="manage" fixedFamily={view==="exit"?"EXIT":"TRANSFER"} canSelectRoles={has("roles.select")}/>}
    {has("hr.changes.review")&&has("approvals.review")&&<HrEmploymentChanges mode="review" fixedFamily={view==="exit"?"EXIT":"TRANSFER"}/>}
   </div>:null;
  // Every authenticated staff user can read ONLY their own employment status.
  // Protected HR application directory remains behind separate server RBAC.
  return <div className="shell">
   <FoundationAdminNav active={active} initialActions={actions}
    displayName={actor.displayName} roleName={actor.roleName}
    canViewRoles={actions.includes("roles.view")}
    canViewAccounts={actions.includes("accounts.view")}
    canViewBranches={actions.includes("foundation.branches.view")}
    canViewFoundation={actions.includes("foundation.profile.view")}/>
   <main className="workspace">
    <nav aria-label="Breadcrumb" style={{marginBottom:"1rem"}}>
     <Link href="/admin/dashboard">Dashboard</Link> / {title}
    </nav>
    <header style={{marginBottom:18}}>
     <h1>{title}</h1>
     <p style={{color:"var(--cg-muted)"}}>
      Your current Foundation employment status and, if permitted, employee applications.
     </p>
    </header>
    {directContent??<HrWorkspaceNavigation key={view??"legacy"} initialSection={view==="profile"?"profile":undefined} canViewBirthdays={actions.includes("hr.employees.private.view")&&actions.includes("hr.applications.view")} canViewLeave={actions.includes("hr.leave.view")} canViewDashboard={actions.includes("hr.employees.view")} canAddEmployee={actions.includes("hr.applications.view")&&actions.includes("hr.applications.manage")} sections={[
     {id:"profile",label:"My employment & allowances",content:<>    <HrMyProfile canViewAllowances={actions.includes("finance.claims.view")} canRequestAllowances={actions.includes("finance.claims.create")} canUploadAllowanceBill={actions.includes("documents.files.manage")&&actions.includes("documents.files.view")}/>
</>},
     ...((actions.includes("hr.applications.view")||actions.includes("hr.employees.view")||(actions.includes("hr.employees.review")&&actions.includes("approvals.review")))?[{id:"employees",label:"Employees & enrollment",content:<>    {(actions.includes("hr.applications.view")||actions.includes("hr.employees.view"))&&
     <HrEnrollmentWorkspace canViewApps={actions.includes("hr.applications.view")} canManage={actions.includes("hr.applications.manage")}
       canViewEmployees={actions.includes("hr.employees.view")}
       canSelectAccounts={actions.includes("accounts.select")}
       canSelectRoles={actions.includes("roles.select")}
       canViewPrivate={actions.includes("hr.employees.private.view")}
       canManagePrivate={actions.includes("hr.employees.private.manage")}/> }
    {actions.includes("hr.employees.review")&&actions.includes("approvals.review")&&
      <HrEnrollmentReviews canConfigure={actions.includes("approvals.process.manage")}/>}
</>}]:[]),
     {id:"attendance",label:"Attendance & leave",content:<>    <HrAttendance canViewStaff={actions.includes("hr.attendance.view")} canCorrect={actions.includes("hr.attendance.correct")} canReviewCorrection={actions.includes("hr.attendance.review")&&actions.includes("approvals.review")} canReviewLeave={actions.includes("hr.leave.view")} canManageLeave={actions.includes("hr.leave.policies.manage")} canConfigure={actions.includes("hr.shifts.manage")&&
      actions.includes("hr.attendance.view")&&actions.includes("hr.employees.view")}/>
</>},
     {id:"performance",label:"Performance",content:<>    <HrMyAppraisals/>
    {actions.includes("hr.appraisals.manage")&&<HrAppraisalWorkspace/>}
</>},
     {id:"changes",label:"Employment changes",content:<>    <HrEmploymentChanges mode="own"/>
    {actions.includes("hr.changes.manage")&&<HrEmploymentChanges mode="manage" canSelectRoles={actions.includes("roles.select")}/>}
    {actions.includes("hr.changes.review")&&actions.includes("approvals.review")&&<HrEmploymentChanges mode="review"/>}
</>},
     {id:"documents",label:"Letters & ID cards",content:<>    <HrDocuments mode="own"/>
    {actions.includes("hr.documents.manage")&&<HrDocuments mode="manage" canIssue={actions.includes("documents.letters.issue")} canApproveTemplate={actions.includes("hr.documents.review")} canRevoke={actions.includes("documents.letters.revoke")}/>}
    {actions.includes("hr.documents.review")&&actions.includes("approvals.review")&&<HrDocuments mode="review"/>}
</>}
    ]}/>}
   </main>
  </div>;
 }catch(error){
  if(error&&typeof error==="object"&&"digest" in error&&
   typeof error.digest==="string"&&error.digest.startsWith("NEXT_REDIRECT"))
   throw error;
  return <UnavailablePage title="Employee access cannot be verified"
   description="Protected employee information remains hidden until access can be checked."
   linkLabel="Return to my account"/>;
 }
}
