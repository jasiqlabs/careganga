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
  donations: { label:"Donations", listLabel: "All Donations", extra: ["donationCreate"] },
  financeVouchers: { label: "Voucher Entry & Approval", listLabel: "Voucher Drafts", extra: ["financeReviews"], fallback: true },
  hrLetters: { listLabel: "Letter & Memo Management", extra: ["hrCreateLetter", "hrAppointmentLetter", "hrOfferLetter", "hrJoiningLetter", "hrExperienceLetter", "hrRelievingLetter"] },
};

/** Organize already-authorized links; never manufacture a route or grant. */
export function FoundationAdminMenuGroups<T extends MenuLink>({ links, collapsed, active, query = "", renderItem, renderIcon, onExpandSidebar }: {
  links: readonly T[];
  collapsed: boolean;
  active: string;
  query?: string;
  renderItem: (item: T, nested?: boolean, selectedOverride?: boolean) => ReactNode;
  renderIcon: (key: string) => ReactNode;
  onExpandSidebar?: () => void;
}) {
  const [overrides, setOverrides] = useState<{ active: string; values: Record<string, boolean> }>({ active, values: {} });
  const needle = query.trim().toLowerCase();
  const matches = (item: T) => !needle || item.label.toLowerCase().includes(needle);
  const visible = new Map(links.map(item => [item.key, item]));
  type Entry = {key:string;label:string;item?:T;children:T[];selected:boolean};
  const ordered = groups.map(group => ({ ...group, items: group.keys.flatMap<Entry>(key => {
    const menu = submenus[key];
    const primary = visible.get(key);
    const extra = menu?.extra.flatMap(childKey => {
      const child = visible.get(childKey);
      return child ? [child] : [];
    }) ?? [];
    if (!primary && !extra.length) return [];
    if (!menu && primary) return matches(primary) ? [{ key, label: primary.label, item: primary, children: [] as T[], selected: active === key }] : [];
    if (!menu) return [];
    // A permitted child remains reachable even if its sibling list is denied.
    // The parent is a disclosure only, never a fabricated authorized route.
    const label = menu.label ?? primary?.label ?? ({cmsNgo:"NGO Information",campaigns:"Campaigns",hrLetters:"Letters"} as Record<string,string>)[key] ?? menu.listLabel;
    const children = [...(primary ? [{ ...primary, label: menu.listLabel }] : []), ...extra];
    const parentMatches = !needle || label.toLowerCase().includes(needle);
    const filteredChildren = parentMatches ? children : children.filter(matches);
    if (!filteredChildren.length) return [];
    return [{ key, label, item: undefined, children: filteredChildren, selected: children.some(child => child.key === active) }];
  }) })).filter(group => group.items.length > 0);
  return <>
    {ordered.map(group => <div key={group.keys[0]} className="sidebar-group">
      {group.heading !== false && (collapsed ? <div className="sidebar-collapsed-divider" aria-hidden="true" /> : <p className="sidebar-section">{group.name}</p>)}
      {group.items.map(({key,label,item,children,selected}) => {
        if (item) return <Fragment key={key}>{renderItem(item, false, selected)}</Fragment>;
        // Compact mode must not navigate to an arbitrary sibling. Expand the
        // actual authorized menu, or render all its children if no expansion is supplied.
        if (collapsed && !onExpandSidebar) return <Fragment key={key}>{children.map(child => <Fragment key={child.key}>{renderItem(child,false,child.key===active)}</Fragment>)}</Fragment>;
        const expanded = !collapsed && (!!needle || ((overrides.active === active ? overrides.values[key] : undefined) ?? selected));
        const activate = () => {
          if (collapsed) {
            setOverrides(old => ({active,values:{...(old.active===active?old.values:{}),[key]:true}}));
            onExpandSidebar?.();
          } else if (!needle) setOverrides(old => ({active,values:{...(old.active===active?old.values:{}),[key]:!expanded}}));
        };
        return <div key={key}>
          <button type="button" className={`sidebar-link${selected ? " selected" : ""}`} aria-expanded={expanded}
            aria-label={label} title={collapsed?label:undefined}
            style={{width:"100%",border:0,background:"transparent",cursor:needle&&!collapsed?"default":"pointer",textAlign:"left",minHeight:0}}
            onClick={activate}>
            <span className="sidebar-link-icon">{renderIcon(key)}</span>
            {!collapsed && <><span className="sidebar-link-text">{label}</span>
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" style={{marginLeft:"auto",flexShrink:0}}><path d={expanded?"M4 10l4-4 4 4":"M4 6l4 4 4-4"}/></svg></>}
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
