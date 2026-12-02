import type {ReactNode} from "react";
import Link from "next/link";
import type {FoundationAdminNavProps} from "./foundation-admin-nav";
import {HealthcareShellFrame} from "./healthcare-shell-frame";

export function buildHealthcareNavProps({
 actor, actions, active
}:{
 actor:{displayName:string;roleName:string};
 actions:ReadonlySet<string>;
 active:FoundationAdminNavProps["active"];
}):FoundationAdminNavProps{
 const has=(key:string)=>actions.has(key);
 return {
  active,
  initialActions:Array.from(actions),
  labERPEnabled:process.env.CAREGANGA_ERP_LAB_ENABLED==="true",
  displayName:actor.displayName,
  roleName:actor.roleName,
  canViewRoles:has("roles.view"),
  canViewAccounts:has("accounts.view")||
   (has("accounts.create")&&has("roles.assign")),
  canViewHealthNetwork:has("health.providers.view"),
  canViewCenterPortal:has("health.centers.draft.edit"),
  canViewDoctors:has("health.doctors.view"),
  canViewSchedules:has("health.schedules.view"),
  canViewPatientIntake:has("health.patients.intake"),
  canViewVisitQueue:has("health.visits.manage"),
  canViewPatientAdmin:has("health.patients.admin.view"),
  canViewFoundation:has("foundation.profile.view"),
  canViewBranches:has("foundation.branches.view"),
  canViewCms:has("cms.content.view"),
  canViewFinance:has("finance.accounts.view"),
  canViewVouchers:has("finance.vouchers.view"),
  canViewApprovals:has("approvals.view")||has("approvals.propose"),
  canViewSupport:has("support.cases.view")||has("support.faq.manage"),
  canManageSecurityPolicy:has("identity.security-policy.manage"),
  canViewSettings:has("platform.settings.view"),
  canViewAudit:has("platform.audit.view"),
  canViewRecovery:has("platform.recovery.view"),
  canViewCommunications:has("communications.notifications.view")||
   has("communications.notices.manage"),
 };
}

/**
 * Presentation-only wrapper for existing authorized healthcare admin pages.
 * The owning route must verify the session, role and operation permission before
 * rendering this shell. No protected data or permission checks live here.
 */
export function HealthcareAdminShell({
 actor, actions, active, children, pageLabel
}:{
 actor:{displayName:string;roleName:string};
 actions:ReadonlySet<string>;
 active:FoundationAdminNavProps["active"];
 children:ReactNode;
 pageLabel?:string;
}){
 const names:Partial<Record<FoundationAdminNavProps["active"],string>>={
  healthNetwork:"Healthcare providers",healthDoctors:"Doctor registrations",
  healthDiagnostics:"Lab Test Master & Pricing",
  healthLabPricing:"My Lab Pricing",
  healthLabOrders:"Lab Orders & Samples",
  healthLabEquipment:"Lab Equipment & Quality",
  healthAssistancePolicies:"Foundation Contribution Policies",
  healthLiabilities:"Foundation Healthcare Obligations",
  healthSettlements:"Healthcare Provider Settlements",
  healthSchedules:"Doctor schedules",healthPatientIntake:"Patient registration",
  healthVisitQueue:"Consultation queue",healthClinicianActivity:"My consultations",
  healthPatientAdmin:"Patients and bookings"
 };
 const currentPage=pageLabel??names[active]??"Healthcare";
 const breadcrumb=<nav className="cg-health-breadcrumb" aria-label="Healthcare page location">
  {active==="healthCenter"
   ? <span aria-current="page">My healthcare center</span>
   : <>
     <Link href="/admin/dashboard">Dashboard</Link>
     <span aria-hidden="true">/</span>
     <span>Healthcare</span>
     <span aria-hidden="true">/</span>
     <span aria-current="page">{currentPage}</span>
    </>}
 </nav>;
 return <HealthcareShellFrame
  navProps={buildHealthcareNavProps({actor,actions,active})}
  breadcrumb={breadcrumb}>
  {children}
 </HealthcareShellFrame>;
}
