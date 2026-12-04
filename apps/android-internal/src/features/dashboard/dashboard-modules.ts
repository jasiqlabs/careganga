import type { CG01SessionView } from "@careganga/api-contracts";

export type ModuleCategory =
  | "DASHBOARD"
  | "USER & ACCESS MANAGEMENT"
  | "ORGANIZATION MANAGEMENT"
  | "PROJECT & FIELD OPERATIONS"
  | "DONATIONS & FINANCE"
  | "HEALTHCARE"
  | "INVENTORY"
  | "HUMAN RESOURCE"
  | "PAYROLL & SALARY"
  | "COMMUNICATION & CMS";

export interface DrawerSubmenuConfig {
  key: string;
  label?: string;
  listLabel: string;
  extra: readonly string[];
}

export const DRAWER_SUBMENUS: Record<string, DrawerSubmenuConfig> = {
  cmsNgo: {
    key: "cmsNgo",
    label: "NGO Information",
    listLabel: "80G Tax Benefit",
    extra: ["cmsPan", "cmsRegistration", "cmsAnnual", "cmsFinancial", "cmsTransparency"]
  },
  campaigns: {
    key: "campaigns",
    label: "Campaigns",
    listLabel: "All Campaigns",
    extra: ["campaignCreate", "campaignReview"]
  },
  donations: {
    key: "donations",
    label: "Donations",
    listLabel: "All Donations",
    extra: ["donationCreate"]
  },
  financeVouchers: {
    key: "financeVouchers",
    label: "Voucher Entry & Approval",
    listLabel: "Voucher Drafts",
    extra: ["financeReviews"]
  },
  hrLetters: {
    key: "hrLetters",
    label: "Letters",
    listLabel: "Letter & Memo Management",
    extra: [
      "hrCreateLetter",
      "hrAppointmentLetter",
      "hrOfferLetter",
      "hrJoiningLetter",
      "hrExperienceLetter",
      "hrRelievingLetter"
    ]
  }
};

export interface DashboardModuleItem {
  key: string;
  title: string;
  shortLabel: string;
  description: string;
  category: ModuleCategory;
  iconName:
    | "user"
    | "home"
    | "users"
    | "shield"
    | "lock"
    | "approvals"
    | "documents"
    | "notifications"
    | "mail"
    | "send"
    | "support"
    | "coins"
    | "receipt"
    | "file-text"
    | "wallet"
    | "sliders"
    | "bar-chart"
    | "building"
    | "key";
  iconBg: string;
  iconColor: string;
  onOpen: () => void;
}

export interface BottomNavTabItem {
  id: string;
  label: string;
  iconName: "home" | "user" | "users" | "approvals" | "coins" | "building" | "receipt" | "notifications" | "support" | "shield" | "more";
  badge?: number;
  onPress: () => void;
}

export interface ModuleActionHandlers {
  openDashboard: () => void;
  openAccount: () => void;
  openAccounts: () => void;
  openRoles: () => void;
  openPolicy: () => void;
  openPlatformConfiguration: () => void;
  openApprovals: () => void;
  openPatientAdmin: () => void;
  openPatientQueue: () => void;
  openClinicianActivity: () => void;
  openLabOrders: () => void;
  openLabEquipment: () => void;
  openHealthcarePolicies: () => void;
  openCenterMerchant: () => void;
  openFoundationLiabilities: () => void;
  openMonthlyProviderSettlements: () => void;
  openPartnerSettlements: () => void;
  openLabTestMaster: () => void;
  openMyLabPricing: () => void;
  openPatientBooking: () => void;
  openDoctorLeaveReviews: () => void;
  openOwnCenterPortal: () => void;
  openWebsiteCms: () => void;
  openOurImpactPage?: () => void;
  openNgoInfoPage?: () => void;
  openFinancialReportsPage?: () => void;
  openWebsiteGalleryPage?: () => void;
  openHeroBannersPage?: () => void;
  openMediaLibraryPage?: () => void;
  openBlogManagementPage?: () => void;
  openTeamMembersPage?: () => void;
  openUpcomingProjectsPage?: () => void;
  openHealthDoctorManagement: () => void;
  openCenterContentPublisher: () => void;
  openHealthProviderManagement: () => void;
  openHealthReviews: () => void;
  openDocuments: () => void;
  openNotifications: () => void;
  openCommunications: () => void;
  openNoticeAdmin: () => void;
  openSupport: () => void;
  openFinanceReview: () => void;
  openVoucherOnly: () => void;
  openFinanceClaimReviews: () => void;
  openFinanceClaims: () => void;
  openInvoice: () => void;
  openInvoiceReview: () => void;
  openBudget: () => void;
  openBudgetReview: () => void;
  openReports: () => void;
  openMis: () => void;
  openFinance: () => void;
  openFoundation?: () => void;
  openBranches: () => void;
  openHr: () => void;
  openPayroll: () => void;
  openProjects: () => void;
  openBeneficiaries: () => void;
  openCampaigns: () => void;
  openCsr: () => void;
  openTasks: () => void;
  openActivities: () => void;
  openFieldVisits: () => void;
  openOperationsSummary: () => void;
  openInventory: () => void;
  openRewards: () => void;
  openMembership: () => void;
  openVolunteers: () => void;
  openChangePassword: () => void;
}

/**
 * Resolves the authorized modules for the current session based strictly on effective role permissions.
 * Aligned with Web Foundation navigation structure, naming, grouping, and RBAC rules.
 * Never displays unauthorized modules.
 */
