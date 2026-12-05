import type {
  CG05Option,
  CG05Project,
  CG05ProjectDraft as BaseDraft,
} from "@careganga/api-contracts";

export type ProjectStatus =
  | "DRAFT"
  | "PLANNED"
  | "ACTIVE"
  | "ON_HOLD"
  | "COMPLETED"
  | "CANCELLED";

export type ProjectPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export type ProjectFormMode = "create" | "edit" | "status" | "move";

export type ProjectCommand = {
  path: string;
  method: "POST" | "PATCH";
  body: Record<string, unknown>;
};

export type ProjectFilterState = {
  q: string;
  category: string;
  status: string;
  priority: string;
  fundingSource: string;
  stateRef: string;
  districtRef: string;
  ownerRef: string;
  from: string;
  to: string;
};

export type ProjectDraft = BaseDraft & {
  departmentRef: string;
  blockRef: string;
  objectives: string;
  expectedOutcomes: string;
  latitude: string;
  longitude: string;
};

export type ProjectToastType = "SUCCESS" | "ERROR" | "INFO";

export type ProjectToastItem = {
  id: string;
  type: ProjectToastType;
  title: string;
  message: string;
  durationMs?: number;
};

export type StatusTransitionTarget = {
  project: CG05Project;
  targetStatus: "ACTIVE" | "ON_HOLD" | "COMPLETED" | "CANCELLED";
  title: string;
  description: string;
  confirmLabel: string;
  tone: "primary" | "warning" | "success" | "danger";
};

export const PROJECT_STATUSES: readonly ProjectStatus[] = [
  "DRAFT",
  "PLANNED",
  "ACTIVE",
  "ON_HOLD",
  "COMPLETED",
  "CANCELLED",
];

export const PROJECT_PRIORITIES: readonly ProjectPriority[] = [
  "LOW",
  "NORMAL",
  "HIGH",
  "URGENT",
];

