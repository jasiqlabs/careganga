import type {
  CG05Visit,
  CG05VisitDetail,
  CG05VisitStatus,
} from "@careganga/api-contracts";

export const VISIT_STATUSES: readonly CG05VisitStatus[] = [
  "DRAFT",
  "PLANNED",
  "IN_PROGRESS",
  "PENDING_PROOF",
  "PENDING_APPROVAL",
  "RETURNED",
  "REJECTED",
  "COMPLETED",
  "CANCELLED",
];

export const VISIT_CREATE_STATUSES: readonly ("DRAFT" | "PLANNED")[] = [
  "DRAFT",
  "PLANNED",
];

export const VISIT_DASHBOARD_TABS: readonly {
  value: "ALL" | "PENDING_APPROVAL" | "COMPLETED" | "REJECTED" | "IN_PROGRESS" | "MY";
  label: string;
}[] = [
  { value: "ALL", label: "All Visits" },
  { value: "PENDING_APPROVAL", label: "Pending Approval" },
  { value: "COMPLETED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "MY", label: "My Visits" },
];

export const VISIT_DETAIL_TABS = [
  "Overview",
  "Route/Map",
  "Report",
  "Photos & Videos",
  "Documents",
  "Team & Roles",
  "Beneficiaries",
  "Approval Docs",
  "Comments & Log",
  "Notifications",
] as const;

export type VisitDetailTab = (typeof VISIT_DETAIL_TABS)[number];

export type VisitFilterState = {
  q: string;
  projectRef: string;
  visitType: string;
  status: string;
  stateRef: string;
  districtRef: string;
  branchRef: string;
  actorRef: string;
  tab: "ALL" | "MY";
  from: string;
  to: string;
};

export type VisitDraft = {
  projectRef: string;
  taskRef: string;
  actorRef: string;
  volunteerRef: string;
  stateRef: string;
  districtRef: string;
  visitType: string;
  location: string;
  plannedAt: string;
  purpose: string;
  report: string;
  status: string;
};

export type VisitCommand = {
  path: string;
  method: "POST" | "PATCH";
  body: Record<string, unknown>;
  target?: string;
  lookup?: boolean;
  password?: boolean;
};

export type VisitResult = {
  ref?: string;
  confirmed?: boolean;
  version?: number;
  status?: string;
  saved?: boolean;
  caseNumber?: string;
  replayed?: boolean;
};

export type VisitToastType = "SUCCESS" | "ERROR" | "INFO";

export type VisitToastItem = {
  id: string;
  type: VisitToastType;
  title: string;
  message: string;
  durationMs?: number;
};

export type VisitValidationErrors = Partial<
  Record<
    | "projectRef"
    | "actorRef"
    | "stateRef"
    | "districtRef"
    | "visitType"
    | "location"
    | "plannedAt"
    | "purpose"
    | "report"
    | "status",
    string
  >
>;

export const VISIT_STATUS_META: Record<
  string,
  { label: string; color: string; bg: string; border: string; dot: string }
> = {
  DRAFT: {
    label: "Draft",
    color: "#475569",
    bg: "#F1F5F9",
    border: "#CBD5E1",
    dot: "#64748B",
  },
  PLANNED: {
    label: "Planned",
    color: "#1D4ED8",
    bg: "#EFF6FF",
    border: "#BFDBFE",
    dot: "#2563EB",
  },
  IN_PROGRESS: {
    label: "In Progress",
    color: "#1D4ED8",
    bg: "#DBEAFE",
    border: "#93C5FD",
    dot: "#2563EB",
  },
  PENDING_PROOF: {
    label: "Pending Proof",
    color: "#92400E",
    bg: "#FEF3C7",
    border: "#FDE68A",
    dot: "#D97706",
  },
  PENDING_APPROVAL: {
    label: "Pending Approval",
    color: "#B45309",
    bg: "#FFFBEB",
    border: "#FDE68A",
    dot: "#F59E0B",
  },
  RETURNED: {
    label: "Sent Back",
    color: "#9A3412",
    bg: "#FFEDD5",
    border: "#FED7AA",
    dot: "#EA580C",
  },
  REJECTED: {
    label: "Rejected",
    color: "#B91C1C",
    bg: "#FEF2F2",
    border: "#FECACA",
    dot: "#DC2626",
  },
  COMPLETED: {
    label: "Completed",
    color: "#15803D",
    bg: "#ECFDF5",
    border: "#A7F3D0",
    dot: "#16A34A",
  },
  CANCELLED: {
    label: "Cancelled",
    color: "#64748B",
    bg: "#F1F5F9",
    border: "#E2E8F0",
    dot: "#94A3B8",
  },
};

export const emptyVisitFilters = (canManage: boolean): VisitFilterState => ({
  q: "",
  projectRef: "",
  visitType: "",
  status: "ALL",
  stateRef: "",
  districtRef: "",
  branchRef: "",
  actorRef: "",
  tab: canManage ? "ALL" : "MY",
  from: "",
  to: "",
});

export function toIstWallTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms + 19800000).toISOString().slice(0, 16);
}

export const emptyVisitDraft = (): VisitDraft => ({
  projectRef: "",
  taskRef: "",
  actorRef: "",
  volunteerRef: "",
  stateRef: "",
  districtRef: "",
  visitType: "",
  location: "",
  plannedAt: toIstWallTime(new Date().toISOString()),
  purpose: "",
  report: "",
  status: "DRAFT",
});

