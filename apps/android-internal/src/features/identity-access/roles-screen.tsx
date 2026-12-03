import React, { useCallback, useEffect, useState, useMemo, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  BackHandler,
  Modal,
  Alert,
  RefreshControl,
  Platform
} from "react-native";
import * as Crypto from "expo-crypto";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { CG01SessionView, CG01AccountList } from "@careganga/api-contracts";
import { roleColor } from "../../../../../packages/design-tokens/src/index";
import { identityRequest } from "./http-client";
import {
  roleEditorCommand,
  roleCommandFingerprint,
  confirmedRoleOutcome
} from "./roles-permissions/role-editor-command";
import {
  emptyRoleOrigin,
  roleOriginParams,
  type RoleOriginFilter,
  type CreatorChoice
} from "./roles-permissions/role-filter-query";
import { AuthenticatedScreenHeader } from "../dashboard/authenticated-screen-header";
import {
  AuthenticatedBottomNavigation,
  useBottomNavPadding,
  type RolesNavTab
} from "../dashboard/authenticated-bottom-navigation";
import type { ModuleActionHandlers } from "../dashboard/dashboard-modules";
import { NavigationDrawer } from "../dashboard/navigation-drawer";
import { getAuthorizedModules } from "../dashboard/dashboard-modules";

import { StatisticsGrid } from "./roles-permissions/statistics-card";
import { PermissionManagerTabs } from "./roles-permissions/permission-manager-tabs";
import { ScreenRolesList } from "./roles-permissions/screen-roles-list";
import { ScreenPermissionMatrix } from "./roles-permissions/screen-permission-matrix";
import { ScreenModulePermissions } from "./roles-permissions/screen-module-permissions";
import { ScreenSetPermission } from "./roles-permissions/screen-set-permission";
import { ScreenRoleDetails } from "./roles-permissions/screen-role-details";
import { ScreenCreateRoleWizard } from "./roles-permissions/screen-create-role-wizard";
import { ScreenAccessHistory } from "./roles-permissions/screen-access-history";
import {
  IconVerifiedBadge,
  IconHelpCircle,
  IconPlus,
  IconSearch,
  IconClose,
  IconFilter,
  IconClock,
  IconDownload,
  IconChevronDown,
  IconChevronUp,
  IconEye,
  IconPencil,
  IconCopy,
  IconBan
} from "./roles-permissions/roles-permissions-icons";

import {
  formatRoleDateTime,
  roleAreaDisplay,
  roleCsvCell,
  type Role,
  type Group,
  type RoleSummary,
  type AuditEvent,
  type RoleStatus,
  type RoleKind,
  type FormMode,
  type PermissionManagerTab,
  type RoleKpiFilterKey
} from "./roles-permissions/roles-permissions-types";

const base = "/api/access/";
const EMPTY_ACTIONS: string[] = [];

