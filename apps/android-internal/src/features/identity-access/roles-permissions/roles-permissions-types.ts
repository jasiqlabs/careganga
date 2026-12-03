import type {
  CG01RoleSummary,
  CG01Capability,
  CG01AuditEvent
} from "@careganga/api-contracts";

export type RoleAreaLevel = "ORGANISATION" | "STATE" | "DISTRICT" | "SUBDIVISION" | "BLOCK";

export const roleAreaChoices: readonly { value: RoleAreaLevel; label: string }[] = [
  { value: "ORGANISATION", label: "Organisation-wide (no area)" },
  { value: "STATE", label: "State" },
  { value: "DISTRICT", label: "District" },
  { value: "SUBDIVISION", label: "Sub-Division" },
  { value: "BLOCK", label: "Block" }
];

export type Role = CG01RoleSummary & {
  areaLevel?: string | null;
  createdAt?: string | null;
  creatorDisplay?: string | null;
};

export type Capability = CG01Capability;
export type Group = { group: string; actions: Capability[] };
export type AuditEvent = CG01AuditEvent;

export type RoleStatus = "all" | "active" | "retired";
export type RoleKind = "all" | "system" | "custom";
export type FormMode = "create" | "edit" | "copy";

export type RoleKpiFilterKey = "all" | "actions" | "active" | "retired" | "custom" | "system";

export type RoleSummary = {
  totalRoles: number;
  implementedActions: number;
  activeRoles: number;
  inactiveRoles: number;
  customRoles: number;
  systemRoles: number;
};

export type PermissionManagerTab = "matrix" | "module" | "set";

export type MatrixActionColumn = "view" | "add" | "edit" | "delete" | "approve" | "export";

export function roleAreaDisplay(level?: string | null): string {
  if (!level) return "Organisation-wide (no area)";
  return roleAreaChoices.find(x => x.value === level)?.label ?? level;
}

/**
 * Exact Web parity action classifier for Permission Matrix & Module Permissions.
 * Unclassified actions default to "edit" so mutating actions are never presented as read-only.
 */
export function getActionColumn(key: string): MatrixActionColumn {
  const k = key.toLowerCase();
  if (k.endsWith(".view") || k.includes(".read")) return "view";
  if (k.endsWith(".create") || k.endsWith(".post") || k.endsWith(".propose") || k.includes(".draft")) return "add";
  if (k.endsWith(".manage") || k.endsWith(".edit") || k.endsWith(".status.manage") || k.includes(".reconciliation")) return "edit";
  if (k.endsWith(".delete") || k.endsWith(".retire") || k.endsWith(".revoke")) return "delete";
  if (k.endsWith(".approve") || k.endsWith(".review") || k.endsWith(".authorize") || k.endsWith(".assign")) return "approve";
  if (k.includes(".export") || k.includes(".download")) return "export";
  return "edit";
}

export function formatRoleDateTime(isoString?: string | null, fallback = "Not recorded"): string {
  if (!isoString) return fallback;
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return fallback;
    const day = String(d.getDate()).padStart(2, "0");
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    return `${day} ${month} ${year}, ${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
  } catch {
    return fallback;
  }
}

export function roleCsvCell(value: unknown): string {
  const str = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? "'" + str : str;
  return `"${safe.replace(/"/g, '""')}"`;
}