export const STATUS_TRANSITIONS: Record<string, readonly string[]> = {
  DRAFT: ["PLANNED", "ACTIVE", "CANCELLED"],
  PLANNED: ["DRAFT", "ACTIVE", "CANCELLED"],
  ACTIVE: ["ON_HOLD", "COMPLETED", "CANCELLED"],
  ON_HOLD: ["ACTIVE", "COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export const STATUS_TABS: readonly { value: string; label: string }[] = [
  { value: "ALL", label: "All Projects" },
  { value: "DRAFT", label: "Draft" },
  { value: "PLANNED", label: "Upcoming" },
  { value: "ACTIVE", label: "Active" },
  { value: "ON_HOLD", label: "On Hold" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export const STATUS_META: Record<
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
    label: "Upcoming",
    color: "#1D4ED8",
    bg: "#EFF6FF",
    border: "#BFDBFE",
    dot: "#2563EB",
  },
  ACTIVE: {
    label: "Active",
    color: "#047857",
    bg: "#ECFDF5",
    border: "#A7F3D0",
    dot: "#16A34A",
  },
  ON_HOLD: {
    label: "On Hold",
    color: "#B45309",
    bg: "#FFFBEB",
    border: "#FDE68A",
    dot: "#D97706",
  },
  COMPLETED: {
    label: "Completed",
    color: "#4338CA",
    bg: "#EEF2FF",
    border: "#C7D2FE",
    dot: "#4F46E5",
  },
  CANCELLED: {
    label: "Cancelled",
    color: "#B91C1C",
    bg: "#FEF2F2",
    border: "#FECACA",
    dot: "#DC2626",
  },
};

export const PRIORITY_META: Record<
  string,
  { label: string; color: string; bg: string }
> = {
  LOW: { label: "Low", color: "#475569", bg: "#F1F5F9" },
  NORMAL: { label: "Medium", color: "#1D4ED8", bg: "#EFF6FF" },
  HIGH: { label: "High", color: "#B45309", bg: "#FFFBEB" },
  URGENT: { label: "Urgent", color: "#B91C1C", bg: "#FEF2F2" },
};

export const emptyFilters = (): ProjectFilterState => ({
  q: "",
  category: "",
  status: "ALL",
  priority: "ALL",
  fundingSource: "",
  stateRef: "",
  districtRef: "",
  ownerRef: "",
  from: "",
  to: "",
});

export const emptyDraft = (): ProjectDraft => ({
  departmentRef: "",
  blockRef: "",
  objectives: "",
  expectedOutcomes: "",
  latitude: "",
  longitude: "",
  code: "",
  title: "",
  category: "",
  summary: "",
  description: "",
  priority: "NORMAL",
  ownerRef: "",
  branchRef: "",
  stateRef: "",
  districtRef: "",
  location: "",
  fundingSource: "",
  plannedStart: "",
  plannedEnd: "",
  plannedBudget: "",
  status: "DRAFT",
});

export const fromProject = (p: CG05Project): ProjectDraft => ({
  ...emptyDraft(),
  code: p.code,
  title: p.title,
  category: p.category,
  summary: p.summary,
  description: p.description,
  priority: p.priority,
  ownerRef: p.ownerRef,
  branchRef: p.branchRef ?? "",
  stateRef: p.stateRef ?? "",
  districtRef: p.districtRef ?? "",
  departmentRef: p.departmentRef ?? "",
  blockRef: p.blockRef ?? "",
  objectives: p.objectives ?? "",
  expectedOutcomes: p.expectedOutcomes ?? "",
  latitude: p.latitude == null ? "" : String(p.latitude),
  longitude: p.longitude == null ? "" : String(p.longitude),
  location: p.location,
  fundingSource: p.fundingSource,
  plannedStart: p.plannedStart ?? "",
  plannedEnd: p.plannedEnd ?? "",
  plannedBudget:
    p.plannedBudgetMinor === null
      ? ""
      : (Number(p.plannedBudgetMinor) / 100).toFixed(2),
  status: p.status,
});

export function niceLabel(value: string): string {
  if (value === "NORMAL") return "Medium";
  if (value === "PLANNED") return "Upcoming";
  return value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (x) => x.toUpperCase());
}