async function call(
  token: string,
  path: string,
  method: "GET" | "POST" | "PATCH" = "GET",
  body?: object
): Promise<unknown> {
  let result: Response;
  try {
    result = await identityRequest(base + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
  } catch {
    throw new Error(method === "GET" ? "UNAVAILABLE" : "UNKNOWN");
  }
  if (result.status === 401) throw new Error("SESSION_EXPIRED");
  if (result.status === 403) throw new Error("PERMISSION_DENIED");
  if (result.status === 409) {
    const payload: unknown = await result.json();
    const code =
      payload &&
      typeof payload === "object" &&
      "code" in payload &&
      typeof payload.code === "string"
        ? payload.code
        : "CONFLICT";
    throw new Error(
      [
        "DUPLICATE_ROLE",
        "STALE_ROLE",
        "ROLE_RETIRED",
        "ROLE_ASSIGNED",
        "ROLE_AREA_ASSIGNED",
        "REPLAY_CONFLICT"
      ].includes(code)
        ? code
        : "CONFLICT"
    );
  }
  if (!result.ok) throw new Error(result.status >= 500 ? "UNKNOWN" : "INVALID");
  try {
    return (await result.json()) as unknown;
  } catch {
    throw new Error(method === "GET" ? "UNAVAILABLE" : "UNKNOWN");
  }
}

export interface RolesScreenProps {
  token: string;
  actor?: CG01SessionView | null;
  roleActions?: string[];
  handlers?: ModuleActionHandlers;
  onSignOut?: () => void;
  onExit: () => void;
  onExpired: () => void;
}

export function RolesScreen({
  token,
  actor,
  roleActions = [],
  handlers,
  onSignOut,
  onExit,
  onExpired
}: RolesScreenProps) {
  const bottomPadding = useBottomNavPadding(24);

  // Navigation tabs state
  const [activeTab, setActiveTab] = useState<RolesNavTab>("overview");
  const [permissionTab, setPermissionTab] = useState<PermissionManagerTab>("matrix");
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [allRolesModalOpen, setAllRolesModalOpen] = useState(false);
  const [allRolesSearch, setAllRolesSearch] = useState("");
  const [detailsCardExpanded, setDetailsCardExpanded] = useState(true);
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  // Data states
  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [detailsRole, setDetailsRole] = useState<Role | null>(null);
  const [status, setStatus] = useState<RoleStatus>("all");
  const [roleKind, setRoleKind] = useState<RoleKind>("all");
  const [activeKpi, setActiveKpi] = useState<RoleKpiFilterKey>("all");
  const [groups, setGroups] = useState<Group[]>([]);
  const [allowed, setAllowed] = useState<string[]>(roleActions);
  const [busy, setBusy] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<RoleSummary | null>(null);
  const [origin, setOrigin] = useState<RoleOriginFilter>(emptyRoleOrigin);
  const [creators, setCreators] = useState<CreatorChoice[]>([]);
  const [creatorsTruncated, setCreatorsTruncated] = useState(false);

  // Batched Permission Manager local state
  const [localActionKeys, setLocalActionKeys] = useState<string[]>([]);

  const requestGeneration = useRef(0);
  const mutating = useRef(false);
  const pendingEditor = useRef<{ fingerprint: string; requestKey: string } | null>(null);
  const [editorUncertain, setEditorUncertain] = useState(false);

  // Create / Edit wizard modal state
  const [editor, setEditor] = useState<{ mode: FormMode; source?: Role } | null>(null);
  const [copyCandidates, setCopyCandidates] = useState<Role[]>([]);
  const [copySearching, setCopySearching] = useState(false);

  // Access history state
  const [history, setHistory] = useState<AuditEvent[] | null>(null);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRole, setHistoryRole] = useState<Role | null>(null);
  const auditRead = useRef(0);
  const [auditBusy, setAuditBusy] = useState(false);
  const [assignedUsers, setAssignedUsers] = useState<{
    roleRef: string;
    accounts: CG01AccountList["accounts"];
    error?: boolean;
  } | null>(null);

  // Effective permissions
  const canEdit = allowed.includes("roles.manage") && allowed.includes("roles.view");
  const canAudit = allowed.includes("access.audit.view");
  const canViewRoles = allowed.includes("roles.view");
  const canViewNotifications = allowed.includes("communications.notifications.view");
  const canViewAssigned = allowed.includes("accounts.view") && canViewRoles;

  const totalActionsCount = useMemo(
    () => groups.reduce((acc, g) => acc + g.actions.length, 0),
    [groups]
  );

  // Sync localActionKeys whenever selectedRole or its revision changes
  useEffect(() => {
    setLocalActionKeys(selectedRole?.actionKeys ?? []);
  }, [selectedRole?.roleRef, selectedRole?.revision]);

  const hasUnsavedChanges = useMemo(() => {
    if (!selectedRole || selectedRole.protected) return false;
    const orig = new Set(selectedRole.actionKeys ?? []);
    const curr = new Set(localActionKeys);
    if (orig.size !== curr.size) return true;
    for (const k of orig) {
      if (!curr.has(k)) return true;
    }
    return false;
  }, [selectedRole, localActionKeys]);

  useEffect(() => {
    if (!canAudit) {
      ++auditRead.current;
      setHistory(null);
      setHistoryCursor(null);
      setHistoryRole(null);
      setAuditBusy(false);
      setHistoryOpen(false);
    }
    return () => {
      ++auditRead.current;
    };
  }, [token, canAudit]);

  useEffect(() => {
    setAssignedUsers(null);
    if (!detailsRole || !canViewAssigned) return;
    let active = true;
    const roleRef = detailsRole.roleRef;
    void call(token, "accounts?" + new URLSearchParams({ roleRef, limit: "5", offset: "0" }))
      .then(value => {
        const data = value as CG01AccountList;
        if (!Array.isArray(data?.accounts) || data.accounts.some(row => row.roleRef !== roleRef)) {
          throw Error("INVALID");
        }
        if (active) setAssignedUsers({ roleRef, accounts: data.accounts });
      })
      .catch(err => {
        if (active) {
          setAssignedUsers({ roleRef, accounts: [], error: true });
          if (err instanceof Error && err.message === "SESSION_EXPIRED") onExpired();
        }
      });
    return () => {
      active = false;
    };
  }, [token, detailsRole?.roleRef, detailsRole?.revision, canViewAssigned, onExpired]);

  // Load roles & capabilities from backend
  const load = useCallback(
    async (
      q = "",
      skip = 0,
      filter: RoleStatus = "all",
      kind: RoleKind = "all",
      filters: RoleOriginFilter = emptyRoleOrigin
    ) => {
      const generation = ++requestGeneration.current;
      setBusy(true);
      setError("");
      try {
        const query = new URLSearchParams({
          search: q,
          limit: "30",
          offset: String(skip),
          status: filter,
          type: kind,
          ...roleOriginParams(filters)
        });
        const [list, cap, effective] = await Promise.all([
          call(token, "roles?" + query),
          call(token, "capabilities"),
          call(token, "effective")
        ]);
        if (generation !== requestGeneration.current) return;
        const a = list as {
          roles: Role[];
          total: number;
          summary: RoleSummary;
          creators?: CreatorChoice[];
          creatorsTruncated?: boolean;
        };
        const c = cap as { groups: Group[] };
        const eff = effective as { actions: { key: string }[] };

        if (
          !Array.isArray(a.roles) ||
          !Array.isArray(c.groups) ||
          !Array.isArray(eff.actions) ||
          eff.actions.some(x => !x || typeof x.key !== "string" || !x.key.trim()) ||
          !eff.actions.some(x => x.key === "roles.view")
        ) {
          throw new Error("INVALID");
        }

        setRoles(a.roles);
        setDetailsRole(previous =>
          previous ? a.roles.find(role => role.roleRef === previous.roleRef) ?? null : null
        );
        setCreators(
          Array.isArray(a.creators)
            ? a.creators.filter(x => x && typeof x.value === "string" && typeof x.label === "string")
            : []
        );
        setCreatorsTruncated(a.creatorsTruncated === true);
        setGroups(c.groups);
        setAllowed(eff.actions.map(x => x.key));
        setOffset(skip);
        setTotal(a.total);
        setSummary(a.summary);

        setSelectedRole(prev => a.roles.find(r => r.roleRef === prev?.roleRef) ?? a.roles[0] ?? null);
      } catch (e) {
        if (generation !== requestGeneration.current) return;
        setRoles([]);
        setCreators([]);
        setCreatorsTruncated(false);
        setSelectedRole(null);
        setGroups([]);
        setAllowed([]);
        setHistory(null);
        setHistoryCursor(null);
        setSummary(null);
        setEditor(null);
        setDetailsRole(null);

        if (e instanceof Error && e.message === "SESSION_EXPIRED") {
          onExpired();
          return;
        }
        setError(
          e instanceof Error && e.message === "PERMISSION_DENIED"
            ? "You don't have access to Foundation roles."
            : "Roles cannot be verified right now."
        );
      } finally {
        if (generation === requestGeneration.current) {
          setBusy(false);
          setRefreshing(false);
        }
      }
    },
    [token, onExpired]
  );

  useEffect(() => {
    void load();
    return () => {
      requestGeneration.current++;
    };
  }, [load]);

  // Hardware Back Handler
  useEffect(() => {
    const onBackPress = () => {
      if (helpOpen) {
        setHelpOpen(false);
        return true;
      }
      if (allRolesModalOpen) {
        setAllRolesModalOpen(false);
        return true;
      }
      if (isDrawerOpen) {
        setIsDrawerOpen(false);
        return true;
      }
      if (editor && (saving || editorUncertain)) return true;
      if (editor && !saving) {
        setEditor(null);
        return true;
      }
      if (detailsRole) {
        setDetailsRole(null);
        return true;
      }
      if (historyOpen) {
        setHistoryOpen(false);
        return true;
      }
      if (activeTab !== "overview") {
        setActiveTab("overview");
        return true;
      }
      onExit();
      return true;
    };

    const sub = BackHandler.addEventListener("hardwareBackPress", onBackPress);
    return () => sub.remove();
  }, [
    helpOpen,
    allRolesModalOpen,
    isDrawerOpen,
    editor,
    saving,
    editorUncertain,
    detailsRole,
    historyOpen,
    activeTab,
    onExit
  ]);

  // Search candidate roles to copy permissions from
  const findCopySources = async (query: string) => {
    setCopySearching(true);
    setError("");
    try {
      const params = new URLSearchParams({
        search: query.trim(),
        status: "active",
        limit: "30",
        offset: "0"
      });
      const result = (await call(token, "roles?" + params.toString())) as { roles: Role[] };
      if (!Array.isArray(result.roles)) throw new Error("INVALID");
      setCopyCandidates(result.roles.filter(role => role.active && !role.protected));
    } catch (e) {
      setCopyCandidates([]);
      if (e instanceof Error && e.message === "SESSION_EXPIRED") {
        onExpired();
        return;
      }
      if (e instanceof Error && e.message === "PERMISSION_DENIED") {
        setRoles([]);
        setGroups([]);
        setAllowed([]);
        setEditor(null);
      }
      setError("Eligible roles could not be searched. Return to roles and retry.");
    } finally {
      setCopySearching(false);
    }
  };

  // Open Create/Edit/Copy Wizard
  const openEditor = (mode: FormMode, source?: Role) => {
    if (!canEdit || source?.protected || mutating.current || pendingEditor.current) return;
    setEditorUncertain(false);
    setEditor({ mode, source });
    setError("");
    if (mode !== "edit") {
      void findCopySources("");
    }
  };

  // Submit Create/Edit/Copy Role
  const handleWizardSubmit = async (data: {
    name: string;
    description: string;
    colorKey: string;
    actionKeys: string[];
    copySource?: Role | null;
    areaLevel: import("@careganga/api-contracts").CG01RoleAreaLevel;
  }) => {
    if (!editor || !canEdit || saving || mutating.current || data.name.trim().length < 2) return;
    const command = roleEditorCommand(editor, data);
    if (!command) {
      setError("Choose an active, permitted source role again.");
      return;
    }
    const fingerprint = roleCommandFingerprint(command);
    if (pendingEditor.current && pendingEditor.current.fingerprint !== fingerprint) {
      setError("The previous save is unconfirmed. Retry the original role details without changing them.");
      return;
    }
    if (!pendingEditor.current) {
      pendingEditor.current = { fingerprint, requestKey: Crypto.randomUUID() };
    }
    const requestKey = pendingEditor.current.requestKey;
    mutating.current = true;
    setSaving(true);
    setError("");
    try {
      const result = await call(token, command.url, command.method, {
        ...command.body,
        requestKey
      });
      if (!confirmedRoleOutcome(result)) throw new Error("UNKNOWN");
      pendingEditor.current = null;
      setEditorUncertain(false);
      setEditor(null);
      await load(search, offset, status, roleKind, origin);
      Alert.alert("Success", "Role successfully saved.");
    } catch (e) {
      const code = e instanceof Error ? e.message : "UNKNOWN";
      if (code === "SESSION_EXPIRED") {
        pendingEditor.current = null;
        setEditorUncertain(false);
        onExpired();
        return;
      }
      if (code === "PERMISSION_DENIED") {
        pendingEditor.current = null;
        setEditorUncertain(false);
        setRoles([]);
        setGroups([]);
        setAllowed([]);
        setHistory(null);
        setEditor(null);
      }
      const uncertain = ![
        "INVALID",
        "DUPLICATE_ROLE",
        "STALE_ROLE",
        "ROLE_RETIRED",
        "ROLE_AREA_ASSIGNED",
        "CONFLICT",
        "REPLAY_CONFLICT",
        "PERMISSION_DENIED"
      ].includes(code);
      if (!uncertain) pendingEditor.current = null;
      setEditorUncertain(uncertain);
      const msg = uncertain
        ? "Role save could not be confirmed. Retry the original save with the same details."
        : code === "DUPLICATE_ROLE"
        ? "A role with this name already exists."
        : code === "ROLE_AREA_ASSIGNED"
        ? "Reassign current users before changing this role area level."
        : code === "PERMISSION_DENIED"
        ? "You don't have permission for this change."
        : "The role or permissions may have changed. Check the original details before saving.";
      setError(msg);
      Alert.alert("Role save", msg);
    } finally {
      mutating.current = false;
      setSaving(false);
    }
  };

  // Retire Role
  const handleRetireRole = async (role: Role) => {
    if (!canEdit || role.protected || !role.active || role.assignedCount > 0 || saving) return;
    setSaving(true);
    setError("");
    try {
      await call(token, "roles/" + role.roleRef + "/retire", "POST", {
        expectedRevision: role.revision,
        requestKey: Crypto.randomUUID()
      });
      setDetailsRole(null);
      await load(search, offset, status, roleKind, origin);
      Alert.alert("Success", "Role successfully retired.");
    } catch (e) {
      if (e instanceof Error && e.message === "SESSION_EXPIRED") {
        onExpired();
        return;
      }
      const msg =
        e instanceof Error && e.message === "ROLE_ASSIGNED"
          ? "Reassign accounts using this role before retiring it."
          : "Retirement could not be confirmed. Refresh roles before trying again.";
      setError(msg);
      Alert.alert("Error", msg);
    } finally {
      setSaving(false);
    }
  };

  // Batched Save Role Permissions (Matrix / Module / Set)
  const handleSaveRolePermissions = async (role: Role, nextKeys: string[]) => {
    if (!canEdit || !role.active || role.protected || saving || mutating.current || busy) return;
    mutating.current = true;
    setSaving(true);
    setError("");
    try {
      await call(token, "roles/" + role.roleRef, "PATCH", {
        name: role.name,
        description: role.description,
        colorKey: role.colorKey,
        actionKeys: nextKeys,
        requestKey: Crypto.randomUUID(),
        expectedRevision: role.revision
      });
      await load(search, offset, status, roleKind, origin);
      Alert.alert("Success", `Permissions updated for "${role.name}".`);
    } catch (e) {
      if (e instanceof Error && e.message === "SESSION_EXPIRED") {
        onExpired();
        return;
      }
      Alert.alert("Error", "Permission changes could not be saved. Refreshing…");
      await load(search, offset, status, roleKind, origin);
    } finally {
      mutating.current = false;
      setSaving(false);
    }
  };

  // Safe role selection with unsaved-changes guard
  const handleSelectRoleSafe = (roleRef: string) => {
    const next = roles.find(r => r.roleRef === roleRef);
    if (!next || next.roleRef === selectedRole?.roleRef) return;
    if (hasUnsavedChanges) {
      Alert.alert(
        "Discard unsaved permission changes?",
        "You have unsaved permission changes for the current role.",
        [
          { text: "Keep Editing", style: "cancel" },
          {
            text: "Discard",
            style: "destructive",
            onPress: () => setSelectedRole(next)
          }
        ]
      );
      return;
    }
    setSelectedRole(next);
  };

  // Load audit history
  const loadHistory = async (role: Role | null = null) => {
    if (!canAudit) return;
    const generation = ++auditRead.current;
    setHistoryRole(role);
    setHistory(null);
    setHistoryCursor(null);
    setAuditBusy(true);
    setError("");
    try {
      const result = (await call(
        token,
        "audit?limit=30" + (role ? "&roleRef=" + encodeURIComponent(role.roleRef) : "")
      )) as { events: AuditEvent[]; nextCursor: string | null };
      if (!Array.isArray(result.events)) throw new Error("INVALID");
      if (generation !== auditRead.current) return;
      setHistory(result.events);
      setHistoryCursor(result.nextCursor);
    } catch (e) {
      if (e instanceof Error && e.message === "SESSION_EXPIRED") {
        onExpired();
        return;
      }
      if (generation === auditRead.current) setError("Security history is unavailable.");
    } finally {
      if (generation === auditRead.current) setAuditBusy(false);
    }
  };

  const moreHistory = async () => {
    if (!canAudit || !historyCursor || auditBusy) return;
    const generation = ++auditRead.current;
    setAuditBusy(true);
    try {
      const data = (await call(
        token,
        "audit?limit=30&cursor=" +
          encodeURIComponent(historyCursor) +
          (historyRole ? "&roleRef=" + encodeURIComponent(historyRole.roleRef) : "")
      )) as { events: AuditEvent[]; nextCursor: string | null };
      if (!Array.isArray(data.events)) throw new Error("INVALID");
      if (generation !== auditRead.current) return;
      setHistory(old => [...(old ?? []), ...data.events]);
      setHistoryCursor(data.nextCursor);
    } catch (e) {
      if (e instanceof Error && e.message === "SESSION_EXPIRED") {
        onExpired();
        return;
      }
      if (generation === auditRead.current) setError("Additional history could not be confirmed.");
    } finally {
      if (generation === auditRead.current) setAuditBusy(false);
    }
  };

  // KPI tap-to-filter
  const handleSelectKpi = (kpi: RoleKpiFilterKey) => {
    if (kpi === "actions") {
      setActiveTab("permissions");
      setPermissionTab("matrix");
      return;
    }
    setActiveKpi(kpi);
    if (kpi === "all") {
      setStatus("all");
      setRoleKind("all");
      void load(search, 0, "all", "all", origin);
    } else if (kpi === "active" || kpi === "retired") {
      setStatus(kpi);
      setRoleKind("all");
      void load(search, 0, kpi, "all", origin);
    } else if (kpi === "custom" || kpi === "system") {
      setRoleKind(kpi);
      setStatus("all");
      void load(search, 0, "all", kpi, origin);
    }
  };

  // Export CSV (matches Web's careganga-roles-current-page-YYYY-MM-DD.csv)
  const handleExportCsv = async () => {
    const header = [
      "Role Name",
      "Type",
      "Status",
      "Assigned Accounts",
      "Allowed Actions Count",
      "Description"
    ]
      .map(roleCsvCell)
      .join(",");
    const rows = roles.map(r =>
      [
        r.name,
        r.protected ? "System Role" : "Custom Role",
        r.active ? "Active" : "Retired",
        r.assignedCount,
        r.protected ? totalActionsCount : r.actionKeys.length,
        r.description || ""
      ]
        .map(roleCsvCell)
        .join(",")
    );
    const csv = [header, ...rows].join("\n");
    const filename = `careganga-roles-current-page-${new Date().toISOString().slice(0, 10)}.csv`;
    try {
      if (Platform.OS === "web" && typeof document !== "undefined") {
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
      } else {
        const file = new File(Paths.cache, filename);
        file.write(csv);
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(file.uri, { mimeType: "text/csv", dialogTitle: filename });
        }
      }
    } catch {
      // Ignore cancellation
    }
  };

  const handleClearAllFilters = () => {
    setSearch("");
    setStatus("all");
    setRoleKind("all");
    setActiveKpi("all");
    setOrigin(emptyRoleOrigin);
    setShowMoreFilters(false);
    void load("", 0, "all", "all", emptyRoleOrigin);
  };

  const filteredModalRoles = useMemo(() => {
    const q = allRolesSearch.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(r => r.name.toLowerCase().includes(q));
  }, [roles, allRolesSearch]);

  const authorizedModules = useMemo(() => {
    if (actor && handlers) {
      return getAuthorizedModules(allowed, actor, handlers);
    }
    return [];
  }, [allowed, actor, handlers]);

  const actorInitials = useMemo(() => {
    const name = actor?.displayName?.trim() || "AD";
    const parts = name.split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }, [actor?.displayName]);

  return (
    <View style={styles.screenRoot}>
      {/* Reusable Dark Navy Header */}
      {activeTab !== "history" && (
        <AuthenticatedScreenHeader
          variant="standard"
          hasNotifications={canViewNotifications}
          onOpenDrawer={() => setIsDrawerOpen(true)}
          onOpenNotifications={
            canViewNotifications && handlers?.openNotifications
              ? () => handlers.openNotifications?.()
              : undefined
          }
        />
      )}

      {/* Command Center Top Bar */}
      {activeTab !== "history" && (
        <View style={styles.commandBar}>
          <View style={styles.commandTitleCol}>
            <View style={styles.titleWithBadge}>
              <Text accessibilityRole="header" style={styles.pageTitle} numberOfLines={1}>
                Roles &amp; Permissions
              </Text>
              <IconVerifiedBadge size={18} color="#2563EB" />
            </View>
            <Text style={styles.pageSubtitle} numberOfLines={1}>
              Complete Command Center &amp; Control Panel
            </Text>
          </View>

          <View style={styles.commandActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Roles & Permissions Help"
              onPress={() => setHelpOpen(true)}
              style={styles.headerIconBtn}
            >
              <IconHelpCircle size={18} color="#475569" />
            </Pressable>

            <View style={styles.adminAvatarPill}>
              <Text style={styles.adminAvatarText}>{actorInitials}</Text>
            </View>

            {canEdit && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Create Role"
                onPress={() => openEditor("create")}
                style={styles.createRoleHeaderBtn}
              >
                <IconPlus size={15} color="#FFFFFF" />
                <Text style={styles.createRoleHeaderText}>Create Role</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* Main Content */}
      <View style={styles.mainContent}>
        {activeTab === "overview" && (
          <ScrollView
            contentContainerStyle={[styles.overviewScroll, { paddingBottom: bottomPadding }]}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  void load(search, offset, status, roleKind, origin);
                }}
                colors={["#1D4ED8"]}
                tintColor="#1D4ED8"
              />
            }
          >
            {!!error && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* 6 KPI Summary Cards */}
            <StatisticsGrid
              summary={summary}
              activeKpi={activeKpi}
              onSelectKpi={handleSelectKpi}
            />

            {/* Search & Filter Card */}
            <View style={styles.filterCard}>
              <View style={styles.filterHeaderRow}>
                <View style={styles.filterTitleRow}>
                  <IconFilter size={16} color="#1D4ED8" />
                  <Text style={styles.filterCardTitle}>Search &amp; Filter</Text>
                </View>
                <Pressable onPress={handleClearAllFilters} style={styles.clearLinkBtn}>
                  <Text style={styles.clearLinkText}>Clear All</Text>
                </Pressable>
              </View>

              <View style={styles.searchInputRow}>
                <View style={styles.searchInputBox}>
                  <IconSearch size={16} color="#64748B" />
                  <TextInput
                    value={search}
                    onChangeText={q => {
                      setSearch(q);
                      void load(q, 0, status, roleKind, origin);
                    }}
                    placeholder="Search role name..."
                    placeholderTextColor="#94A3B8"
                    style={styles.searchInput}
                  />
                  {search.length > 0 && (
                    <Pressable
                      onPress={() => {
                        setSearch("");
                        void load("", 0, status, roleKind, origin);
                      }}
                    >
                      <IconClose size={15} color="#64748B" />
                    </Pressable>
                  )}
                </View>

                <Pressable
                  onPress={() => void load(search, 0, status, roleKind, origin)}
                  style={styles.searchSubmitBtn}
                >
                  <Text style={styles.searchSubmitText}>Search</Text>
                </Pressable>
              </View>

              {/* Quick Status Segmented Pills */}
              <View style={styles.segmentedRow}>
                {(
                  [
                    { key: "all", label: "All Roles" },
                    { key: "active", label: "Active" },
                    { key: "retired", label: "Retired" }
                  ] as const
                ).map(pill => {
                  const isActive = status === pill.key;
                  return (
                    <Pressable
                      key={pill.key}
                      onPress={() => {
                        setStatus(pill.key);
                        void load(search, 0, pill.key, roleKind, origin);
                      }}
                      style={[styles.segmentPill, isActive && styles.segmentPillActive]}
                    >
                      <Text style={[styles.segmentPillText, isActive && styles.segmentPillTextActive]}>
                        {pill.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Toolbar Buttons: More Filters, Access History, Export */}
              <View style={styles.filterActionsRow}>
                <Pressable
                  onPress={() => setShowMoreFilters(v => !v)}
                  style={styles.secondaryActionBtn}
                >
                  <IconFilter size={14} color="#334155" />
                  <Text style={styles.secondaryActionText}>
                    {showMoreFilters ? "Less Filters" : "More Filters"}
                  </Text>
                </Pressable>

                {canAudit && (
                  <Pressable
                    onPress={() => {
                      setActiveTab("history");
                      void loadHistory();
                    }}
                    style={styles.secondaryActionBtn}
                  >
                    <IconClock size={14} color="#334155" />
                    <Text style={styles.secondaryActionText}>Access History</Text>
                  </Pressable>
                )}

                <Pressable
                  onPress={() => void handleExportCsv()}
                  style={styles.secondaryActionBtn}
                >
                  <IconDownload size={14} color="#334155" />
                  <Text style={styles.secondaryActionText}>Export</Text>
                </Pressable>
              </View>

              {showMoreFilters && (
                <View style={styles.moreFiltersBox}>
                  <Text style={styles.moreFilterLabel}>ROLE TYPE</Text>
                  <View style={styles.typeChipsRow}>
                    {(
                      [
                        { key: "all", label: "All Types" },
                        { key: "custom", label: "Custom" },
                        { key: "system", label: "System" }
                      ] as const
                    ).map(t => (
                      <Pressable
                        key={t.key}
                        onPress={() => {
                          setRoleKind(t.key);
                          void load(search, 0, status, t.key, origin);
                        }}
                        style={[styles.typeChip, roleKind === t.key && styles.typeChipActive]}
                      >
                        <Text
                          style={[
                            styles.typeChipText,
                            roleKind === t.key && styles.typeChipTextActive
                          ]}
                        >
                          {t.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={[styles.moreFilterLabel, { marginTop: 6 }]}>CREATED DATE (YYYY-MM-DD)</Text>
                  <TextInput
                    value={origin.createdDate}
                    onChangeText={d => setOrigin(prev => ({ ...prev, createdDate: d }))}
                    placeholder="e.g. 2026-11-17"
                    placeholderTextColor="#94A3B8"
                    style={styles.dateInput}
                  />
                </View>
              )}
            </View>

            {/* Horizontal Role Selector Strip + View All (N) */}
            <View style={styles.roleStripSection}>
              <View style={styles.roleStripHeader}>
                <Text style={styles.roleStripTitle}>Roles List ({total})</Text>
                <Pressable
                  onPress={() => setAllRolesModalOpen(true)}
                  style={styles.viewAllBtn}
                >
                  <Text style={styles.viewAllBtnText}>View All ({total})</Text>
                </Pressable>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.roleStripScroll}
              >
                {roles.map(r => {
                  const isSel = selectedRole?.roleRef === r.roleRef;
                  const initials =
                    r.name
                      .split(/\s+/)
                      .map(w => w[0])
                      .filter(Boolean)
                      .slice(0, 2)
                      .join("")
                      .toUpperCase() || "RO";
                  return (
                    <Pressable
                      key={r.roleRef}
                      onPress={() => handleSelectRoleSafe(r.roleRef)}
                      style={[styles.stripCard, isSel && styles.stripCardSelected]}
                    >
                      <View style={styles.stripTopRow}>
                        <View
                          style={[styles.stripAvatar, { backgroundColor: roleColor(r.colorKey) }]}
                        >
                          <Text style={styles.stripAvatarText}>{initials}</Text>
                        </View>
                        <View
                          style={[
                            styles.stripTypePill,
                            r.protected ? styles.pillSystem : styles.pillCustom
                          ]}
                        >
                          <Text
                            style={[
                              styles.stripTypeText,
                              r.protected ? styles.textSystem : styles.textCustom
                            ]}
                          >
                            {r.protected ? "System" : "Custom"}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.stripName} numberOfLines={1}>
                        {r.name}
                      </Text>
                      <Text style={styles.stripMeta} numberOfLines={1}>
                        {r.active ? "Active" : "Retired"} • {r.assignedCount} assigned
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* Collapsible Role Details Summary Card */}
            {selectedRole && (
              <View style={styles.detailsSummaryCard}>
                <Pressable
                  onPress={() => setDetailsCardExpanded(v => !v)}
                  style={styles.detailsSummaryHeader}
                >
                  <View style={styles.detailsHeaderLeft}>
                    <View
                      style={[
                        styles.detailsAvatar,
                        { backgroundColor: roleColor(selectedRole.colorKey) }
                      ]}
                    >
                      <Text style={styles.detailsAvatarText}>
                        {selectedRole.name.slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.detailsRoleName} numberOfLines={1}>
                        {selectedRole.name}
                      </Text>
                      <View style={styles.detailsPillsRow}>
                        <View
                          style={[
                            styles.statusPill,
                            selectedRole.active ? styles.statusActive : styles.statusRetired
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusPillText,
                              selectedRole.active ? styles.statusTextActive : styles.statusTextRetired
                            ]}
                          >
                            • {selectedRole.active ? "Active" : "Retired"}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.stripTypePill,
                            selectedRole.protected ? styles.pillSystem : styles.pillCustom
                          ]}
                        >
                          <Text
                            style={[
                              styles.stripTypeText,
                              selectedRole.protected ? styles.textSystem : styles.textCustom
                            ]}
                          >
                            {selectedRole.protected ? "System Role" : "Custom Role"}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>
                  {detailsCardExpanded ? (
                    <IconChevronUp size={18} color="#64748B" />
                  ) : (
                    <IconChevronDown size={18} color="#64748B" />
                  )}
                </Pressable>

                {detailsCardExpanded && (
                  <View style={styles.detailsBody}>
                    <View style={styles.detailsMetaRow}>
                      <Text style={styles.detailsMetaKey}>Scope</Text>
                      <Text style={styles.detailsMetaVal}>
                        {roleAreaDisplay(selectedRole.areaLevel)}
                      </Text>
                    </View>
                    <View style={styles.detailsMetaRow}>
                      <Text style={styles.detailsMetaKey}>Created by</Text>
                      <Text style={styles.detailsMetaVal}>
                        {selectedRole.creatorDisplay ?? "Not recorded"}
                      </Text>
                    </View>
                    <View style={styles.detailsMetaRow}>
                      <Text style={styles.detailsMetaKey}>Created on</Text>
                      <Text style={styles.detailsMetaVal}>
                        {formatRoleDateTime(selectedRole.createdAt, "Not recorded")}
                      </Text>
                    </View>
                    <View style={styles.detailsMetaRow}>
                      <Text style={styles.detailsMetaKey}>Assigned accounts</Text>
                      <Text style={styles.detailsMetaVal}>{selectedRole.assignedCount}</Text>
                    </View>
                    <View style={styles.detailsMetaRow}>
                      <Text style={styles.detailsMetaKey}>Allowed actions</Text>
                      <Text style={styles.detailsMetaVal}>
                        {selectedRole.protected
                          ? "Protected administrator"
                          : `${selectedRole.actionKeys.length} of ${totalActionsCount} granted`}
                      </Text>
                    </View>

                    <View style={styles.detailsBtnRow}>
                      <Pressable
                        onPress={() => setDetailsRole(selectedRole)}
                        style={styles.detailsActionBtn}
                      >
                        <IconEye size={14} color="#1D4ED8" />
                        <Text style={styles.detailsActionText}>View Details</Text>
                      </Pressable>
                      {canEdit && !selectedRole.protected && selectedRole.active && (
                        <>
                          <Pressable
                            onPress={() => openEditor("edit", selectedRole)}
                            style={styles.detailsActionBtn}
                          >
                            <IconPencil size={14} color="#334155" />
                            <Text style={styles.detailsActionText}>Edit</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => openEditor("copy", selectedRole)}
                            style={styles.detailsActionBtn}
                          >
                            <IconCopy size={14} color="#334155" />
                            <Text style={styles.detailsActionText}>Copy</Text>
                          </Pressable>
                          {selectedRole.assignedCount === 0 && (
                            <Pressable
                              onPress={() =>
                                Alert.alert(
                                  `Retire ${selectedRole.name}?`,
                                  "This permanently deactivates the role.",
                                  [
                                    { text: "Cancel", style: "cancel" },
                                    {
                                      text: "Retire",
                                      style: "destructive",
                                      onPress: () => void handleRetireRole(selectedRole)
                                    }
                                  ]
                                )
                              }
                              style={[styles.detailsActionBtn, styles.detailsActionDanger]}
                            >
                              <IconBan size={14} color="#DC2626" />
                              <Text style={[styles.detailsActionText, { color: "#DC2626" }]}>
                                Retire
                              </Text>
                            </Pressable>
                          )}
                        </>
                      )}
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Permission Manager Card (All 3 Tabs) */}
            <View style={styles.permissionManagerCard}>
              <View style={styles.pmHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pmTitle}>Permission Manager</Text>
                  <Text style={styles.pmSubtitle}>
                    Manage role permissions across modules and actions
                  </Text>
                </View>
                {selectedRole?.protected && (
                  <View style={styles.protectedBadge}>
                    <Text style={styles.protectedBadgeText}>Protected</Text>
                  </View>
                )}
              </View>

              <PermissionManagerTabs
                activeTab={permissionTab}
                onSelectTab={setPermissionTab}
              />

              {permissionTab === "matrix" && (
                <ScreenPermissionMatrix
                  roles={roles}
                  selectedRole={selectedRole}
                  groups={groups}
                  localActionKeys={localActionKeys}
                  hasUnsavedChanges={hasUnsavedChanges}
                  canManage={canEdit}
                  saving={saving}
                  onSelectRole={handleSelectRoleSafe}
                  onChangeLocalActionKeys={setLocalActionKeys}
                  onResetLocalChanges={() => setLocalActionKeys(selectedRole?.actionKeys ?? [])}
                  onSaveRolePermissions={() => {
                    if (selectedRole) void handleSaveRolePermissions(selectedRole, localActionKeys);
                  }}
                />
              )}

              {permissionTab === "module" && (
                <ScreenModulePermissions
                  roles={roles}
                  selectedRole={selectedRole}
                  groups={groups}
                  localActionKeys={localActionKeys}
                  hasUnsavedChanges={hasUnsavedChanges}
                  canManage={canEdit}
                  saving={saving}
                  onSelectRole={handleSelectRoleSafe}
                  onChangeLocalActionKeys={setLocalActionKeys}
                  onResetLocalChanges={() => setLocalActionKeys(selectedRole?.actionKeys ?? [])}
                  onSaveRolePermissions={() => {
                    if (selectedRole) void handleSaveRolePermissions(selectedRole, localActionKeys);
                  }}
                />
              )}

              {permissionTab === "set" && (
                <ScreenSetPermission
                  roles={roles}
                  selectedRole={selectedRole}
                  groups={groups}
                  hasUnsavedChanges={hasUnsavedChanges}
                  canManage={canEdit}
                  saving={saving}
                  onSelectRole={handleSelectRoleSafe}
                  onApplySinglePermission={(r, next) => void handleSaveRolePermissions(r, next)}
                />
              )}
            </View>
          </ScrollView>
        )}

        {/* Tab 2: Dedicated Roles List */}
        {activeTab === "roles" && (
          <ScreenRolesList
            roles={roles}
            total={total}
            offset={offset}
            busy={busy}
            status={status}
            roleKind={roleKind}
            search={search}
            origin={origin}
            creators={creators}
            creatorsTruncated={creatorsTruncated}
            onOriginChange={f => {
              setOrigin(f);
              void load(search, 0, status, roleKind, f);
            }}
            onSearchChange={q => {
              setSearch(q);
              void load(q, 0, status, roleKind, origin);
            }}
            onStatusChange={s => {
              setStatus(s);
              void load(search, 0, s, roleKind, origin);
            }}
            onRoleKindChange={k => {
              setRoleKind(k);
              void load(search, 0, status, k, origin);
            }}
            onSelectRole={role => setDetailsRole(role)}
            onPageChange={newOffset => void load(search, newOffset, status, roleKind, origin)}
          />
        )}

        {/* Tab 3: Permission Manager Full View */}
        {activeTab === "permissions" && (
          <ScrollView
            contentContainerStyle={[styles.overviewScroll, { paddingBottom: bottomPadding }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.permissionManagerCard}>
              <View style={styles.pmHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pmTitle}>Permission Manager</Text>
                  <Text style={styles.pmSubtitle}>
                    Manage role permissions across modules and actions
                  </Text>
                </View>
                {selectedRole?.protected && (
                  <View style={styles.protectedBadge}>
                    <Text style={styles.protectedBadgeText}>Protected</Text>
                  </View>
                )}
              </View>

              <PermissionManagerTabs
                activeTab={permissionTab}
                onSelectTab={setPermissionTab}
              />

              {permissionTab === "matrix" && (
                <ScreenPermissionMatrix
                  roles={roles}
                  selectedRole={selectedRole}
                  groups={groups}
                  localActionKeys={localActionKeys}
                  hasUnsavedChanges={hasUnsavedChanges}
                  canManage={canEdit}
                  saving={saving}
                  onSelectRole={handleSelectRoleSafe}
                  onChangeLocalActionKeys={setLocalActionKeys}
                  onResetLocalChanges={() => setLocalActionKeys(selectedRole?.actionKeys ?? [])}
                  onSaveRolePermissions={() => {
                    if (selectedRole) void handleSaveRolePermissions(selectedRole, localActionKeys);
                  }}
                />
              )}

              {permissionTab === "module" && (
                <ScreenModulePermissions
                  roles={roles}
                  selectedRole={selectedRole}
                  groups={groups}
                  localActionKeys={localActionKeys}
                  hasUnsavedChanges={hasUnsavedChanges}
                  canManage={canEdit}
                  saving={saving}
                  onSelectRole={handleSelectRoleSafe}
                  onChangeLocalActionKeys={setLocalActionKeys}
                  onResetLocalChanges={() => setLocalActionKeys(selectedRole?.actionKeys ?? [])}
                  onSaveRolePermissions={() => {
                    if (selectedRole) void handleSaveRolePermissions(selectedRole, localActionKeys);
                  }}
                />
              )}

              {permissionTab === "set" && (
                <ScreenSetPermission
                  roles={roles}
                  selectedRole={selectedRole}
                  groups={groups}
                  hasUnsavedChanges={hasUnsavedChanges}
                  canManage={canEdit}
                  saving={saving}
                  onSelectRole={handleSelectRoleSafe}
                  onApplySinglePermission={(r, next) => void handleSaveRolePermissions(r, next)}
                />
              )}
            </View>
          </ScrollView>
        )}

        {/* Tab 4: Access History */}
        {activeTab === "history" && canAudit && (
          <ScreenAccessHistory
            roleName={historyRole?.name}
            history={history}
            historyCursor={historyCursor}
            busy={auditBusy}
            error={error}
            onClose={() => setActiveTab("overview")}
            onLoadMore={() => void moreHistory()}
          />
        )}
      </View>

      {/* Bottom Navigation */}
      <AuthenticatedBottomNavigation
        activeTab={activeTab}
        onSelectTab={tab => {
          setActiveTab(tab);
          if (tab === "history" && (!history || historyRole)) {
            void loadHistory();
          }
        }}
        canViewRoles={canViewRoles}
        canAudit={canAudit}
      />

      {/* View All Roles Searchable Bottom Sheet */}
      <Modal
        visible={allRolesModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAllRolesModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setAllRolesModalOpen(false)} />
          <View style={styles.allRolesSheet}>
            <View style={styles.allRolesHeader}>
              <Text style={styles.allRolesTitle}>All Foundation Roles ({roles.length})</Text>
              <Pressable onPress={() => setAllRolesModalOpen(false)} style={styles.modalCloseBtn}>
                <IconClose size={18} color="#475569" />
              </Pressable>
            </View>
            <View style={styles.searchInputBox}>
              <IconSearch size={16} color="#64748B" />
              <TextInput
                value={allRolesSearch}
                onChangeText={setAllRolesSearch}
                placeholder="Filter roles by name..."
                placeholderTextColor="#94A3B8"
                style={styles.searchInput}
              />
            </View>
            <ScrollView style={{ maxHeight: 400 }}>
              {filteredModalRoles.map(r => (
                <Pressable
                  key={r.roleRef}
                  onPress={() => {
                    setAllRolesModalOpen(false);
                    handleSelectRoleSafe(r.roleRef);
                  }}
                  style={[
                    styles.modalRoleRow,
                    selectedRole?.roleRef === r.roleRef && styles.modalRoleRowActive
                  ]}
                >
                  <View style={[styles.stripAvatar, { backgroundColor: roleColor(r.colorKey) }]}>
                    <Text style={styles.stripAvatarText}>{r.name.slice(0, 2).toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalRoleName}>{r.name}</Text>
                    <Text style={styles.modalRoleMeta}>
                      {r.active ? "Active" : "Retired"} • {r.assignedCount} assigned •{" "}
                      {r.protected ? "System" : "Custom"}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Help Modal */}
      <Modal visible={helpOpen} transparent animationType="fade" onRequestClose={() => setHelpOpen(false)}>
        <View style={styles.helpBackdrop}>
          <View style={styles.helpCard}>
            <View style={styles.allRolesHeader}>
              <Text style={styles.allRolesTitle}>Roles &amp; Permissions Guide</Text>
              <Pressable onPress={() => setHelpOpen(false)} style={styles.modalCloseBtn}>
                <IconClose size={18} color="#475569" />
              </Pressable>
            </View>
            <Text style={styles.helpBody}>
              • Tap any KPI card to filter roles by status or type.{"\n"}
              • Select any role in the Role Strip to inspect its details and manage permissions.{"\n"}
              • Use tabs 1 (Permission Matrix), 2 (Module Permissions), and 3 (Set Permission) to
              configure access, then save changes.{"\n"}
              • Protected system roles (such as Super Admin) cannot be edited.
            </Text>
          </View>
        </View>
      </Modal>

      {/* Role Details Modal */}
      <Modal
        visible={Boolean(detailsRole)}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setDetailsRole(null)}
      >
        {detailsRole && (
          <ScreenRoleDetails
            role={detailsRole}
            totalActions={totalActionsCount}
            canEdit={canEdit && !saving && !busy}
            canAudit={canAudit}
            onClose={() => setDetailsRole(null)}
            onViewPermissions={role => {
              handleSelectRoleSafe(role.roleRef);
              setDetailsRole(null);
              setActiveTab("permissions");
              setPermissionTab("matrix");
            }}
            onEditRole={role => {
              setDetailsRole(null);
              openEditor("edit", role);
            }}
            onCopyRole={role => {
              setDetailsRole(null);
              openEditor("copy", role);
            }}
            onRetireRole={handleRetireRole}
            canViewAssigned={canViewAssigned}
            assignedUsers={assignedUsers?.roleRef === detailsRole.roleRef ? assignedUsers : null}
            onViewActivity={role => {
              setDetailsRole(null);
              setActiveTab("history");
              void loadHistory(role);
            }}
          />
        )}
      </Modal>

      {/* Create / Edit / Copy Role Wizard Modal */}
      <Modal
        visible={Boolean(editor)}
        animationType="slide"
        transparent={false}
        onRequestClose={() => {
          if (!saving && !editorUncertain) setEditor(null);
        }}
      >
        {editor && (
          <ScreenCreateRoleWizard
            key={`editor-${editor.mode}-${editor.source?.roleRef ?? "new"}`}
            mode={editor.mode}
            sourceRole={editor.source}
            groups={groups}
            saving={saving}
            uncertain={editorUncertain}
            error={error}
            initialName={
              editor.mode === "copy"
                ? `${editor.source?.name ?? ""} copy`
                : editor.source?.name ?? ""
            }
            initialDescription={editor.source?.description ?? ""}
            initialColorKey={editor.source?.colorKey ?? "blue"}
            initialSelectedActions={editor.source?.actionKeys ?? EMPTY_ACTIONS}
            copyCandidates={copyCandidates}
            copySearching={copySearching}
            onSearchCopyCandidates={findCopySources}
            onChooseCopySource={source => {
              if (source) {
                setCopyCandidates(prev =>
                  prev.some(c => c.roleRef === source.roleRef) ? prev : [source, ...prev]
                );
              }
            }}
            onSubmit={handleWizardSubmit}
            onCancel={() => {
              if (!saving && !editorUncertain) setEditor(null);
            }}
          />
        )}
      </Modal>

      {/* Navigation Drawer */}
      {actor && (
        <NavigationDrawer
          visible={isDrawerOpen}
          onClose={() => setIsDrawerOpen(false)}
          displayName={actor.displayName}
          roleName={actor.roleName}
          scope={actor.scope}
          authorizedModules={authorizedModules}
          activeKey="roles"
          onOpenDashboard={() => {
            setIsDrawerOpen(false);
            if (handlers?.openDashboard) {
              handlers.openDashboard();
            } else {
              onExit();
            }
          }}
          onSignOut={() => {
            setIsDrawerOpen(false);
            if (onSignOut) onSignOut();
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: "#F8FAFC"
  },
  commandBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    gap: 8
  },
  commandTitleCol: {
    flex: 1,
    minWidth: 0
  },
  titleWithBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  pageTitle: {
    fontSize: 16.5,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.3,
    flexShrink: 1
  },
  pageSubtitle: {
    fontSize: 11.5,
    color: "#64748B",
    marginTop: 1
  },
  commandActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  adminAvatarPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center"
  },
  adminAvatarText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#FFFFFF"
  },
  createRoleHeaderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    minHeight: 38,
    borderRadius: 10,
    backgroundColor: "#1D4ED8"
  },
  createRoleHeaderText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  mainContent: {
    flex: 1
  },
  overviewScroll: {
    padding: 16,
    gap: 14
  },
  errorBanner: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 10,
    padding: 12
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#991B1B"
  },
  filterCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    gap: 10
  },
  filterHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  filterTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  filterCardTitle: {
    fontSize: 14.5,
    fontWeight: "800",
    color: "#0F172A"
  },
  clearLinkBtn: {
    paddingVertical: 4,
    paddingHorizontal: 6
  },
  clearLinkText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#2563EB"
  },
  searchInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  searchInputBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    paddingHorizontal: 10,
    minHeight: 46
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: "#0F172A"
  },
  searchSubmitBtn: {
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "#1D4ED8",
    alignItems: "center",
    justifyContent: "center"
  },
  searchSubmitText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  segmentedRow: {
    flexDirection: "row",
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    padding: 3,
    gap: 4
  },
  segmentPill: {
    flex: 1,
    minHeight: 38,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center"
  },
  segmentPillActive: {
    backgroundColor: "#1D4ED8"
  },
  segmentPillText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#475569"
  },
  segmentPillTextActive: {
    color: "#FFFFFF",
    fontWeight: "700"
  },
  filterActionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  secondaryActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  secondaryActionText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#334155"
  },
  moreFiltersBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 8
  },
  moreFilterLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.5
  },
  typeChipsRow: {
    flexDirection: "row",
    gap: 8
  },
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1"
  },
  typeChipActive: {
    backgroundColor: "#EFF6FF",
    borderColor: "#2563EB"
  },
  typeChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569"
  },
  typeChipTextActive: {
    color: "#1D4ED8",
    fontWeight: "700"
  },
  dateInput: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 42,
    fontSize: 13,
    color: "#0F172A"
  },
  roleStripSection: {
    gap: 8
  },
  roleStripHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  roleStripTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A"
  },
  viewAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: "#EFF6FF"
  },
  viewAllBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1D4ED8"
  },
  roleStripScroll: {
    gap: 10,
    paddingVertical: 2
  },
  stripCard: {
    width: 168,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    gap: 6
  },
  stripCardSelected: {
    borderColor: "#2563EB",
    borderWidth: 1.5,
    backgroundColor: "#F8FAFF"
  },
  stripTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  stripAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center"
  },
  stripAvatarText: {
    fontSize: 12.5,
    fontWeight: "800",
    color: "#FFFFFF"
  },
  stripTypePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8
  },
  pillSystem: {
    backgroundColor: "#E0F2FE"
  },
  pillCustom: {
    backgroundColor: "#EFF6FF"
  },
  stripTypeText: {
    fontSize: 10.5,
    fontWeight: "700"
  },
  textSystem: {
    color: "#0369A1"
  },
  textCustom: {
    color: "#1D4ED8"
  },
  stripName: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0F172A"
  },
  stripMeta: {
    fontSize: 11.5,
    color: "#64748B"
  },
  detailsSummaryCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    gap: 10
  },
  detailsSummaryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10
  },
  detailsHeaderLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0
  },
  detailsAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center"
  },
  detailsAvatarText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#FFFFFF"
  },
  detailsRoleName: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A"
  },
  detailsPillsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 3
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10
  },
  statusActive: {
    backgroundColor: "#DCFCE7"
  },
  statusRetired: {
    backgroundColor: "#FEE2E2"
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700"
  },
  statusTextActive: {
    color: "#166534"
  },
  statusTextRetired: {
    color: "#991B1B"
  },
  detailsBody: {
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    paddingTop: 10,
    gap: 6
  },
  detailsMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10
  },
  detailsMetaKey: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B"
  },
  detailsMetaVal: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#0F172A",
    flexShrink: 1,
    textAlign: "right"
  },
  detailsBtnRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6
  },
  detailsActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: 9,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  detailsActionDanger: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA"
  },
  detailsActionText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0F172A"
  },
  permissionManagerCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    gap: 10
  },
  pmHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10
  },
  pmTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A"
  },
  pmSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2
  },
  protectedBadge: {
    backgroundColor: "#E0F2FE",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8
  },
  protectedBadgeText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#0369A1"
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end"
  },
  allRolesSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    gap: 12
  },
  allRolesHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  allRolesTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A"
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center"
  },
  modalRoleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderRadius: 12,
    minHeight: 54
  },
  modalRoleRowActive: {
    backgroundColor: "#EFF6FF"
  },
  modalRoleName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A"
  },
  modalRoleMeta: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2
  },
  helpBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    padding: 20
  },
  helpCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 18,
    gap: 12
  },
  helpBody: {
    fontSize: 13.5,
    color: "#334155",
    lineHeight: 22
  }
});
