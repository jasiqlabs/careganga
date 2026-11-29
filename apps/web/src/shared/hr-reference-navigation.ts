/** Original HR navigation backed by existing CG-10 capabilities. Self-service remains available to authenticated staff. */
export const hrReferenceViews = ["dashboard","attendance","leave","performance","registration","approvals","directory","profile"] as const;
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
    ...(has("hr.employees.view") ? [{key:"hrDirectory" as const,view:"directory" as const,label:"Employee Directory",href:"/admin/hr?view=directory"}] : []),
    {key:"hrProfile" as const,view:"profile" as const,label:"My employment",href:"/admin/hr?view=profile"},
  ];
}
