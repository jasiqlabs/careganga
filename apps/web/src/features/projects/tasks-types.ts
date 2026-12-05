import type {
  CG05TaskAssigneeKind,
  CG05TaskDetail,
  CG05TaskOptions,
  CG05TaskStatus,
} from "@careganga/api-contracts";

export type TaskFormMode = "create" | "edit" | "assign" | "progress";

export type TaskCommand = {
  path: string;
  method: "POST" | "PATCH";
  body: Record<string, unknown>;
};

export type TaskFilterState = {
  q: string;
  projectRef: string;
  taskType: string;
  priority: string;
  assignee: string;
  status: string;
  location: string;
  startFrom: string;
  startTo: string;
  from: string;
  to: string;
};

export type TaskDraft = {
  projectRef: string;
  title: string;
  taskType: string;
  description: string;
  location: string;
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  startDate: string;
  dueDate: string;
  assigneeKind: CG05TaskAssigneeKind;
  assigneeRef: string;
};

export type TaskToastType = "SUCCESS" | "ERROR" | "INFO";

export type TaskToastItem = {
  id: string;
  type: TaskToastType;
  title: string;
  message: string;
  durationMs?: number;
  skipEnter?: boolean;
};

export const TASK_TABS = [
  { id: "ALL", label: "All Tasks" },
  { id: "MY", label: "My Tasks" },
  { id: "COMPLETED", label: "Completed" },
  { id: "IN_PROGRESS", label: "In Progress" },
  { id: "OVERDUE", label: "Overdue" },
  { id: "UPCOMING", label: "Upcoming" },
  { id: "CANCELLED", label: "Cancelled" },
] as const;

export type TaskTabId = (typeof TASK_TABS)[number]["id"];

export const TASK_PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;

export const TASK_STATUSES: readonly CG05TaskStatus[] = [
  "DRAFT",
  "ASSIGNED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
];

export const TASK_STATUS_META: Record<
  string,
  { label: string; color: string; bg: string; border: string; dot: string }
> = {
  DRAFT: {
    label: "Draft",
    color: "#475569",
    bg: "#F1F5F9",
    border: "#CBD5E1",
    dot: "#94A3B8",
  },
  ASSIGNED: {
    label: "Assigned",
    color: "#1D4ED8",
    bg: "#EFF6FF",
    border: "#BFDBFE",
    dot: "#2563EB",
  },
  IN_PROGRESS: {
    label: "In Progress",
    color: "#B45309",
    bg: "#FFFBEB",
    border: "#FDE68A",
    dot: "#F59E0B",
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
    color: "#6D28D9",
    bg: "#F5F3FF",
    border: "#DDD6FE",
    dot: "#7C3AED",
  },
};

export const TASK_PRIORITY_META: Record<
  string,
  { label: string; color: string; bg: string; border: string; bar: string }
> = {
  URGENT: {
    label: "Urgent",
    color: "#B91C1C",
    bg: "#FEF2F2",
    border: "#FECACA",
    bar: "#DC2626",
  },
  HIGH: {
    label: "High",
    color: "#C2410C",
    bg: "#FFF7ED",
    border: "#FED7AA",
    bar: "#EA580C",
  },
  NORMAL: {
    label: "Medium",
    color: "#B45309",
    bg: "#FFFBEB",
    border: "#FDE68A",
    bar: "#F59E0B",
  },
  LOW: {
    label: "Low",
    color: "#1D4ED8",
    bg: "#EFF6FF",
    border: "#BFDBFE",
    bar: "#2563EB",
  },
};

export function niceTaskLabel(value: string): string {
  if (value === "NORMAL") return "Medium";
  return value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (v) => v.toUpperCase());
}

export function emptyTaskFilters(): TaskFilterState {
  return {
    q: "",
    projectRef: "",
    taskType: "",
    priority: "ALL",
    assignee: "",
    status: "ALL",
    location: "",
    startFrom: "",
    startTo: "",
    from: "",
    to: "",
  };
}

export function emptyTaskDraft(): TaskDraft {
  return {
    projectRef: "",
    title: "",
    taskType: "",
    description: "",
    location: "",
    priority: "NORMAL",
    startDate: "",
    dueDate: "",
    assigneeKind: "UNASSIGNED",
    assigneeRef: "",
  };
}

export function formatTaskStamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  return new Date(ts).toLocaleString("en-IN");
}

export function getTaskInitials(name: string | null | undefined): string {
  if (!name) return "UN";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export type TaskDraftErrors = Partial<
  Record<
    | "title"
    | "projectRef"
    | "taskType"
    | "dueDate"
    | "assigneeKind"
    | "assigneeRef"
    | "percent"
    | "reason",
    string
  >
>;

export function validateTaskDraft(
  mode: TaskFormMode,
  draft: TaskDraft,
  opts: {
    options: CG05TaskOptions | null;
    optionsBusy: boolean;
    detail: CG05TaskDetail | null;
    progress: string;
    percent: string;
    reason: string;
  }
): TaskDraftErrors {
  const errors: TaskDraftErrors = {};

  if (mode === "progress") {
    if (opts.progress === "CANCELLED" && opts.reason.trim().length < 3) {
      errors.reason = "Please provide a reason (at least 3 characters).";
    }
    if (opts.progress === "IN_PROGRESS") {
      const percentTrim = opts.percent.trim();
      if (opts.detail?.status === "IN_PROGRESS" && percentTrim === "") {
        errors.percent = "Enter an updated progress percentage (0–99).";
      } else if (
        percentTrim !== "" &&
        !/^(?:[0-9]|[1-9][0-9])$/.test(percentTrim)
      ) {
        errors.percent = "Progress must be a whole number from 0 to 99.";
      }
    }
    return errors;
  }

  if (mode === "assign") {
    if (draft.assigneeKind === "UNASSIGNED") {
      errors.assigneeKind = "Choose an assignee type.";
    } else if (
      !opts.optionsBusy &&
      (!draft.assigneeRef ||
        !opts.options?.assignees.some(
          (a) => a.kind === draft.assigneeKind && a.value === draft.assigneeRef
        ))
    ) {
      errors.assigneeRef = "Select an eligible assignee from the list.";
    }
    if (opts.reason.trim().length < 3) {
      errors.reason = "Please provide an assignment reason (at least 3 characters).";
    }
    return errors;
  }

  // Create or Edit
  const titleLen = draft.title.trim().length;
  if (titleLen === 0) {
    errors.title = "Task title is required.";
  } else if (titleLen < 2) {
    errors.title = "Task title must be at least 2 characters.";
  }

  if (mode === "create" && !draft.projectRef) {
    errors.projectRef = "Select a project for this task.";
  }

  if (!draft.taskType.trim()) {
    errors.taskType = "Select or add a task type.";
  }

  if (draft.startDate && draft.dueDate && draft.startDate > draft.dueDate) {
    errors.dueDate = "Due date must be on or after the start date.";
  }

  if (
    mode === "create" &&
    draft.assigneeKind !== "UNASSIGNED" &&
    !opts.optionsBusy &&
    (!draft.assigneeRef ||
      !opts.options?.assignees.some(
        (a) => a.kind === draft.assigneeKind && a.value === draft.assigneeRef
      ))
  ) {
    errors.assigneeRef = "Select an eligible assignee or choose Unassigned draft.";
  }

  return errors;
}
