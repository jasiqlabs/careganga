import type {
  CG05ActivityDetail,
  CG05ActivityOptions,
  CG05ActivityStatus,
  CG05Option,
} from "@careganga/api-contracts";
export { acquireBodyScrollLock } from "./projects-types";

export type ActivityFormMode = "create" | "edit" | "status";

export type ActivityCommand = {
  path: string;
  method: "POST" | "PATCH";
  body: Record<string, unknown>;
};

export type ActivityFilterState = {
  q: string;
  projectRef: string;
  kind: string;
  activityType: string;
  category: string;
  status: string;
  stateRef: string;
  districtRef: string;
  branchRef: string;
  owner: string;
  location: string;
  from: string;
  to: string;
};

export type ActivityDraft = {
  projectRef: string;
  kind: "ACTIVITY" | "EVENT";
  title: string;
  category: string;
  activityType: string;
  description: string;
  program: string;
  branchRef: string;
  stateRef: string;
  districtRef: string;
  blockRef: string;
  beneficiaryTarget: string;
  venue: string;
  ownerKind: "STAFF" | "VOLUNTEER" | "UNASSIGNED";
  ownerRef: string;
  volunteerRef: string;
  scheduledStart: string;
  scheduledEnd: string;
  status: CG05ActivityStatus;
};

export type ActivityToastType = "SUCCESS" | "ERROR" | "INFO";

export type ActivityToastItem = {
  id: string;
  type: ActivityToastType;
  title: string;
  message: string;
  durationMs?: number;
};

export const ACTIVITY_PAGE_SIZE = 25;

export const ACTIVITY_TABS = [
  { id: "ALL", label: "All Activities" },
  { id: "COMPLETED", label: "Completed" },
  { id: "ONGOING", label: "Ongoing" },
  { id: "UPCOMING", label: "Upcoming" },
  { id: "CANCELLED", label: "Cancelled" },
  { id: "MY", label: "My Activities" },
] as const;

export const ACTIVITY_STATUSES: readonly CG05ActivityStatus[] = [
  "DRAFT",
  "SCHEDULED",
  "ONGOING",
  "COMPLETED",
  "CANCELLED",
];

export const ACTIVITY_KINDS: readonly ("ACTIVITY" | "EVENT")[] = [
  "ACTIVITY",
  "EVENT",
];

export const ACTIVITY_CREATE_STATUSES: readonly {
  value: "DRAFT" | "SCHEDULED";
  label: string;
}[] = [
  { value: "DRAFT", label: "Draft" },
  { value: "SCHEDULED", label: "Upcoming" },
];

export const ACTIVITY_ASSIGNMENT_TYPES: readonly {
  value: "STAFF" | "VOLUNTEER" | "UNASSIGNED";
  label: string;
}[] = [
  { value: "STAFF", label: "Staff" },
  { value: "VOLUNTEER", label: "Volunteer" },
  { value: "UNASSIGNED", label: "Unassigned (Open Roster)" },
];

export const ACTIVITY_STATUS_META: Record<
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
  SCHEDULED: {
    label: "Scheduled",
    color: "#1D4ED8",
    bg: "#EFF6FF",
    border: "#BFDBFE",
    dot: "#2563EB",
  },
  ONGOING: {
    label: "Ongoing",
    color: "#C2410C",
    bg: "#FFF7ED",
    border: "#FED7AA",
    dot: "#EA580C",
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
    color: "#B91C1C",
    bg: "#FEF2F2",
    border: "#FECACA",
    dot: "#DC2626",
  },
};

export const ACTIVITY_KIND_META: Record<
  string,
  { label: string; color: string; bg: string; border: string }
> = {
  ACTIVITY: {
    label: "Activity",
    color: "#4338CA",
    bg: "#EEF2FF",
    border: "#C7D2FE",
  },
  EVENT: {
    label: "Event",
    color: "#0369A1",
    bg: "#F0F9FF",
    border: "#BAE6FD",
  },
};

export const emptyActivityFilters = (): ActivityFilterState => ({
  q: "",
  projectRef: "",
  kind: "ALL",
  activityType: "",
  category: "",
  status: "ALL",
  stateRef: "",
  districtRef: "",
  branchRef: "",
  owner: "",
  location: "",
  from: "",
  to: "",
});

export const emptyActivityDraft = (): ActivityDraft => ({
  projectRef: "",
  kind: "ACTIVITY",
  title: "",
  category: "",
  activityType: "",
  description: "",
  program: "",
  branchRef: "",
  stateRef: "",
  districtRef: "",
  blockRef: "",
  beneficiaryTarget: "",
  venue: "",
  ownerKind: "STAFF",
  ownerRef: "",
  volunteerRef: "",
  scheduledStart: "",
  scheduledEnd: "",
  status: "DRAFT",
});

export function toIstWallTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms + 19800000).toISOString().slice(0, 16);
}

export function fromActivityDetail(detail: CG05ActivityDetail): ActivityDraft {
  return {
    projectRef: detail.projectRef ?? "",
    kind: detail.kind,
    title: detail.title,
    category: detail.category,
    activityType: detail.activityType,
    description: detail.description,
    program: detail.program,
    branchRef: detail.branchRef ?? "",
    stateRef: detail.stateRef ?? "",
    districtRef: detail.districtRef ?? "",
    blockRef: detail.blockRef ?? "",
    beneficiaryTarget:
      detail.beneficiaryTarget == null ? "" : String(detail.beneficiaryTarget),
    venue: detail.venue,
    ownerKind: detail.ownerKind ?? "STAFF",
    ownerRef: detail.ownerKind === "VOLUNTEER" ? "" : detail.ownerRef,
    volunteerRef: detail.volunteerRef ?? "",
    scheduledStart: toIstWallTime(detail.scheduledStart),
    scheduledEnd: toIstWallTime(detail.scheduledEnd),
    status: detail.status,
  };
}

