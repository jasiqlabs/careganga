/** Original HR navigation backed by existing CG-10 capabilities. Self-service remains available to authenticated staff. */
export const hrReferenceViews = ["dashboard","attendance","leave","performance","registration","approvals","verification","directory","id-management","letters","id-generator","transfer","exit","profile","create-letter","appointment-letter","offer-letter","joining-letter","experience-letter","relieving-letter","my-documents","my-leave","allowance"] as const;
export type HrReferenceView = typeof hrReferenceViews[number];
export function isHrReferenceView(value: unknown): value is HrReferenceView {
  return typeof value === "string" && (hrReferenceViews as readonly string[]).includes(value);
}
/** Original B41 cardholder categories, delegated to their existing owner workflows. */
export function hrCardholderOptions(has:(action:string)=>boolean){
 return [
  ...(has("volunteers.view")&&has("volunteers.documents.issue")?[{value:"volunteer" as const,label:"Volunteer"}]:[]),
  ...(has("membership.members.view")&&has("membership.documents.issue")?[{value:"member" as const,label:"Member"}]:[]),
  ...(has("hr.documents.manage")?[{value:"employee" as const,label:"Staff / Employee"}]:[])
 ];
}
export function hrCardholderSelection(has:(action:string)=>boolean,requested:unknown){
 const options=hrCardholderOptions(has);
 if(requested===undefined)return options.find(x=>x.value==="employee")?.value??options[0]?.value??null;
 return options.find(x=>x.value===requested)?.value??null;
}
export function hrReferenceLinks(has: (action: string) => boolean) {
  return [
    ...(has("hr.employees.view") ? [{key:"hr" as const,view:"dashboard" as const,label:"HR Dashboard",href:"/admin/hr"}] : []),
    {key:"hrAttendance" as const,view:"attendance" as const,label:has("hr.attendance.view")||has("hr.attendance.correct")||(has("hr.attendance.review")&&has("approvals.review"))?"Attendance Management":"My attendance",href:"/admin/hr?view=attendance"},
    ...(has("hr.leave.view")||has("hr.leave.policies.manage") ? [{key:"hrLeave" as const,view:"leave" as const,label:"Leave Management",href:"/admin/hr?view=leave"}] : []),
    {key:"hrPerformance" as const,view:"performance" as const,label:"Performance",href:"/admin/hr?view=performance"},
    ...(has("hr.applications.view") ? [{key:"hrRegistration" as const,view:"registration" as const,label:"Employee Registration",href:"/admin/hr?view=registration"}] : []),
    ...(has("hr.employees.review")&&has("approvals.review") ? [{key:"hrApprovals" as const,view:"approvals" as const,label:"Pending Approvals",href:"/admin/hr?view=approvals"}] : []),
    ...(has("hr.applications.view")&&has("hr.applications.manage") ? [{key:"hrVerification" as const,view:"verification" as const,label:"Employee Verification",href:"/admin/hr?view=verification"}] : []),
    ...(has("hr.employees.view") ? [{key:"hrDirectory" as const,view:"directory" as const,label:"Employee Directory",href:"/admin/hr?view=directory"}] : []),
    ...((has("hr.documents.manage")||(has("hr.documents.review")&&has("approvals.review"))) ? [{key:"hrIdManagement" as const,view:"id-management" as const,label:"Employee ID Management",href:"/admin/hr?view=id-management"}] : []),
    ...(has("accounts.view")&&has("roles.assign") ? [{key:"hrRoleAssignment" as const,view:"role-assignment" as const,label:"Role Assignment",href:"/admin/accounts?view=role-assignment"}] : []),
    ...((has("hr.documents.manage")||(has("hr.documents.review")&&has("approvals.review"))) ? [{key:"hrLetters" as const,view:"letters" as const,label:"Letters",href:"/admin/hr?view=letters"}] : []),
    ...(has("hr.documents.manage") ? [
      {key:"hrCreateLetter" as const,view:"create-letter" as const,label:"Create Letter",href:"/admin/hr?view=create-letter"},
      {key:"hrAppointmentLetter" as const,view:"appointment-letter" as const,label:"Appointment Letter",href:"/admin/hr?view=appointment-letter"},
      {key:"hrOfferLetter" as const,view:"offer-letter" as const,label:"Offer Letter",href:"/admin/hr?view=offer-letter"},
      {key:"hrJoiningLetter" as const,view:"joining-letter" as const,label:"Joining Letter",href:"/admin/hr?view=joining-letter"},
      {key:"hrExperienceLetter" as const,view:"experience-letter" as const,label:"Experience Letter",href:"/admin/hr?view=experience-letter"},
      {key:"hrRelievingLetter" as const,view:"relieving-letter" as const,label:"Relieving Letter",href:"/admin/hr?view=relieving-letter"},
    ] : []),
    ...(hrCardholderOptions(has).length>0 ? [{key:"hrIdGenerator" as const,view:"id-generator" as const,label:"ID Card Generator",href:"/admin/hr?view=id-generator"}] : []),
    ...(has("payroll.compensation.view") ? [{key:"hrPayrollSetup" as const,view:"payroll-setup" as const,label:"Salary & Payroll Setup",href:"/admin/payroll?view=setup"}] : []),
    ...((has("hr.changes.manage")||(has("hr.changes.review")&&has("approvals.review"))) ? [{key:"hrTransfer" as const,view:"transfer" as const,label:"Transfer / Promotion",href:"/admin/hr?view=transfer"},{key:"hrExit" as const,view:"exit" as const,label:"Resignation / Exit",href:"/admin/hr?view=exit"}] : []),
    {key:"hrOwnDocuments" as const,view:"my-documents" as const,label:"Employee Documents",href:"/admin/hr?view=my-documents"},
    {key:"hrOwnLeave" as const,view:"my-leave" as const,label:"My Leave",href:"/admin/hr?view=my-leave"},
    ...(has("finance.claims.view")&&has("finance.claims.create") ? [{key:"hrAllowance" as const,view:"allowance" as const,label:"Request Allowance",href:"/admin/hr?view=allowance"}] : []),
    {key:"hrProfile" as const,view:"profile" as const,label:"My employment",href:"/admin/hr?view=profile"},
  ];
}
