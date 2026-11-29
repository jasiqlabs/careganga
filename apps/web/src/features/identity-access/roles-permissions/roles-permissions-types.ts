/**
 * CareGanga Foundation — Roles & Permissions Module Types
 * Strictly preserves all existing data schemas, RBAC entities and state models.
 */

export type RoleAreaLevel="ORGANISATION"|"STATE"|"DISTRICT"|"SUBDIVISION"|"BLOCK";
export const roleAreaChoices:readonly {value:RoleAreaLevel;label:string}[]=[{value:"ORGANISATION",label:"Organisation-wide (no area)"},{value:"STATE",label:"State"},{value:"DISTRICT",label:"District"},{value:"SUBDIVISION",label:"Sub-Division"},{value:"BLOCK",label:"Block"}];
export type Role = {
  roleRef: string;
  name: string;
  description: string;
  colorKey: string | null;
  areaLevel?:RoleAreaLevel;
  createdAt?:string|null;
  creatorDisplay?:string|null;
  protected: boolean;
  active: boolean;
  revision: number;
  assignedCount: number;
  actionKeys: string[];
};

export function roleAreaDisplay(level:RoleAreaLevel|undefined):string {
  return roleAreaChoices.find(x=>x.value===level)?.label??"Not recorded";
}
export type Capability = {
  key: string;
  businessLabel: string;
  group: string;
  assignable: boolean;
  sensitive: boolean;
};

export type Group = {
  group: string;
  actions: Capability[];
};

export type RoleSummary = {
  totalRoles: number;
  implementedActions: number;
  activeRoles: number;
  inactiveRoles: number;
  customRoles: number;
  systemRoles: number;
};

export type RoleList = {
  roles: Role[];
  total: number;
  offset: number;
  limit: number;
  summary: RoleSummary;
  creators?: {value:string;label:string}[];
  creatorsTruncated?: boolean;
};

export type AuditEvent = {
  occurredAt: string;
  actorDisplay: string;
  actionLabel: string;
  targetDisplay: string;
  outcome: string;
};

export type FormMode = "create" | "edit" | "copy";
export type RoleStatus = "all" | "active" | "retired";
export type RoleKind = "all" | "system" | "custom";
export type Notice = { text: string; kind: "error" | "success" | "uncertain" };

export type PermissionManagerTab = "matrix" | "module" | "set";

export type MatrixActionColumn = "view" | "add" | "edit" | "delete" | "approve" | "export";