export function formatMoney(minor: string | null | undefined): string {
  if (minor === null || minor === undefined) return "Not set";
  const num = Number(minor);
  if (!Number.isFinite(num)) return "Not set";
  return "₹" + (num / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function formatMoneyCompact(minor: string | null | undefined): string {
  if (minor === null || minor === undefined) return "₹0";
  const num = Number(minor);
  if (!Number.isFinite(num)) return "₹0";
  return "₹" + (num / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function formatProjectDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  return isoDate;
}

export function formatRelativeTime(isoTimestamp: string): string {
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
  });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function toOptions(values: readonly string[]): CG05Option[] {
  return values.map((value) => ({ value, label: niceLabel(value) }));
}

export type DraftValidationErrors = Partial<
  Record<
    | "title"
    | "code"
    | "category"
    | "plannedBudget"
    | "plannedStart"
    | "plannedEnd"
    | "latitude"
    | "longitude"
    | "ownerRef"
    | "branchRef"
    | "reason"
    | "nextStatus",
    string
  >
>;

export function validateProjectDraft(
  mode: ProjectFormMode,
  draft: ProjectDraft,
  opts: {
    canManageFoundation?: boolean;
    reason?: string;
    nextStatus?: string;
    detailBranchRef?: string | null;
  }
): DraftValidationErrors {
  const errors: DraftValidationErrors = {};

  if (mode === "status") {
    if (!opts.nextStatus) {
      errors.nextStatus = "Select a target status.";
    }
    if (!opts.reason || opts.reason.trim().length < 3) {
      errors.reason = "Please provide a reason (at least 3 characters).";
    }
    return errors;
  }

  if (mode === "move") {
    if (!draft.ownerRef) {
      errors.ownerRef = "Select an eligible project director.";
    }
    if (draft.branchRef === (opts.detailBranchRef ?? "")) {
      errors.branchRef = "Choose a different branch from the current one.";
    }
    if (!opts.reason || opts.reason.trim().length < 3) {
      errors.reason = "Please provide a reason (at least 3 characters).";
    }
    return errors;
  }

  const trimmedTitle = draft.title.trim();
  if (!trimmedTitle) {
    errors.title = "Project name is required.";
  } else if (trimmedTitle.length < 2) {
    errors.title = "Project name must be at least 2 characters.";
  }

  if (mode === "edit" && !draft.code.trim()) {
    errors.code = "Project code is required.";
  } else if (
    draft.code.trim() &&
    !/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(draft.code.trim())
  ) {
    errors.code =
      "Use up to 40 letters, numbers, dots, underscores, or hyphens.";
  }

  if (!draft.category.trim()) {
    errors.category = "Select or add a project category.";
  }

  if (
    draft.plannedBudget.trim() &&
    !/^\d{1,13}(?:\.\d{1,2})?$/.test(draft.plannedBudget.trim())
  ) {
    errors.plannedBudget =
      "Enter a valid non-negative amount (up to 2 decimal places).";
  }

  if (
    draft.plannedStart &&
    draft.plannedEnd &&
    draft.plannedStart > draft.plannedEnd
  ) {
    errors.plannedEnd = "End date must be on or after the planned start date.";
  }

  const hasLat = draft.latitude.trim() !== "";
  const hasLng = draft.longitude.trim() !== "";
  if (hasLat !== hasLng) {
    if (!hasLat) errors.latitude = "Enter both latitude and longitude together.";
    if (!hasLng) errors.longitude = "Enter both latitude and longitude together.";
  } else if (hasLat && hasLng) {
    const latOk =
      /^[-+]?\d{1,3}(?:\.\d{1,7})?$/.test(draft.latitude.trim()) &&
      Math.abs(Number(draft.latitude.trim())) <= 90;
    const lngOk =
      /^[-+]?\d{1,3}(?:\.\d{1,7})?$/.test(draft.longitude.trim()) &&
      Math.abs(Number(draft.longitude.trim())) <= 180;
    if (!latOk) {
      errors.latitude = "Latitude must be between -90 and 90.";
    }
    if (!lngOk) {
      errors.longitude = "Longitude must be between -180 and 180.";
    }
  }

  if (mode === "create" && !draft.branchRef && !opts.canManageFoundation) {
    errors.branchRef = "Select an operating branch.";
  }

  if (!draft.ownerRef) {
    errors.ownerRef = "Select a project manager or director.";
  }

  return errors;
}

const BODY_LOCK_ATTR = "data-cg-proj-scroll-locks";

export function acquireBodyScrollLock(): () => void {
  if (typeof document === "undefined") return () => {};
  const body = document.body;
  const currentCount = Number(body.getAttribute(BODY_LOCK_ATTR) ?? "0");
  if (currentCount === 0) {
    body.setAttribute(
      "data-cg-proj-prev-overflow",
      body.style.overflow || ""
    );
    body.style.overflow = "hidden";
  }
  body.setAttribute(BODY_LOCK_ATTR, String(currentCount + 1));

  let released = false;
  return () => {
    if (released || typeof document === "undefined") return;
    released = true;
    const activeCount = Number(body.getAttribute(BODY_LOCK_ATTR) ?? "0");
    const nextCount = Math.max(0, activeCount - 1);
    if (nextCount === 0) {
      const prev = body.getAttribute("data-cg-proj-prev-overflow") ?? "";
      body.style.overflow = prev;
      body.removeAttribute("data-cg-proj-prev-overflow");
      body.removeAttribute(BODY_LOCK_ATTR);
    } else {
      body.setAttribute(BODY_LOCK_ATTR, String(nextCount));
    }
  };
}