export function getAuthorizedModules(
  roleActions: string[],
  actor: CG01SessionView | null,
  handlers: ModuleActionHandlers
): DashboardModuleItem[] {
  if (!actor) return [];

  const has = (action: string) => roleActions.includes(action);
  const list: DashboardModuleItem[] = [];

  // ----------------------------------------------------
  // SECTION 1: DASHBOARD (heading: false)
  // ----------------------------------------------------
  list.push({
    key: "dashboard",
    title: "Dashboard",
    shortLabel: "Dashboard",
    description: "Foundation management command center and operational overview.",
    category: "DASHBOARD",
    iconName: "home",
    iconBg: "#E0F2FE",
    iconColor: "#0284C7",
    onOpen: handlers.openDashboard
  });

  // ----------------------------------------------------
  // SECTION 2: USER & ACCESS MANAGEMENT
  // ----------------------------------------------------
  if (has("accounts.view") || (has("accounts.create") && has("roles.assign"))) {
    list.push({
      key: "accounts",
      title: "Users Management",
      shortLabel: "Users",
      description: "Manage Foundation staff accounts, assignments and status.",
      category: "USER & ACCESS MANAGEMENT",
      iconName: "users",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openAccounts
    });
  }

  if (has("roles.view")) {
    list.push({
      key: "roles",
      title: "Roles & Permissions",
      shortLabel: "Roles",
      description: "Inspect system roles, permission matrices and action mappings.",
      category: "USER & ACCESS MANAGEMENT",
      iconName: "shield",
      iconBg: "#F3E8FF",
      iconColor: "#7C3AED",
      onOpen: handlers.openRoles
    });
  }

  if (
    has("approvals.view") ||
    has("approvals.propose") ||
    (has("approvals.review") &&
      has("documents.files.view") &&
      (has("membership.applications.review") || has("volunteers.applications.review")))
  ) {
    list.push({
      key: "approvals",
      title: "Registration & Approval",
      shortLabel: "Approvals",
      description: "Review pending organizational proposals and status submissions.",
      category: "USER & ACCESS MANAGEMENT",
      iconName: "approvals",
      iconBg: "#FFEDD5",
      iconColor: "#EA580C",
      onOpen: handlers.openApprovals
    });
  }

  if (
    has("membership.members.view") ||
    has("membership.documents.issue") ||
    (has("approvals.review") &&
      has("membership.applications.review") &&
      has("documents.files.view"))
  ) {
    list.push({
      key: "members",
      title: "Members",
      shortLabel: "Members",
      description: "Authorized member directory and protected application reviews.",
      category: "USER & ACCESS MANAGEMENT",
      iconName: "users",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openMembership
    });
  }

  if (
    has("volunteers.view") ||
    (has("approvals.review") &&
      has("volunteers.applications.review") &&
      has("documents.files.view"))
  ) {
    list.push({
      key: "volunteers",
      title: "Volunteers",
      shortLabel: "Volunteers",
      description: "Approved volunteer directory and independently protected application reviews.",
      category: "USER & ACCESS MANAGEMENT",
      iconName: "users",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openVolunteers
    });
  }

  // ----------------------------------------------------
  // SECTION 3: ORGANIZATION MANAGEMENT
  // ----------------------------------------------------
  if (has("foundation.branches.view")) {
    list.push({
      key: "branches",
      title: "Branches / Locations",
      shortLabel: "Branches",
      description: "Manage foundation physical offices, centers and facilities.",
      category: "ORGANIZATION MANAGEMENT",
      iconName: "building",
      iconBg: "#FEF3C7",
      iconColor: "#D97706",
      onOpen: handlers.openBranches
    });
  }

  if (
    ["foundation.profile.view", "foundation.geography.view", "foundation.departments.view"].some(
      has
    )
  ) {
    list.push({
      key: "foundation",
      title: "Departments / Committees",
      shortLabel: "Structure",
      description: "Official profile, geography, departments and committees.",
      category: "ORGANIZATION MANAGEMENT",
      iconName: "building",
      iconBg: "#EFF6FF",
      iconColor: "#2563EB",
      onOpen: handlers.openFoundation ?? handlers.openBranches
    });
  }

  if (has("cms.content.view")) {
    list.push({
      key: "cmsImpact",
      title: "Our Impact Page",
      shortLabel: "Our Impact",
      description: "Edit and publish the public Our Impact page sections, stats and stories.",
      category: "ORGANIZATION MANAGEMENT",
      iconName: "documents",
      iconBg: "#EFF6FF",
      iconColor: "#2563EB",
      onOpen: handlers.openOurImpactPage ?? handlers.openWebsiteCms
    });

    // NGO Information submenu items (cmsNgo + children)
    const openNgo = handlers.openNgoInfoPage ?? handlers.openWebsiteCms;
    list.push(
      {
        key: "cmsNgo",
        title: "80G Tax Benefit",
        shortLabel: "NGO Info",
        description: "Edit 80G tax benefit and NGO compliance information.",
        category: "ORGANIZATION MANAGEMENT",
        iconName: "documents",
        iconBg: "#EEF2FF",
        iconColor: "#4F46E5",
        onOpen: openNgo
      },
      {
        key: "cmsPan",
        title: "PAN Details",
        shortLabel: "PAN",
        description: "Manage Foundation PAN registration details.",
        category: "ORGANIZATION MANAGEMENT",
        iconName: "documents",
        iconBg: "#EEF2FF",
        iconColor: "#4F46E5",
        onOpen: openNgo
      },
      {
        key: "cmsRegistration",
        title: "Registration Certificates",
        shortLabel: "Certificates",
        description: "Manage official trust and NGO registration certificates.",
        category: "ORGANIZATION MANAGEMENT",
        iconName: "documents",
        iconBg: "#EEF2FF",
        iconColor: "#4F46E5",
        onOpen: openNgo
      },
      {
        key: "cmsAnnual",
        title: "Annual Reports",
        shortLabel: "Annual Reports",
        description: "Manage published annual impact and governance reports.",
        category: "ORGANIZATION MANAGEMENT",
        iconName: "documents",
        iconBg: "#EEF2FF",
        iconColor: "#4F46E5",
        onOpen: openNgo
      },
      {
        key: "cmsFinancial",
        title: "Financial Reports",
        shortLabel: "Financials",
        description: "Manage financial reports and official publications.",
        category: "ORGANIZATION MANAGEMENT",
        iconName: "documents",
        iconBg: "#EEF2FF",
        iconColor: "#4F46E5",
        onOpen: handlers.openFinancialReportsPage ?? handlers.openWebsiteCms
      },
      {
        key: "cmsTransparency",
        title: "Transparency & Compliance",
        shortLabel: "Compliance",
        description: "Manage public transparency and statutory compliance disclosures.",
        category: "ORGANIZATION MANAGEMENT",
        iconName: "documents",
        iconBg: "#EEF2FF",
        iconColor: "#4F46E5",
        onOpen: openNgo
      }
    );
  }

  // ----------------------------------------------------
  // SECTION 4: PROJECT & FIELD OPERATIONS
  // ----------------------------------------------------
  if (has("projects.view")) {
    list.push({
      key: "projects",
      title: "Projects",
      shortLabel: "Projects",
      description: "View and manage current permitted Foundation projects.",
      category: "PROJECT & FIELD OPERATIONS",
      iconName: "building",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openProjects
    });
  }

  if (has("projects.visits.view")) {
    list.push({
      key: "fieldVisits",
      title: "Field Visits",
      shortLabel: "Visits",
      description: "Private permitted visit records, check-in and review.",
      category: "PROJECT & FIELD OPERATIONS",
      iconName: "approvals",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openFieldVisits
    });
  }

  if (has("beneficiaries.view")) {
    list.push({
      key: "beneficiaries",
      title: "Beneficiaries",
      shortLabel: "Beneficiaries",
      description: "Manage private beneficiary profiles in your current Foundation scope.",
      category: "PROJECT & FIELD OPERATIONS",
      iconName: "users",
      iconBg: "#E0F2FE",
      iconColor: "#1E53DC",
      onOpen: handlers.openBeneficiaries
    });
  }

  if (has("projects.tasks.view")) {
    list.push({
      key: "tasks",
      title: "Tasks & Assignments",
      shortLabel: "Tasks",
      description: "Current permitted project tasks and recorded progress.",
      category: "PROJECT & FIELD OPERATIONS",
      iconName: "approvals",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openTasks
    });
  }

  if (has("projects.activities.view")) {
    list.push({
      key: "activities",
      title: "Activities",
      shortLabel: "Activities",
      description: "Current permitted activities, events and recorded progress.",
      category: "PROJECT & FIELD OPERATIONS",
      iconName: "approvals",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openActivities
    });
  }

  if (
    has("projects.operations.view") &&
    ["projects.view", "projects.tasks.view", "projects.activities.view", "projects.visits.view"].some(
      has
    )
  ) {
    list.push({
      key: "operationsSummary",
      title: "My Work Summary",
      shortLabel: "My Work",
      description: "Current owned or assigned operational metrics.",
      category: "PROJECT & FIELD OPERATIONS",
      iconName: "bar-chart",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openOperationsSummary
    });
  }

  // ----------------------------------------------------
  // SECTION 5: DONATIONS & FINANCE
  // ----------------------------------------------------
  if (has("campaigns.view")) {
    list.push({
      key: "campaigns",
      title: "Campaigns",
      shortLabel: "Campaigns",
      description: "Original Foundation campaigns and versioned private drafts.",
      category: "DONATIONS & FINANCE",
      iconName: "building",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openCampaigns
    });
  }
  if (has("campaigns.view") && has("campaigns.manage")) {
    list.push({
      key: "campaignCreate",
      title: "Create Campaign",
      shortLabel: "New Campaign",
      description: "Create and draft new Foundation fundraising campaigns.",
      category: "DONATIONS & FINANCE",
      iconName: "building",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openCampaigns
    });
  }
  if (has("campaigns.review") && has("approvals.review")) {
    list.push({
      key: "campaignReview",
      title: "Campaign Verification",
      shortLabel: "Campaign Review",
      description: "Verify and approve Foundation fundraising campaigns.",
      category: "DONATIONS & FINANCE",
      iconName: "approvals",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openCampaigns
    });
  }

  if (has("finance.reports.view") || has("finance.journals.post")) {
    list.push({
      key: "donations",
      title: "Donations",
      shortLabel: "Donations",
      description: "View donations, donor receipts and payment records.",
      category: "DONATIONS & FINANCE",
      iconName: "coins",
      iconBg: "#DCFCE7",
      iconColor: "#059669",
      onOpen: handlers.openFinance
    });
  }
  if (has("finance.journals.post")) {
    list.push({
      key: "donationCreate",
      title: "Add Donation & Payment Link",
      shortLabel: "Add Donation",
      description: "Record offline donations or generate donor payment links.",
      category: "DONATIONS & FINANCE",
      iconName: "coins",
      iconBg: "#DCFCE7",
      iconColor: "#059669",
      onOpen: handlers.openFinance
    });
  }

  if (has("finance.vouchers.view")) {
    list.push({
      key: "financeVouchers",
      title: "Voucher Drafts",
      shortLabel: "Vouchers",
      description: "Create and prepare operational payment vouchers for review.",
      category: "DONATIONS & FINANCE",
      iconName: "file-text",
      iconBg: "#E0E7FF",
      iconColor: "#4F46E5",
      onOpen: handlers.openVoucherOnly
    });
  }
  if (has("approvals.review") && has("finance.vouchers.view") && has("documents.files.view")) {
    list.push({
      key: "financeReviews",
      title: "Voucher Reviews",
      shortLabel: "Voucher Reviews",
      description: "Audit, verify evidence and approve pending finance vouchers.",
      category: "DONATIONS & FINANCE",
      iconName: "receipt",
      iconBg: "#DBEAFE",
      iconColor: "#2563EB",
      onOpen: handlers.openFinanceReview
    });
  }

  if (has("finance.reports.view")) {
    list.push({
      key: "financeDashboard",
      title: "Finance Dashboard",
      shortLabel: "Finance Home",
      description: "Financial overview, cashflow and summary metrics.",
      category: "DONATIONS & FINANCE",
      iconName: "bar-chart",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openReports
    });
  }

  if (has("finance.accounts.view")) {
    list.push({
      key: "finance",
      title: "Accounts",
      shortLabel: "Accounts",
      description: "Manage general ledger chart of accounts and fiscal year periods.",
      category: "DONATIONS & FINANCE",
      iconName: "coins",
      iconBg: "#DCFCE7",
      iconColor: "#059669",
      onOpen: handlers.openFinance
    });
  }

  if (has("finance.reports.view")) {
    list.push({
      key: "financeReports",
      title: "Ledger",
      shortLabel: "Ledger",
      description: "Generate financial statements, journal audits and trial balances.",
      category: "DONATIONS & FINANCE",
      iconName: "bar-chart",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openReports
    });
  }

  if (has("finance.invoices.view")) {
    list.push({
      key: "financeInvoices",
      title: "Invoices & Receipts",
      shortLabel: "Invoices",
      description: "Issue billing invoices and track customer payment receipts.",
      category: "DONATIONS & FINANCE",
      iconName: "file-text",
      iconBg: "#CFFAFE",
      iconColor: "#0891B2",
      onOpen: handlers.openInvoice
    });
  }

  if (has("finance.invoices.review") && has("approvals.review")) {
    list.push({
      key: "financeInvoiceReviews",
      title: "Invoice Reviews",
      shortLabel: "Invoice Reviews",
      description: "Conduct dual-control review on high-value billing invoices.",
      category: "DONATIONS & FINANCE",
      iconName: "shield",
      iconBg: "#F3E8FF",
      iconColor: "#7C3AED",
      onOpen: handlers.openInvoiceReview
    });
  }

  if (has("finance.claims.view") || has("finance.claims.create") || has("finance.claims.manage")) {
    list.push({
      key: "financeClaims",
      title: "Expense Management",
      shortLabel: "Claims",
      description: "Submit expense claims and manage reimbursement documentation.",
      category: "DONATIONS & FINANCE",
      iconName: "receipt",
      iconBg: "#FEF3C7",
      iconColor: "#D97706",
      onOpen: handlers.openFinanceClaims
    });
  }

  if (["finance.claims.review", "approvals.review", "documents.files.view"].every(has)) {
    list.push({
      key: "financeClaimReviews",
      title: "Claim Reviews",
      shortLabel: "Claim Reviews",
      description: "Inspect submitted reimbursement receipts and authorize payment.",
      category: "DONATIONS & FINANCE",
      iconName: "receipt",
      iconBg: "#EDE9FE",
      iconColor: "#6D28D9",
      onOpen: handlers.openFinanceClaimReviews
    });
  }

  if (has("finance.budgets.view")) {
    list.push({
      key: "financeBudgets",
      title: "Budgets",
      shortLabel: "Budgets",
      description: "Track departmental budget allocations and expenditures.",
      category: "DONATIONS & FINANCE",
      iconName: "wallet",
      iconBg: "#FFE4E6",
      iconColor: "#E11D48",
      onOpen: handlers.openBudget
    });
  }

  if (has("finance.budgets.review") && has("approvals.review")) {
    list.push({
      key: "financeBudgetReviews",
      title: "Budget Reviews",
      shortLabel: "Budget Reviews",
      description: "Conduct fiscal review and approve modified budget allocations.",
      category: "DONATIONS & FINANCE",
      iconName: "sliders",
      iconBg: "#FAE8FF",
      iconColor: "#C026D3",
      onOpen: handlers.openBudgetReview
    });
  }

  if (has("csr.partners.view") || (has("csr.partners.review") && has("approvals.review"))) {
    list.push({
      key: "csr",
      title: "CSR Corporate Partners",
      shortLabel: "CSR",
      description: "Current authorized CSR partner drafts and contacts.",
      category: "DONATIONS & FINANCE",
      iconName: "building",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openCsr
    });
    list.push({
      key: "csrFunds",
      title: "Fund Management",
      shortLabel: "CSR Funds",
      description: "Track CSR grants and corporate fund allocations.",
      category: "DONATIONS & FINANCE",
      iconName: "coins",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openCsr
    });
  }

  if (has("membership.tier.manage")) {
    list.push({
      key: "membership",
      title: "Membership",
      shortLabel: "Membership",
      description: "Manage membership tiers, renewals and member plans.",
      category: "DONATIONS & FINANCE",
      iconName: "users",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openMembership
    });
  }

  if (has("referrals.programmes.view")) {
    list.push({
      key: "referrals",
      title: "Referral Programme",
      shortLabel: "Referrals",
      description: "Manage Foundation referral programmes and tracking.",
      category: "DONATIONS & FINANCE",
      iconName: "coins",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openRewards
    });
  }

  if (has("rewards.catalog.view")) {
    list.push({
      key: "rewards",
      title: "Rewards Store",
      shortLabel: "Rewards",
      description: "Browse current Foundation reward programmes and products.",
      category: "DONATIONS & FINANCE",
      iconName: "coins",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openRewards
    });
  }

  if (has("mis.dashboard.view") || has("mis.reports.view")) {
    list.push({
      key: "mis",
      title: "Reports & MIS",
      shortLabel: "MIS",
      description: "Verified Foundation dashboards, standard and saved reports, private exports.",
      category: "DONATIONS & FINANCE",
      iconName: "bar-chart",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openMis
    });
  }

  // ----------------------------------------------------
  // SECTION 6: HEALTHCARE
  // ----------------------------------------------------
  const healthNetworkAccess = has("health.providers.view");
  const healthReviewerAccess =
    has("approvals.review") && (has("health.providers.verify") || has("health.doctors.verify"));
  const healthPublisherAccess = has("health.centers.publish");

  if (healthNetworkAccess || healthReviewerAccess || healthPublisherAccess) {
    list.push({
      key: "healthNetwork",
      title: healthNetworkAccess
        ? "Healthcare Providers"
        : healthReviewerAccess
          ? "Healthcare Reviews"
          : "Center Content Reviews",
      shortLabel: "Providers",
      description: "Original provider and center drafts, geography, licence evidence, and review.",
      category: "HEALTHCARE",
      iconName: "building",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: healthNetworkAccess
        ? handlers.openHealthProviderManagement
        : healthReviewerAccess
          ? handlers.openHealthReviews
          : handlers.openCenterContentPublisher
    });
  }

  if (has("health.centers.draft.edit")) {
    list.push({
      key: "healthCenter",
      title: "My Healthcare Center",
      shortLabel: "My Center",
      description: "Edit your own assigned center draft and submit a genuine verified licence.",
      category: "HEALTHCARE",
      iconName: "building",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openOwnCenterPortal
    });
  }

  if (has("health.doctors.view")) {
    list.push({
      key: "healthDoctors",
      title: "Doctor Registrations",
      shortLabel: "Doctors",
      description: "Original doctor drafts, private licences and independent verification.",
      category: "HEALTHCARE",
      iconName: "users",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openHealthDoctorManagement
    });
  }

  if (has("diagnostics.catalog.view")) {
    list.push({
      key: "healthDiagnostics",
      title: "Lab Test Master & Pricing",
      shortLabel: "Test Master",
      description: "Manage permitted tests, packages and approved commercial lab prices.",
      category: "HEALTHCARE",
      iconName: "file-text",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openLabTestMaster
    });
  }

  if (has("diagnostics.pricing.view")) {
    list.push({
      key: "healthLabPricing",
      title: "My Lab Pricing",
      shortLabel: "Lab Pricing",
      description: "View or propose commercial pricing at currently assigned laboratories.",
      category: "HEALTHCARE",
      iconName: "receipt",
      iconBg: "#F1F5F9",
      iconColor: "#475569",
      onOpen: handlers.openMyLabPricing
    });
  }

  if (has("lab.orders.view") || has("lab.orders.create")) {
    list.push({
      key: "healthLabOrders",
      title: "Lab Orders & Samples",
      shortLabel: "Lab Orders",
      description: "Assigned clinical laboratory orders, specimens and private report evidence.",
      category: "HEALTHCARE",
      iconName: "file-text",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openLabOrders
    });
  }

  if (has("lab.equipment.view")) {
    list.push({
      key: "healthLabEquipment",
      title: "Lab Equipment & Quality",
      shortLabel: "Lab Equipment",
      description: "Current assigned instruments and verified private maintenance evidence.",
      category: "HEALTHCARE",
      iconName: "file-text",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openLabEquipment
    });
  }

  if (
    has("healthcare.assistance.policies.view") ||
    (has("healthcare.assistance.policies.review") && has("approvals.review"))
  ) {
    list.push({
      key: "healthAssistancePolicies",
      title: "Foundation Contribution Policies",
      shortLabel: "Support Policies",
      description: "Actual approved healthcare assistance rules by center and doctor.",
      category: "HEALTHCARE",
      iconName: "receipt",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openHealthcarePolicies
    });
  }

  if (has("healthcare.assistance.liabilities.view")) {
    list.push({
      key: "healthLiabilities",
      title: "Foundation Healthcare Obligations",
      shortLabel: "Foundation Dues",
      description: "Approved Foundation support for genuinely completed consultations.",
      category: "HEALTHCARE",
      iconName: "receipt",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openFoundationLiabilities
    });
  }

  if (has("healthcare.assistance.settlements.view") && has("health.providers.finance.view")) {
    list.push({
      key: "healthSettlements",
      title: "Healthcare Provider Settlements",
      shortLabel: "Provider Settlements",
      description: "Real CG09 posted monthly Foundation obligations and independent claim review.",
      category: "HEALTHCARE",
      iconName: "receipt",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openMonthlyProviderSettlements
    });
  }

  if (has("health.schedules.view")) {
    list.push({
      key: "healthSchedules",
      title: "Doctor Schedules",
      shortLabel: "Schedules",
      description: "Manage doctor availability, schedules and leave exceptions.",
      category: "HEALTHCARE",
      iconName: "approvals",
      iconBg: "#FFEDD5",
      iconColor: "#C2410C",
      onOpen:
        has("approvals.review") ? handlers.openDoctorLeaveReviews : handlers.openHealthDoctorManagement
    });
  }

  if (has("health.patients.intake")) {
    list.push({
      key: "healthPatientIntake",
      title: "Register Patient",
      shortLabel: "Patient Booking",
      description: "Book an existing center consultation with patient authorization.",
      category: "HEALTHCARE",
      iconName: "user",
      iconBg: "#DCFCE7",
      iconColor: "#15803D",
      onOpen: handlers.openPatientBooking
    });
  }

  if (has("health.visits.manage")) {
    list.push({
      key: "healthVisitQueue",
      title: "Consultation Queue",
      shortLabel: "Consultations",
      description: "Manage authorized visits and check-in for assigned healthcare centers.",
      category: "HEALTHCARE",
      iconName: "receipt",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openPatientQueue
    });
  }

  if (has("health.visits.clinical.manage")) {
    list.push({
      key: "healthClinicianActivity",
      title: "My Consultations",
      shortLabel: "My Visits",
      description: "View only your own verified doctor and center's consultation activity.",
      category: "HEALTHCARE",
      iconName: "receipt",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openClinicianActivity
    });
  }

  if (has("health.patients.admin.view")) {
    list.push({
      key: "healthPatientAdmin",
      title: "Patient & Booking Management",
      shortLabel: "Patients",
      description: "Authorized patient records, consultation filters, original audit and printing.",
      category: "HEALTHCARE",
      iconName: "users",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openPatientAdmin
    });
  }

  // Android-specific healthcare center extras (preserved for native center staff)
  if (
    has("healthcare.assistance.merchant.manage") ||
    has("healthcare.assistance.merchant.verify")
  ) {
    list.push({
      key: "healthCenterMerchant",
      title: "Center Online Payment Setup",
      shortLabel: "Center Payments",
      description: "Verify the assigned healthcare center's own payment account.",
      category: "HEALTHCARE",
      iconName: "receipt",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openCenterMerchant
    });
  }

  if (has("healthcare.assistance.settlements.view") && has("health.centers.draft.edit")) {
    list.push({
      key: "healthcarePartnerSettlements",
      title: "My Center Foundation Settlement",
      shortLabel: "My Settlement",
      description: "My center's real Foundation contribution, verified payouts and outstanding balance.",
      category: "HEALTHCARE",
      iconName: "receipt",
      iconBg: "#E0F2FE",
      iconColor: "#0284C7",
      onOpen: handlers.openPartnerSettlements
    });
  }

  // ----------------------------------------------------
  // SECTION 7: INVENTORY (heading: false)
  // ----------------------------------------------------
  if (has("inventory.catalog.view")) {
    list.push({
      key: "inventory",
      title: "Requests & Inventory",
      shortLabel: "Inventory",
      description: "View permitted inventory catalog and warehouses.",
      category: "INVENTORY",
      iconName: "building",
      iconBg: "#E0F2FE",
      iconColor: "#0369A1",
      onOpen: handlers.openInventory
    });
  }

  // ----------------------------------------------------
  // SECTION 8: HUMAN RESOURCE
  // ----------------------------------------------------
  if (has("hr.employees.view")) {
    list.push({
      key: "hr",
      title: "HR Dashboard",
      shortLabel: "HR",
      description: "Register and review employee drafts in your assigned Foundation branches.",
      category: "HUMAN RESOURCE",
      iconName: "users",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openHr
    });
  }

  list.push({
    key: "hrAttendance",
    title:
      has("hr.attendance.view") ||
      has("hr.attendance.correct") ||
      (has("hr.attendance.review") && has("approvals.review"))
        ? "Attendance Management"
        : "My attendance",
    shortLabel: "Attendance",
    description: "Track daily attendance logs and shift records.",
    category: "HUMAN RESOURCE",
    iconName: "users",
    iconBg: "#DCFCE7",
    iconColor: "#166534",
    onOpen: handlers.openHr
  });

  if (has("hr.leave.view") || has("hr.leave.policies.manage")) {
    list.push({
      key: "hrLeave",
      title: "Leave Management",
      shortLabel: "Leave",
      description: "Manage staff leave balances, requests and policies.",
      category: "HUMAN RESOURCE",
      iconName: "users",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openHr
    });
  }

  list.push({
    key: "hrPerformance",
    title: "Performance",
    shortLabel: "Performance",
    description: "Review appraisals, KPIs and performance records.",
    category: "HUMAN RESOURCE",
    iconName: "bar-chart",
    iconBg: "#DCFCE7",
    iconColor: "#166534",
    onOpen: handlers.openHr
  });

  if (has("hr.applications.view")) {
    list.push({
      key: "hrRegistration",
      title: "Employee Registration",
      shortLabel: "Registration",
      description: "Register new employee onboarding applications.",
      category: "HUMAN RESOURCE",
      iconName: "users",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openHr
    });
  }

  if (has("hr.employees.review") && has("approvals.review")) {
    list.push({
      key: "hrApprovals",
      title: "Pending Approvals",
      shortLabel: "HR Approvals",
      description: "Review pending employee onboarding and HR approvals.",
      category: "HUMAN RESOURCE",
      iconName: "approvals",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openHr
    });
  }

  if (has("hr.applications.view") && has("hr.applications.manage")) {
    list.push({
      key: "hrVerification",
      title: "Employee Verification",
      shortLabel: "Verification",
      description: "Verify employee documents and background records.",
      category: "HUMAN RESOURCE",
      iconName: "shield",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openHr
    });
  }

  if (has("hr.employees.view")) {
    list.push({
      key: "hrDirectory",
      title: "Employee Directory",
      shortLabel: "Directory",
      description: "Browse active Foundation staff directory.",
      category: "HUMAN RESOURCE",
      iconName: "users",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openHr
    });
  }

  if (has("hr.documents.manage") || (has("hr.documents.review") && has("approvals.review"))) {
    list.push({
      key: "hrIdManagement",
      title: "Employee ID Management",
      shortLabel: "ID Mgmt",
      description: "Manage staff employee IDs and official credentials.",
      category: "HUMAN RESOURCE",
      iconName: "file-text",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openHr
    });
  }

  if (has("accounts.view") && has("roles.assign")) {
    list.push({
      key: "hrRoleAssignment",
      title: "Role Assignment",
      shortLabel: "Roles",
      description: "Assign staff roles and access scopes.",
      category: "HUMAN RESOURCE",
      iconName: "shield",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openAccounts
    });
  }

  if (has("hr.documents.manage") || (has("hr.documents.review") && has("approvals.review"))) {
    list.push({
      key: "hrLetters",
      title: "Letter & Memo Management",
      shortLabel: "Letters",
      description: "Manage official HR letters and staff memos.",
      category: "HUMAN RESOURCE",
      iconName: "file-text",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openHr
    });
  }

  if (has("hr.documents.manage")) {
    const letterItems: Array<[string, string]> = [
      ["hrCreateLetter", "Create Letter"],
      ["hrAppointmentLetter", "Appointment Letter"],
      ["hrOfferLetter", "Offer Letter"],
      ["hrJoiningLetter", "Joining Letter"],
      ["hrExperienceLetter", "Experience Letter"],
      ["hrRelievingLetter", "Relieving Letter"]
    ];
    for (const [k, label] of letterItems) {
      list.push({
        key: k,
        title: label,
        shortLabel: label,
        description: `Generate and issue ${label.toLowerCase()}.`,
        category: "HUMAN RESOURCE",
        iconName: "file-text",
        iconBg: "#DCFCE7",
        iconColor: "#166534",
        onOpen: handlers.openHr
      });
    }
  }

  if (
    (has("volunteers.view") && has("volunteers.documents.issue")) ||
    (has("membership.members.view") && has("membership.documents.issue")) ||
    has("hr.documents.manage")
  ) {
    list.push({
      key: "hrIdGenerator",
      title: "ID Card Generator",
      shortLabel: "ID Cards",
      description: "Generate official Foundation ID cards.",
      category: "HUMAN RESOURCE",
      iconName: "file-text",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openHr
    });
  }

  if (has("payroll.compensation.view")) {
    list.push({
      key: "hrPayrollSetup",
      title: "Salary & Payroll Setup",
      shortLabel: "Payroll Setup",
      description: "Configure employee compensation and salary structures.",
      category: "HUMAN RESOURCE",
      iconName: "coins",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openPayroll
    });
  }

  if (has("hr.changes.manage") || (has("hr.changes.review") && has("approvals.review"))) {
    list.push({
      key: "hrTransfer",
      title: "Transfer / Promotion",
      shortLabel: "Transfers",
      description: "Process staff transfers and promotions.",
      category: "HUMAN RESOURCE",
      iconName: "users",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openHr
    });
    list.push({
      key: "hrExit",
      title: "Resignation / Exit",
      shortLabel: "Exits",
      description: "Process staff resignations and exit workflows.",
      category: "HUMAN RESOURCE",
      iconName: "users",
      iconBg: "#DCFCE7",
      iconColor: "#166534",
      onOpen: handlers.openHr
    });
  }

  list.push({
    key: "hrOwnDocuments",
    title: "Employee Documents",
    shortLabel: "My Docs",
    description: "View your issued HR documents and letters.",
    category: "HUMAN RESOURCE",
    iconName: "documents",
    iconBg: "#E0F2FE",
    iconColor: "#0369A1",
    onOpen: handlers.openHr
  });

  list.push({
    key: "hrOwnLeave",
    title: "My Leave",
    shortLabel: "My Leave",
    description: "View and submit your personal leave requests.",
    category: "HUMAN RESOURCE",
    iconName: "user",
    iconBg: "#E0F2FE",
    iconColor: "#0369A1",
    onOpen: handlers.openHr
  });

  if (has("finance.claims.view") && has("finance.claims.create")) {
    list.push({
      key: "hrAllowance",
      title: "Request Allowance",
      shortLabel: "Allowance",
      description: "Submit staff allowance and reimbursement requests.",
      category: "HUMAN RESOURCE",
      iconName: "receipt",
      iconBg: "#FEF3C7",
      iconColor: "#D97706",
      onOpen: handlers.openFinanceClaims
    });
  }

  list.push({
    key: "hrProfile",
    title: "My employment",
    shortLabel: "Employment",
    description: "View my current approved Foundation designation and branch.",
    category: "HUMAN RESOURCE",
    iconName: "user",
    iconBg: "#E0F2FE",
    iconColor: "#0369A1",
    onOpen: handlers.openHr
  });

  // ----------------------------------------------------
  // SECTION 9: PAYROLL & SALARY
  // ----------------------------------------------------
  list.push({
    key: "payroll",
    title: has("payroll.compensation.view") ? "Payroll & Salary" : "My Pay",
    shortLabel: "Pay",
    description: "View your approved salary and permitted payroll reviews.",
    category: "PAYROLL & SALARY",
    iconName: "wallet",
    iconBg: "#E0F2FE",
    iconColor: "#0369A1",
    onOpen: handlers.openPayroll
  });

  // ----------------------------------------------------
  // SECTION 10: COMMUNICATION & CMS
  // ----------------------------------------------------
  if (
    [
      "communications.notifications.view",
      "communications.notices.manage",
      "communications.notices.approve",
      "communications.delivery.view",
      "communications.delivery.process"
    ].some(has)
  ) {
    list.push({
      key: "communications",
      title: "Notices & Notifications",
      shortLabel: "Notices",
      description: "View alerts, foundation announcements and recipient delivery.",
      category: "COMMUNICATION & CMS",
      iconName: "notifications",
      iconBg: "#E0F2FE",
      iconColor: "#2563EB",
      onOpen: handlers.openNotifications
    });
  }

  if (has("cms.content.view")) {
    list.push(
      {
        key: "cms",
        title: "Website CMS",
        shortLabel: "Website",
        description: "Original Foundation CMS drafts, source revisions and publication review.",
        category: "COMMUNICATION & CMS",
        iconName: "documents",
        iconBg: "#E0F2FE",
        iconColor: "#0284C7",
        onOpen: handlers.openWebsiteCms
      },
      {
        key: "cmsHero",
        title: "Hero Banners",
        shortLabel: "Banners",
        description: "Manage home page hero slider banners and typography.",
        category: "COMMUNICATION & CMS",
        iconName: "documents",
        iconBg: "#EFF6FF",
        iconColor: "#2563EB",
        onOpen: handlers.openHeroBannersPage ?? handlers.openWebsiteCms
      },
      {
        key: "cmsTeam",
        title: "Team Members",
        shortLabel: "Team",
        description: "Manage core team, staff members and volunteers shown on /about/team.",
        category: "COMMUNICATION & CMS",
        iconName: "documents",
        iconBg: "#EFF6FF",
        iconColor: "#2563EB",
        onOpen: handlers.openTeamMembersPage ?? handlers.openWebsiteCms
      },
      {
        key: "cmsProjects",
        title: "Upcoming Projects",
        shortLabel: "Projects",
        description: "Manage upcoming projects shown on /upcoming-projects.",
        category: "COMMUNICATION & CMS",
        iconName: "documents",
        iconBg: "#ECFDF5",
        iconColor: "#16A34A",
        onOpen: handlers.openUpcomingProjectsPage ?? handlers.openWebsiteCms
      },
      {
        key: "cmsGallery",
        title: "Website Gallery",
        shortLabel: "Gallery",
        description: "Photos shown in the gallery section of the website.",
        category: "COMMUNICATION & CMS",
        iconName: "documents",
        iconBg: "#EFF6FF",
        iconColor: "#0A2540",
        onOpen: handlers.openWebsiteGalleryPage ?? handlers.openWebsiteCms
      },
      {
        key: "cmsMedia",
        title: "Media Library",
        shortLabel: "Media",
        description: "Manage photo galleries, videos, and institutional publications.",
        category: "COMMUNICATION & CMS",
        iconName: "documents",
        iconBg: "#ECFDF5",
        iconColor: "#16A34A",
        onOpen: handlers.openMediaLibraryPage ?? handlers.openWebsiteCms
      },
      {
        key: "cmsBlog",
        title: "Blog Management",
        shortLabel: "Blogs",
        description: "Write, publish, and manage grassroots impact stories and articles.",
        category: "COMMUNICATION & CMS",
        iconName: "documents",
        iconBg: "#EFF6FF",
        iconColor: "#0F2942",
        onOpen: handlers.openBlogManagementPage ?? handlers.openWebsiteCms
      }
    );
  }

  if (has("support.cases.view") || has("support.faq.manage")) {
    list.push({
      key: "support",
      title: "Contact Messages & Help",
      shortLabel: "Support",
      description: "Review help requests, inquiries and support communications.",
      category: "COMMUNICATION & CMS",
      iconName: "support",
      iconBg: "#CCFBF1",
      iconColor: "#0D9488",
      onOpen: handlers.openSupport
    });
  }

  if (
    has("documents.files.view") &&
    has("documents.files.manage") &&
    (has("approvals.view") || has("approvals.propose"))
  ) {
    list.push({
      key: "documents",
      title: "Private Case Documents",
      shortLabel: "Documents",
      description: "Access and manage case-related documents securely.",
      category: "COMMUNICATION & CMS",
      iconName: "documents",
      iconBg: "#CCFBF1",
      iconColor: "#0D9488",
      onOpen: handlers.openDocuments
    });
  }

  list.push({
    key: "account",
    title: "My account",
    shortLabel: "My account",
    description: "Admin user profile, credentials, security scope and active session.",
    category: "COMMUNICATION & CMS",
    iconName: "user",
    iconBg: "#F1F5F9",
    iconColor: "#475569",
    onOpen: handlers.openAccount
  });

  if (has("identity.security-policy.manage")) {
    list.push({
      key: "policy",
      title: "Security Policy",
      shortLabel: "Security",
      description: "Inspect and update foundation security and session policies.",
      category: "COMMUNICATION & CMS",
      iconName: "lock",
      iconBg: "#FEE2E2",
      iconColor: "#DC2626",
      onOpen: handlers.openPolicy
    });
  }

  if (has("platform.settings.view")) {
    list.push({
      key: "settings",
      title: "General Settings",
      shortLabel: "Settings",
      description: "Manage Foundation platform configuration and general settings.",
      category: "COMMUNICATION & CMS",
      iconName: "sliders",
      iconBg: "#EEF4FF",
      iconColor: "#1E53DC",
      onOpen: handlers.openPlatformConfiguration
    });
  }

  if (has("membership.documents.issue")) {
    list.push({
      key: "documentSettings",
      title: "Document Settings",
      shortLabel: "Doc Settings",
      description: "Configure membership and volunteer document templates.",
      category: "COMMUNICATION & CMS",
      iconName: "sliders",
      iconBg: "#EEF4FF",
      iconColor: "#1E53DC",
      onOpen: handlers.openPlatformConfiguration
    });
  }

  if (has("platform.audit.view")) {
    list.push({
      key: "audit",
      title: "Audit Logs",
      shortLabel: "Audit",
      description: "Inspect Foundation platform audit logs and security events.",
      category: "COMMUNICATION & CMS",
      iconName: "shield",
      iconBg: "#EEF4FF",
      iconColor: "#1E53DC",
      onOpen: handlers.openPlatformConfiguration
    });
  }

  if (has("platform.recovery.view")) {
    list.push({
      key: "recovery",
      title: "Backup & Restore",
      shortLabel: "Recovery",
      description: "Manage protected backup snapshots and recovery operations.",
      category: "COMMUNICATION & CMS",
      iconName: "sliders",
      iconBg: "#EEF4FF",
      iconColor: "#1E53DC",
      onOpen: handlers.openPlatformConfiguration
    });
  }

  return list;
}