export function fromVisitDetail(v: CG05VisitDetail): VisitDraft {
  return {
    projectRef: v.projectRef,
    taskRef: v.taskRef ?? "",
    actorRef: v.actorRef,
    volunteerRef: v.volunteerRef ?? "",
    stateRef: v.stateRef ?? "",
    districtRef: v.districtRef ?? "",
    visitType: v.visitType,
    location: v.location,
    plannedAt: toIstWallTime(v.plannedAt),
    purpose: v.purpose,
    report: v.report,
    status: v.status,
  };
}

export function niceLabel(value: string): string {
  if (!value) return "";
  return value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (x) => x.toUpperCase());
}

export function formatVisitStamp(value: string | null | undefined): string {
  if (!value) return "Not recorded";
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return value;
  return new Date(ms).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
}

export function formatRelativeVisitTime(isoTimestamp: string): string {
  const ts = Date.parse(isoTimestamp);
  if (!Number.isFinite(ts)) return isoTimestamp;
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60 && diffSec >= 0) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60 && diffMin > 0) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24 && diffHr > 0) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7 && diffDay > 0) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function reviewStatusLabel(value: string): string {
  return (
    (
      {
        OWNER_COMPLETED: "Approved",
        FINAL_APPROVED: "Approved",
        SUBMITTED: "Awaiting review",
        IN_REVIEW: "Awaiting final approval",
        PENDING_OWNER: "Finalizing approval",
        RETURNED: "Sent back",
        REJECTED: "Rejected",
        CANCELLED: "Cancelled",
      } as Record<string, string>
    )[value] ?? "Review pending"
  );
}

export function decisionActionLabel(
  action: string,
  step?: number,
  totalSteps?: number
): string {
  if (action === "RETURN") return "Sent back";
  if (action === "REJECT") return "Rejected";
  if (action === "FORWARD") return "Forwarded";
  if (action === "APPROVE" && step === 1 && totalSteps === 2) {
    return "Coordinator approved";
  }
  return "Approved";
}

export function approvalColumnMeta(status: CG05Visit["status"]): {
  label: string;
  tone: "approved" | "pending" | "rejected" | "returned" | "none";
} {
  if (status === "COMPLETED") return { label: "Approved", tone: "approved" };
  if (status === "PENDING_APPROVAL")
    return { label: "Pending", tone: "pending" };
  if (status === "REJECTED") return { label: "Rejected", tone: "rejected" };
  if (status === "RETURNED") return { label: "Sent back", tone: "returned" };
  return { label: "—", tone: "none" };
}

const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export function validateVisitDraft(
  mode: "create" | "edit",
  draft: VisitDraft,
  formManage: boolean
): VisitValidationErrors {
  const errors: VisitValidationErrors = {};

  if (formManage) {
    if (!draft.projectRef) {
      errors.projectRef = "Select a project for this field visit.";
    }
    if (!draft.actorRef) {
      errors.actorRef =
        "Select an assigned staff member or approved volunteer.";
    }
    if (draft.districtRef && !draft.stateRef) {
      errors.stateRef = "Choose a state before choosing its district.";
    }

    const vt = draft.visitType.trim();
    if (!vt) {
      errors.visitType = "Select or add a visit type.";
    } else if (vt.length > 80 || CONTROL_CHAR_REGEX.test(draft.visitType)) {
      errors.visitType = "Visit type must be between 1 and 80 characters.";
    }

    const loc = draft.location.trim();
    if (!loc) {
      errors.location = "Site / Village is required.";
    } else if (
      loc.length < 2 ||
      loc.length > 250 ||
      CONTROL_CHAR_REGEX.test(draft.location)
    ) {
      errors.location = "Site / Village must be between 2 and 250 characters.";
    }

    if (!draft.plannedAt) {
      errors.plannedAt = "Visit date and time is required.";
    } else if (!/^20\d\d-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/.test(draft.plannedAt)) {
      errors.plannedAt = "Enter a valid date and time.";
    }

    const purp = draft.purpose.trim();
    if (!purp) {
      errors.purpose = "Purpose is required.";
    } else if (
      purp.length < 2 ||
      purp.length > 500 ||
      CONTROL_CHAR_REGEX.test(draft.purpose)
    ) {
      errors.purpose = "Purpose must be between 2 and 500 characters.";
    }
  }

  if (
    draft.report.trim().length > 4000 ||
    CONTROL_CHAR_REGEX.test(draft.report)
  ) {
    errors.report = "Visit report / notes must be at most 4000 characters.";
  }

  if (mode === "create" && !["DRAFT", "PLANNED"].includes(draft.status)) {
    errors.status = "Select Draft or Planned as initial status.";
  }

  return errors;
}

const VISIT_BODY_LOCK_ATTR = "data-cg-fv-scroll-locks";

export function acquireVisitBodyScrollLock(): () => void {
  if (typeof document === "undefined") return () => {};
  const body = document.body;
  const current = Number(body.getAttribute(VISIT_BODY_LOCK_ATTR) ?? "0");
  if (current === 0) {
    body.setAttribute(
      "data-cg-fv-prev-overflow",
      body.style.overflow || ""
    );
    body.style.overflow = "hidden";
  }
  body.setAttribute(VISIT_BODY_LOCK_ATTR, String(current + 1));

  let released = false;
  return () => {
    if (released || typeof document === "undefined") return;
    released = true;
    const active = Number(body.getAttribute(VISIT_BODY_LOCK_ATTR) ?? "0");
    const next = Math.max(0, active - 1);
    if (next === 0) {
      body.style.overflow =
        body.getAttribute("data-cg-fv-prev-overflow") ?? "";
      body.removeAttribute("data-cg-fv-prev-overflow");
      body.removeAttribute(VISIT_BODY_LOCK_ATTR);
    } else {
      body.setAttribute(VISIT_BODY_LOCK_ATTR, String(next));
    }
  };
}
