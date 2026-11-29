import { Fragment, useState, type ReactNode } from "react";

type MenuLink = { key: string; label: string; href: string };
const groups: readonly { name: string; heading?: boolean; keys: readonly string[] }[] = [
  { name: "DASHBOARD", heading: false, keys: ["dashboard"] },
  { name: "USER & ACCESS MANAGEMENT", keys: ["accounts", "roles", "approvals", "members", "volunteers"] },
  { name: "ORGANIZATION MANAGEMENT", keys: ["branches", "foundation", "cmsImpact", "cmsNgo"] },
  { name: "PROJECT & FIELD OPERATIONS", keys: ["projects", "fieldVisits", "beneficiaries", "tasks", "activities"] },
  { name: "DONATIONS & FINANCE", keys: ["campaigns", "donations", "financeVouchers", "financeDashboard", "finance", "financeReports", "financeInvoices", "financeInvoiceReviews", "financeClaims", "financeClaimReviews", "financeBudgets", "financeBudgetReviews", "csr", "csrFunds", "membership", "referrals", "rewards", "mis"] },
  { name: "HEALTHCARE", keys: ["healthNetwork", "healthCenter", "healthDoctors", "healthDiagnostics", "healthLabPricing", "healthLabOrders", "healthLabEquipment", "healthAssistancePolicies", "healthLiabilities", "healthSettlements", "healthSchedules", "healthPatientIntake", "healthVisitQueue", "healthClinicianActivity", "healthPatientAdmin"] },
  { name: "", heading: false, keys: ["inventory"] },
  { name: "HUMAN RESOURCE", keys: ["hr", "hrAttendance", "hrLeave", "hrPerformance", "hrRegistration", "hrApprovals", "hrVerification", "hrDirectory", "hrIdManagement", "hrRoleAssignment", "hrLetters", "hrIdGenerator", "hrPayrollSetup", "hrTransfer", "hrExit", "hrOwnDocuments", "hrOwnLeave", "hrAllowance", "hrProfile"] },
  { name: "PAYROLL & SALARY", keys: ["payroll"] },
  { name: "COMMUNICATION & CMS", keys: ["communications", "cms", "cmsHero", "cmsTeam", "cmsProjects", "cmsGallery", "cmsMedia", "cmsBlog", "support", "documents", "account", "policy", "settings", "audit", "recovery"] },
];
const submenus: Record<string, { label?: string; listLabel: string; extra: readonly string[]; fallback?: boolean }> = {
  cmsNgo: { listLabel: "80G Tax Benefit", extra: ["cmsPan", "cmsRegistration", "cmsAnnual", "cmsFinancial", "cmsTransparency"] },
  campaigns: { listLabel: "All Campaigns", extra: ["campaignCreate"] },
  donations: { listLabel: "All Donations", extra: [] },
  financeVouchers: { label: "Voucher Entry & Approval", listLabel: "Voucher Drafts", extra: ["financeReviews"], fallback: true },
  hrLetters: { listLabel: "Letter & Memo Management", extra: ["hrCreateLetter", "hrAppointmentLetter", "hrOfferLetter", "hrJoiningLetter", "hrExperienceLetter", "hrRelievingLetter"] },
};

/** Organize already-authorized links; never manufacture a route or grant. */
export function FoundationAdminMenuGroups<T extends MenuLink>({ links, collapsed, active, query = "", renderItem, renderIcon }: {
  links: readonly T[];
  collapsed: boolean;
  active: string;
  query?: string;
  renderItem: (item: T, nested?: boolean, selectedOverride?: boolean) => ReactNode;
  renderIcon: (key: string) => ReactNode;
}) {
  const [overrides, setOverrides] = useState<{ active: string; values: Record<string, boolean> }>({ active, values: {} });
  const needle = query.trim().toLowerCase();
  const matches = (item: T) => !needle || item.label.toLowerCase().includes(needle);
  const visible = new Map(links.map(item => [item.key, item]));
  const ordered = groups.map(group => ({ ...group, items: group.keys.flatMap(key => {
    const menu = submenus[key];
    const primary = visible.get(key);
    const extra = menu?.extra.flatMap(childKey => {
      const child = visible.get(childKey);
      return child ? [child] : [];
    }) ?? [];
    const representative = primary ?? (menu?.fallback ? extra[0] : undefined);
    if (!representative) return [];
    const item = menu?.label ? { ...representative, label: menu.label } : representative;
    const children = menu ? [...(primary ? [{ ...primary, label: menu.listLabel }] : []), ...extra] : [];
    const filteredChildren = matches(item) ? children : children.filter(matches);
    return matches(item) || filteredChildren.length ? [{ item, children: filteredChildren }] : [];
  }) })).filter(group => group.items.length > 0);
  return <>
    {ordered.map(group => <div key={group.keys[0]} className="sidebar-group">
      {group.heading !== false && (collapsed ? <div className="sidebar-collapsed-divider" aria-hidden="true" /> : <p className="sidebar-section">{group.name}</p>)}
      {group.items.map(({item, children}) => {
        const selected = active === item.key || children.some(child => child.key === active);
        if (collapsed && children.length) return <Fragment key={item.key}>{renderItem(children.find(child => child.key === active) ?? children[0], false, selected)}</Fragment>;
        if (!children.length) return <Fragment key={item.key}>{renderItem(item, false, selected)}</Fragment>;
        const expanded = !!needle || ((overrides.active === active ? overrides.values[item.key] : undefined) ?? selected);
        return <div key={item.key}>
          <button type="button" className={`sidebar-link${selected ? " selected" : ""}`} aria-expanded={expanded}
            style={{width:"100%",border:0,background:"transparent",cursor:needle?"default":"pointer",textAlign:"left",minHeight:0}}
            onClick={() => {if (!needle) setOverrides(old => ({active,values:{...(old.active === active ? old.values : {}),[item.key]:!expanded}}));}}>
            <span className="sidebar-link-icon">{renderIcon(item.key)}</span>
            <span className="sidebar-link-text">{item.label}</span>
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" style={{marginLeft:"auto",flexShrink:0}}><path d={expanded?"M4 10l4-4 4 4":"M4 6l4 4 4-4"}/></svg>
          </button>
          {expanded && <div style={{borderLeft:"1px solid rgba(187,203,230,.16)",marginLeft:13,paddingLeft:12,display:"grid",gap:2}}>
            {children.map(child => <Fragment key={child.key}>{renderItem(child,true)}</Fragment>)}
          </div>}
        </div>;
      })}
    </div>)}
    {ordered.length === 0 && <p className="sidebar-empty">No matching permitted menu item.</p>}
  </>;
}