/**
 * Priority ordering for primary bottom navigation tabs based on user authorization.
 * Position 1 is always Dashboard.
 * Other tabs prioritize authorized modules without hardcoding role names.
 */
const BOTTOM_NAV_PRIORITY_KEYS = [
  "account",
  "accounts",
  "approvals",
  "healthClinicianActivity",
  "healthcarePartnerSettlements",
  "healthVisitQueue",
  "healthDiagnostics",
  "healthLabTestMaster",
  "healthLabPricing",
  "healthMyLabPricing",
  "healthLabOrders",
  "healthLabEquipment",
  "healthPatientIntake",
  "healthPatientBooking",
  "finance",
  "branches",
  "financeClaims",
  "financeReviews",
  "documents",
  "communications",
  "support",
  "roles",
  "policy"
];

export function getBottomNavTabs(
  authorizedModules: DashboardModuleItem[],
  onOpenDashboard: () => void,
  onOpenMore: () => void
): { tabs: BottomNavTabItem[]; moreModules: DashboardModuleItem[] } {
  // Position 1 is ALWAYS Dashboard
  const tabs: BottomNavTabItem[] = [
    {
      id: "dashboard",
      label: "Dashboard",
      iconName: "home",
      onPress: onOpenDashboard
    }
  ];

  // Modules excluding dashboard for subsequent tabs
  const candidateModules = authorizedModules.filter(m => m.key !== "dashboard");

  // Sort candidate modules according to priority list
  const sortedCandidates = [...candidateModules].sort((a, b) => {
    const idxA = BOTTOM_NAV_PRIORITY_KEYS.indexOf(a.key);
    const idxB = BOTTOM_NAV_PRIORITY_KEYS.indexOf(b.key);
    const posA = idxA === -1 ? 999 : idxA;
    const posB = idxB === -1 ? 999 : idxB;
    return posA - posB;
  });

  function mapIcon(iconName: DashboardModuleItem["iconName"]): BottomNavTabItem["iconName"] {
    switch (iconName) {
      case "user":
        return "user";
      case "users":
        return "users";
      case "approvals":
        return "approvals";
      case "coins":
      case "file-text":
      case "wallet":
        return "coins";
      case "building":
        return "building";
      case "receipt":
        return "receipt";
      case "notifications":
      case "mail":
      case "send":
        return "notifications";
      case "support":
        return "support";
      case "shield":
      case "lock":
        return "shield";
      default:
        return "more";
    }
  }

  // If 4 or fewer candidate modules exist, show all of them (up to 5 tabs total) without "More"
  if (sortedCandidates.length <= 4) {
    for (const mod of sortedCandidates) {
      tabs.push({
        id: mod.key,
        label: mod.shortLabel,
        iconName: mapIcon(mod.iconName),
        onPress: mod.onOpen
      });
    }
    return { tabs, moreModules: [] };
  }

  // Otherwise, take the top 3 modules, and 5th position is "More"
  const topThree = sortedCandidates.slice(0, 3);
  const remaining = sortedCandidates.slice(3);

  for (const mod of topThree) {
    tabs.push({
      id: mod.key,
      label: mod.shortLabel,
      iconName: mapIcon(mod.iconName),
      onPress: mod.onOpen
    });
  }

  // 5th position: "More"
  tabs.push({
    id: "more",
    label: "More",
    iconName: "more",
    onPress: onOpenMore
  });

  return { tabs, moreModules: remaining };
}