export function niceActivityLabel(value: string): string {
  return value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (s) => s.toUpperCase());
}

export function formatActivityStamp(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatRelativeActivityTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 60 && diffSec >= 0) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60 && diffMin > 0) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24 && diffHr > 0) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7 && diffDay > 0) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function getActivityInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function toNamedOptions(values: readonly string[] | undefined): CG05Option[] {
  return (values ?? []).map((value) => ({ label: value, value }));
}

export function validActivityCount(v: string): boolean {
  return v === "" || (/^\d{1,10}$/.test(v) && Number(v) <= 2147483647);
}

export function isActivityAssignmentValid(
  d: Pick<ActivityDraft, "ownerKind" | "ownerRef" | "volunteerRef">,
  options: CG05ActivityOptions | null
): boolean {
  if (!options) return false;
  if (d.ownerKind === "UNASSIGNED") return true;
  if (d.ownerKind === "STAFF") {
    return options.owners.some((x) => x.value === d.ownerRef);
  }
  if (d.ownerKind === "VOLUNTEER") {
    return Boolean(options.volunteers?.some((x) => x.value === d.volunteerRef));
  }
  return false;
}

export type ActivityDraftErrors = Partial<
  Record<
    | "title"
    | "kind"
    | "status"
    | "category"
    | "activityType"
    | "projectRef"
    | "branchRef"
    | "stateRef"
    | "districtRef"
    | "blockRef"
    | "ownerRef"
    | "volunteerRef"
    | "venue"
    | "beneficiaryTarget"
    | "scheduledStart"
    | "scheduledEnd"
    | "reason"
    | "reached",
    string
  >
>;

export function validateActivityDraft(
  mode: ActivityFormMode,
  draft: ActivityDraft,
  opts: {
    options: CG05ActivityOptions | null;
    targetStatus?: CG05ActivityStatus;
    reason?: string;
    reached?: string;
  }
): ActivityDraftErrors {
  const errors: ActivityDraftErrors = {};

  if (mode === "status") {
    if (opts.targetStatus === "CANCELLED" && (opts.reason ?? "").trim().length < 3) {
      errors.reason = "Provide a cancellation reason (at least 3 characters).";
    }
    if (
      opts.targetStatus === "COMPLETED" &&
      !validActivityCount(opts.reached ?? "")
    ) {
      errors.reached = "Enter a valid whole number (0 to 2,147,483,647).";
    }
    return errors;
  }

  const trimmedTitle = draft.title.trim();
  if (!trimmedTitle) {
    errors.title = "Activity title / name is required.";
  } else if (trimmedTitle.length < 2) {
    errors.title = "Activity title must be at least 2 characters.";
  } else if (trimmedTitle.length > 160) {
    errors.title = "Activity title must be 160 characters or fewer.";
  }

  if (!["ACTIVITY", "EVENT"].includes(draft.kind)) {
    errors.kind = "Select a valid kind.";
  }

  if (mode === "create" && !["DRAFT", "SCHEDULED"].includes(draft.status)) {
    errors.status = "Select Draft or Upcoming status.";
  }

  if (!draft.category.trim()) {
    errors.category = "Select or add a category.";
  }

  if (!draft.activityType.trim()) {
    errors.activityType = "Select or add an activity type.";
  }

  if (
    opts.options &&
    !opts.options.canManageFoundation &&
    !draft.projectRef &&
    !draft.branchRef
  ) {
    errors.branchRef = "Select an operating branch.";
  }

  if (draft.districtRef && !draft.stateRef) {
    errors.districtRef = "Select a state before choosing a district.";
  }

  if (draft.blockRef && !draft.districtRef) {
    errors.blockRef = "Select a district before choosing a block / mandal.";
  }

  if (opts.options) {
    if (
      draft.ownerKind === "STAFF" &&
      !opts.options.owners.some((x) => x.value === draft.ownerRef)
    ) {
      errors.ownerRef = "Select an eligible staff assignee.";
    } else if (
      draft.ownerKind === "VOLUNTEER" &&
      !opts.options.volunteers?.some((x) => x.value === draft.volunteerRef)
    ) {
      errors.volunteerRef = "Select an eligible volunteer assignee.";
    }
  }

  const trimmedVenue = draft.venue.trim();
  if (!trimmedVenue) {
    errors.venue = "Venue / facility / landmark is required.";
  } else if (trimmedVenue.length < 2) {
    errors.venue = "Venue must be at least 2 characters.";
  }

  if (!validActivityCount(draft.beneficiaryTarget)) {
    errors.beneficiaryTarget = "Enter a whole number up to 2,147,483,647.";
  }

  if (!draft.scheduledStart) {
    errors.scheduledStart = "Scheduled start date & time (IST) is required.";
  }

  if (!draft.scheduledEnd) {
    errors.scheduledEnd = "Scheduled end date & time (IST) is required.";
  } else if (draft.scheduledStart && draft.scheduledStart > draft.scheduledEnd) {
    errors.scheduledEnd =
      "Scheduled end must be on or after scheduled start.";
  }

  return errors;
}
