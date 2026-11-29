/** Original HR navigation backed by existing CG-10 capabilities. Self-service remains available to authenticated staff. */
export const hrReferenceViews = ["dashboard","attendance","leave","performance","registration","approvals","verification","directory","id-management","letters","id-generator","transfer","exit","profile"] as const;
export type HrReferenceView = typeof hrReferenceViews[number];
export function isHrReferenceView(value: unknown): value is HrReferenceView {
  return typeof value === "string" && (hrReferenceViews as readonly string[]).includes(value);
}
export function hrReferenceLinks(has: (action: string) => boolean) {
  return [
    ...(has("hr.employees.view") ? [{key:"hr" as const,view:"dashboard" as const,label:"HR Dashboard",href:"/admin/hr"}] : []),
    {key:"hrAttendance" as const,view:"attendance" as const,label:has("hr.attendance.view")||has("hr.attendance.correct")||(has("hr.attendance.review")&&has("approvals.review"))?"Attendance Management":"My attendance",href:"/admin/hr?view=attendance"},
    {key:"hrLeave" as const,view:"leave" as const,label:has("hr.leave.view")||has("hr.leave.policies.manage")?"Leave Management":"My leave",href:"/admin/hr?view=leave"},
    {key:"hrPerformance" as const,view:"performance" as const,label:"Performance",href:"/admin/hr?view=performance"},
    ...(has("hr.applications.view") ? [{key:"hrRegistration" as const,view:"registration" as const,label:"Employee Registration",href:"/admin/hr?view=registration"}] : []),
    ...(has("hr.employees.review")&&has("approvals.review") ? [{key:"hrApprovals" as const,view:"approvals" as const,label:"Pending Approvals",href:"/admin/hr?view=approvals"}] : []),
    ...(has("hr.applications.view")&&has("hr.applications.manage") ? [{key:"hrVerification" as const,view:"verification" as const,label:"Employee Verification",href:"/admin/hr?view=verification"}] : []),
    ...(has("hr.employees.view") ? [{key:"hrDirectory" as const,view:"directory" as const,label:"Employee Directory",href:"/admin/hr?view=directory"}] : []),
    ...((has("hr.documents.manage")||(has("hr.documents.review")&&has("approvals.review"))) ? [{key:"hrIdManagement" as const,view:"id-management" as const,label:"Employee ID Management",href:"/admin/hr?view=id-management"}] : []),
    ...(has("accounts.view")&&has("roles.assign") ? [{key:"hrRoleAssignment" as const,view:"role-assignment" as const,label:"Role Assignment",href:"/admin/accounts?view=role-assignment"}] : []),
    ...((has("hr.documents.manage")||(has("hr.documents.review")&&has("approvals.review"))) ? [{key:"hrLetters" as const,view:"letters" as const,label:"Letters",href:"/admin/hr?view=letters"}] : []),
    ...(has("hr.documents.manage") ? [{key:"hrIdGenerator" as const,view:"id-generator" as const,label:"ID Card Generator",href:"/admin/hr?view=id-generator"}] : []),
    ...(has("payroll.compensation.view") ? [{key:"hrPayrollSetup" as const,view:"payroll-setup" as const,label:"Salary & Payroll Setup",href:"/admin/payroll?view=setup"}] : []),
    ...((has("hr.changes.manage")||(has("hr.changes.review")&&has("approvals.review"))) ? [{key:"hrTransfer" as const,view:"transfer" as const,label:"Transfer / Promotion",href:"/admin/hr?view=transfer"},{key:"hrExit" as const,view:"exit" as const,label:"Resignation / Exit",href:"/admin/hr?view=exit"}] : []),
    {key:"hrProfile" as const,view:"profile" as const,label:"My employment",href:"/admin/hr?view=profile"},
  ];
}
