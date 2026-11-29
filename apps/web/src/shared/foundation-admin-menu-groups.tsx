import { Fragment, type ReactNode } from "react";

type MenuLink = { key: string; label: string; href: string };
const groups: readonly { name: string; heading?: boolean; keys: readonly string[] }[] = [
  { name: "DASHBOARD", heading: false, keys: ["dashboard"] },
  { name: "USER & ACCESS MANAGEMENT", keys: ["accounts", "roles", "approvals", "members", "volunteers"] },
  { name: "ORGANIZATION MANAGEMENT", keys: ["branches", "foundation"] },
  { name: "PROJECT & FIELD OPERATIONS", keys: ["projects", "fieldVisits", "beneficiaries", "tasks", "activities"] },
  { name: "CAMPAIGNS & FUNDRAISING", keys: ["campaigns", "csr", "membership", "referrals"] },
  { name: "HEALTHCARE", keys: ["healthNetwork", "healthCenter", "healthDoctors", "healthDiagnostics", "healthLabPricing", "healthLabOrders", "healthLabEquipment", "healthAssistancePolicies", "healthLiabilities", "healthSettlements", "healthSchedules", "healthPatientIntake", "healthVisitQueue", "healthClinicianActivity", "healthPatientAdmin"] },
  { name: "", heading: false, keys: ["inventory"] },
  { name: "HUMAN RESOURCE", keys: ["hr"] },
  { name: "PAYROLL & SALARY", keys: ["payroll"] },
  { name: "FINANCE & ACCOUNTING", keys: ["finance", "financeVouchers", "financeReviews", "financeClaims", "financeClaimReviews", "financeInvoices", "financeInvoiceReviews", "financeBudgets", "financeBudgetReviews", "financeReports", "mis"] },
  { name: "PLATFORM & COMMUNICATIONS", keys: ["cms", "documents", "communications", "support", "account", "policy", "settings", "audit", "recovery"] },
];

/** Organize already-authorized links; never manufacture a route or grant. */
export function FoundationAdminMenuGroups<T extends MenuLink>({ links, collapsed, renderItem }: {
  links: readonly T[];
  collapsed: boolean;
  renderItem: (item: T) => ReactNode;
}) {
  const visible = new Map(links.map(item => [item.key, item]));
  const ordered = groups.map(group => ({ ...group, items: group.keys.flatMap(key => {
    const item = visible.get(key);
    return item ? [item] : [];
  }) })).filter(group => group.items.length > 0);
  return <>
    {ordered.map(group => <div key={group.keys[0]} className="sidebar-group">
      {group.heading !== false && (collapsed ? <div className="sidebar-collapsed-divider" aria-hidden="true" /> : <p className="sidebar-section">{group.name}</p>)}
      {group.items.map(item => <Fragment key={item.key}>{renderItem(item)}</Fragment>)}
    </div>)}
    {ordered.length === 0 && <p className="sidebar-empty">No matching permitted menu item.</p>}
  </>;
}