/**
 * Organizes authorized modules into the exact 10 Web sections for the Navigation Drawer.
 * Exact match with Web FoundationAdminMenuGroups grouping and hierarchy.
 */
export function groupModulesByCategory(
  authorizedModules: DashboardModuleItem[]
): { category: ModuleCategory; heading: boolean; modules: DashboardModuleItem[] }[] {
  const categories: Array<{ category: ModuleCategory; heading: boolean }> = [
    { category: "DASHBOARD", heading: false },
    { category: "USER & ACCESS MANAGEMENT", heading: true },
    { category: "ORGANIZATION MANAGEMENT", heading: true },
    { category: "PROJECT & FIELD OPERATIONS", heading: true },
    { category: "DONATIONS & FINANCE", heading: true },
    { category: "HEALTHCARE", heading: true },
    { category: "INVENTORY", heading: false },
    { category: "HUMAN RESOURCE", heading: true },
    { category: "PAYROLL & SALARY", heading: true },
    { category: "COMMUNICATION & CMS", heading: true }
  ];

  const result: { category: ModuleCategory; heading: boolean; modules: DashboardModuleItem[] }[] = [];

  for (const { category, heading } of categories) {
    const mods = authorizedModules.filter(m => m.category === category);
    if (mods.length > 0) {
      result.push({ category, heading, modules: mods });
    }
  }

  return result;
}

/**
 * Resolves the primary featured dashboard cards aligned directly with the Web Foundation Dashboard.
 * Displays only the relevant 4-6 primary operational modules based on effective permissions and scope.
 */
export function getDashboardFeaturedModules(
  roleActions: string[],
  actor: CG01SessionView | null,
  handlers: ModuleActionHandlers
): DashboardModuleItem[] {
  if (!actor) return [];

  const allAuthorized = getAuthorizedModules(roleActions, actor, handlers);
  const isFoundationScope = actor.scope === "Foundation";

  // Priority set of primary modules featured on the Web Foundation Dashboard:
  // 1. My account (account)
  // 2. Users Management (accounts)
  // 3. Roles & permissions (roles)
  // 4. Registration & Approval (approvals)
  // 5. Accounts (finance) or Voucher Reviews
  // 6. Security Policy (policy)
  const foundationFeaturedKeys = [
    "account",
    "accounts",
    "roles",
    "approvals",
    "finance",
    "policy"
  ];

  // Priority set for Trust or local organization scopes:
  // 1. My account (account)
  // 2. Branches & registration (branches)
  // 3. Registration & Approval (approvals)
  // 4. Expense Claims (financeClaims)
  // 5. Notices & Notifications (communications)
  // 6. Contact Messages & Help (support)
  const trustFeaturedKeys = [
    "account",
    "branches",
    "approvals",
    "financeClaims",
    "communications",
    "support"
  ];

  const targetKeys = isFoundationScope ? foundationFeaturedKeys : trustFeaturedKeys;

  // Select authorized modules matching the role's featured keys
  const featured = allAuthorized.filter(m => targetKeys.includes(m.key));

  // If fewer than 3 modules matched the target keys, fallback to top authorized modules up to 5
  if (featured.length < 3) {
    return allAuthorized.slice(0, 5);
  }

  return featured;
}
