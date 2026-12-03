import React, { useCallback, useEffect, useRef, useState, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  BackHandler,
  Modal,
  ActivityIndicator,
  RefreshControl,
  Platform,
  Alert
} from "react-native";
import * as Crypto from "expo-crypto";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { CG01AccountList, CG01AccountView, CG01SessionView } from "@careganga/api-contracts";
import { identityRequest } from "./http-client";
import { AuthenticatedScreenHeader } from "../dashboard/authenticated-screen-header";
import {
  AuthenticatedBottomNavigation,
  useBottomNavPadding,
  type AuthenticatedBottomNavItem
} from "../dashboard/authenticated-bottom-navigation";
import { NavigationDrawer } from "../dashboard/navigation-drawer";
import { getAuthorizedModules, type ModuleActionHandlers } from "../dashboard/dashboard-modules";

import {
  accountStatusLabel,
  auditOutcomeLabel,
  directoryCsvCell,
  formatDisplayDateTime,
  formatEmployeeId,
  getInitials,
  type RoleOption,
  type UserNotice,
  type UserTab,
  type ViewDensity,
  type KpiFilterKey
} from "./users-management/users-management-types";
import {
  IconUsers,
  IconPlus,
  IconClock,
  IconRefreshCw,
  IconChevronLeft,
  IconChevronRight,
  IconVerifiedBadge,
  IconHelpCircle,
  IconList,
  IconGrid,
  IconCheck,
  IconX
} from "./users-management/users-management-icons";
import {
  StatsCardsSkeleton,
  UserCardsSkeleton
} from "./users-management/users-management-skeletons";
import { UsersSummaryStats } from "./users-management/users-management-stats";
import { UsersSearchFilter } from "./users-management/users-management-search-filter";
import { UserCardItem } from "./users-management/user-card-item";
import { ScreenUserDetails } from "./users-management/screen-user-details";
import { EditProfileModal } from "./users-management/edit-profile-modal";
import { AssignRoleModal } from "./users-management/assign-role-modal";
import { DeleteConfirmationModal } from "./users-management/delete-confirmation-modal";
import { ScreenAddStaffModal } from "./users-management/screen-add-staff-modal";

export interface AccountsScreenProps {
  token: string;
  onExit: () => void;
  onExpired: () => void;
  createOnly?: boolean;
  actor?: CG01SessionView | null;
  roleActions?: string[];
  handlers?: ModuleActionHandlers;
  onSignOut?: () => void;
}

type AuditEventItem = {
  eventRef: string;
  occurredAt: string;
  actionLabel: string;
  outcome: string;
  actorDisplay?: string;
};

async function call(token: string, path: string, method = "GET", body?: object): Promise<unknown> {
  let response: Response;
  try {
    response = await identityRequest("/api/access/" + path, {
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
  if (!response.ok) {
    if (response.status === 401) throw new Error("SESSION_EXPIRED");
    if (response.status === 403) throw new Error("PERMISSION_DENIED");
    if (response.status === 409) throw new Error("CONFLICT");
    if (response.status === 429) throw new Error("RETRY_LATER");
    throw new Error(method === "GET" ? "UNAVAILABLE" : "UNKNOWN");
  }
  try {
    return (await response.json()) as unknown;
  } catch {
    throw new Error(method === "GET" ? "UNAVAILABLE" : "UNKNOWN");
  }
}

export function AccountsScreen({
  token,
  onExit,
  onExpired,
  createOnly = false,
  actor,
  roleActions = [],
  handlers,
  onSignOut
}: AccountsScreenProps) {
  const bottomPadding = useBottomNavPadding(24);

  // App Shell Navigation
  const [activeNavTab, setActiveNavTab] = useState<UserTab>(createOnly ? "create" : "users");
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // Directory Data States
  const [list, setList] = useState<CG01AccountList | null>(null);
  const [actions, setActions] = useState<string[]>(roleActions);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [history, setHistory] = useState<AuditEventItem[] | null>(null);
  const [userAuditHistory, setUserAuditHistory] = useState<AuditEventItem[] | null>(null);

  // Filters, View Density & Pagination State
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [activeKpi, setActiveKpi] = useState<KpiFilterKey>("all");
  const appliedRole = useRef("all");
  const [offset, setOffset] = useState(0);
  const [pageSize, setPageSize] = useState<10 | 20 | 50>(10);
  const [density, setDensity] = useState<ViewDensity>("comfortable");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<UserNotice | null>(null);
  const [unknown, setUnknown] = useState(false);

  // Multi-select State
  const [selectedRefs, setSelectedRefs] = useState<Set<string>>(() => new Set());

  // Active Modals and Selections
  const [selectedUser, setSelectedUser] = useState<CG01AccountView | null>(null);
  const [editUser, setEditUser] = useState<CG01AccountView | null>(null);
  const [assignRoleUser, setAssignRoleUser] = useState<CG01AccountView | null>(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<CG01AccountView | null>(null);
  const [isAddStaffOpen, setIsAddStaffOpen] = useState(createOnly);

  // Edit / Form helper values
  const [selectedRoleRef, setSelectedRoleRef] = useState("");
  const [editStatus, setEditStatus] = useState<"ACTIVE" | "SUSPENDED" | "DEACTIVATED">("ACTIVE");

  // Generations for race-condition prevention
  const listGeneration = useRef(0);
  const optionsGeneration = useRef(0);
  const historyGeneration = useRef(0);
  const userHistoryGeneration = useRef(0);

  // Effective Permissions
  const canCreate = actions.includes("accounts.create") && actions.includes("roles.assign");
  const canAssign = actions.includes("roles.assign");
  const canStatus = actions.includes("accounts.status.manage");
  const canAudit = actions.includes("access.audit.view");
  const canViewNotifications = actions.includes("communications.notifications.view");

  const deny = useCallback(
    (kind: string) => {
      ++listGeneration.current;
      ++optionsGeneration.current;
      ++historyGeneration.current;
      ++userHistoryGeneration.current;
      setList(null);
      setActions([]);
      setRoles([]);
      setSelectedUser(null);
      setEditUser(null);
      setAssignRoleUser(null);
      setDeleteConfirmUser(null);
      setBusy(false);
      setHistory(null);
      setUserAuditHistory(null);
      setSelectedRefs(new Set());
      setNotice({
        kind: "error",
        text: "Your account access cannot be verified. Restricted information was cleared."
      });
      if (kind === "SESSION_EXPIRED") onExpired();
    },
    [onExpired]
  );

  // Load account directory
  const load = useCallback(
    async (
      q = "",
      skip = 0,
      statusFilter = "all",
      selectedRoleFilter = appliedRole.current,
      limitOverride = pageSize
    ) => {
      const generation = ++listGeneration.current;
      setLoading(true);
      setNotice(null);
      try {
        if (createOnly) {
          const access = (await call(token, "effective")) as { actions?: { key: string }[] };
          if (generation !== listGeneration.current) return false;
          if (
            !access ||
            !Array.isArray(access.actions) ||
            !access.actions.every(a => a && typeof a.key === "string")
          ) {
            throw new Error("UNAVAILABLE");
          }
          const keys = access.actions.map(a => a.key);
          if (!keys.includes("accounts.create") || !keys.includes("roles.assign")) {
            throw new Error("PERMISSION_DENIED");
          }
          setList(null);
          setActions(keys);
          return true;
        }

        const params = new URLSearchParams({
          search: q.trim(),
          limit: String(limitOverride),
          offset: String(skip),
          status: statusFilter,
          ...(selectedRoleFilter !== "all" ? { roleRef: selectedRoleFilter } : {})
        });
        const [listData, access] = await Promise.all([
          call(token, "accounts?" + params.toString()),
          call(token, "effective")
        ]);
        if (
          !listData ||
          typeof listData !== "object" ||
          !("accounts" in listData) ||
          !Array.isArray(listData.accounts) ||
          !("summary" in listData)
        ) {
          throw new Error("UNAVAILABLE");
        }
        if (
          !access ||
          typeof access !== "object" ||
          !("actions" in access) ||
          !Array.isArray(access.actions) ||
          !access.actions.every(a => a && typeof a.key === "string") ||
          !access.actions.some(a => a.key === "accounts.view")
        ) {
          throw new Error("UNAVAILABLE");
        }
        if (generation !== listGeneration.current) return false;

        const typedList = listData as CG01AccountList;
        setList(typedList);
        setActions(access.actions.map((a: { key: string }) => a.key));
        setOffset(skip);
        setFilter(statusFilter);
        appliedRole.current = selectedRoleFilter;
        setRoleFilter(selectedRoleFilter);
        setSelectedRefs(new Set());
        setSelectedUser(prev =>
          prev ? typedList.accounts.find(x => x.accountRef === prev.accountRef) ?? null : null
        );
        return true;
      } catch (e) {
        if (generation !== listGeneration.current) return false;
        if (e instanceof Error && (e.message === "SESSION_EXPIRED" || e.message === "PERMISSION_DENIED")) {
          deny(e.message);
        } else {
          deny("UNAVAILABLE");
        }
        return false;
      } finally {
        if (generation === listGeneration.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [token, deny, createOnly, pageSize]
  );

  useEffect(() => {
    void load("", 0, "all", "all", pageSize);
    return () => {
      ++listGeneration.current;
    };
  }, [load, pageSize]);

  // Search roles from backend
  const searchRoles = useCallback(
    async (q = "", create = false) => {
      const generation = ++optionsGeneration.current;
      setRolesLoading(true);
      try {
        const query = new URLSearchParams({
          search: q,
          ...(create ? { purpose: "create-account" } : {})
        });
        const result = (await call(token, "roles/options?" + query.toString())) as {
          options: RoleOption[];
        };
        if (generation !== optionsGeneration.current) return;
        if (!Array.isArray(result.options)) throw new Error("UNAVAILABLE");
        const filtered = result.options.filter(
          x => !x.context || x.context.toLowerCase() === "foundation"
        );
        const unique = Array.from(new Map(filtered.map(r => [r.value, r])).values());
        setRoles(unique);
      } catch (e) {
        if (generation !== optionsGeneration.current) return;
        setRoles([]);
        if (e instanceof Error && (e.message === "SESSION_EXPIRED" || e.message === "PERMISSION_DENIED")) {
          deny(e.message);
        } else {
          setNotice({ kind: "error", text: "Eligible roles are temporarily unavailable." });
        }
      } finally {
        if (generation === optionsGeneration.current) setRolesLoading(false);
      }
    },
    [token, deny]
  );

  useEffect(() => {
    if (createOnly) void searchRoles("", true);
  }, [createOnly, searchRoles]);

  // Load global audit history
  const loadHistory = useCallback(async () => {
    const generation = ++historyGeneration.current;
    try {
      const params = new URLSearchParams({ limit: "30" });
      const result = (await call(token, "audit?" + params.toString())) as {
        events: AuditEventItem[];
      };
      if (generation !== historyGeneration.current) return;
      if (!Array.isArray(result.events)) throw new Error("UNAVAILABLE");
      setHistory(result.events);
    } catch (e) {
      if (generation !== historyGeneration.current) return;
      if (e instanceof Error && (e.message === "SESSION_EXPIRED" || e.message === "PERMISSION_DENIED")) {
        deny(e.message);
      } else {
        setNotice({ kind: "error", text: "Security history could not be verified." });
      }
    }
  }, [token, deny]);

  // Load per-user audit history (isolated from global history tab)
  const loadUserHistory = useCallback(
    async (targetRef: string) => {
      const generation = ++userHistoryGeneration.current;
      try {
        const params = new URLSearchParams({ limit: "30", targetRef });
        const result = (await call(token, "audit?" + params.toString())) as {
          events: AuditEventItem[];
        };
        if (generation !== userHistoryGeneration.current) return;
        if (!Array.isArray(result.events)) throw new Error("UNAVAILABLE");
        setUserAuditHistory(result.events);
      } catch (e) {
        if (generation !== userHistoryGeneration.current) return;
        if (e instanceof Error && (e.message === "SESSION_EXPIRED" || e.message === "PERMISSION_DENIED")) {
          deny(e.message);
        } else {
          setUserAuditHistory([]);
        }
      }
    },
    [token, deny]
  );

  // Hardware Back Handler
  useEffect(() => {
    const onBackPress = () => {
      if (helpOpen) {
        setHelpOpen(false);
        return true;
      }
      if (isDrawerOpen) {
        setIsDrawerOpen(false);
        return true;
      }
      if (deleteConfirmUser) {
        setDeleteConfirmUser(null);
        return true;
      }
      if (assignRoleUser) {
        setAssignRoleUser(null);
        return true;
      }
      if (editUser) {
        setEditUser(null);
        return true;
      }
      if (isAddStaffOpen) {
        if (createOnly) {
          onExit();
          return true;
        }
        setIsAddStaffOpen(false);
        return true;
      }
      if (selectedUser) {
        setSelectedUser(null);
        setUserAuditHistory(null);
        return true;
      }
      if (activeNavTab !== "users") {
        setActiveNavTab("users");
        return true;
      }
      onExit();
      return true;
    };

    const sub = BackHandler.addEventListener("hardwareBackPress", onBackPress);
    return () => sub.remove();
  }, [
    helpOpen,
    isDrawerOpen,
    deleteConfirmUser,
    assignRoleUser,
    editUser,
    isAddStaffOpen,
    selectedUser,
    activeNavTab,
    createOnly,
    onExit
  ]);

  // KPI Tap-to-Filter handler
  const handleSelectKpi = (kpi: KpiFilterKey) => {
    setActiveKpi(kpi);
    if (kpi === "all") {
      void load(search, 0, "all", roleFilter);
    } else if (kpi === "ACTIVE" || kpi === "SUSPENDED" || kpi === "DEACTIVATED") {
      void load(search, 0, kpi, roleFilter);
    } else {
      // ASSIGNED or NEW_THIS_MONTH: reset status filter to "all" so matching accounts are visible
      if (filter !== "all") {
        void load(search, 0, "all", roleFilter);
      }
    }
  };

  // Reset all search & filters
  const handleResetAll = () => {
    setSearch("");
    setActiveKpi("all");
    void load("", 0, "all", "all");
  };

  // Export CSV (matches Web's CareGanga_Staff_Accounts_YYYY-MM-DD.csv)
  const handleExportCsv = async () => {
    if (exporting || loading) return;
    setExporting(true);
    setNotice(null);
    try {
      const allRows: CG01AccountView[] = [];
      let pageOffset = 0;
      let expectedTotal: number | null = null;
      while (pageOffset < 10050) {
        const params = new URLSearchParams({
          search: search.trim(),
          status: filter,
          offset: String(pageOffset),
          limit: "50",
          ...(roleFilter !== "all" ? { roleRef: roleFilter } : {})
        });
        const page = (await call(token, "accounts?" + params.toString())) as CG01AccountList;
        if (expectedTotal === null) expectedTotal = page.total;
        else if (page.total !== expectedTotal) throw new Error("CONFLICT");
        if (!page.accounts.length) break;
        allRows.push(...page.accounts);
        pageOffset += page.accounts.length;
        if (allRows.length >= page.total) break;
      }

      const header = [
        "Employee ID",
        "Full Name",
        "Email",
        "Phone",
        "Role",
        "Status",
        "Account registered",
        "Role assigned"
      ]
        .map(directoryCsvCell)
        .join(",");

      const lines = allRows.map(row =>
        [
          formatEmployeeId(row),
          row.displayName,
          row.email || "",
          row.phone || "",
          row.roleName || "Unassigned",
          accountStatusLabel(row.status),
          formatDisplayDateTime(row.createdAt),
          formatDisplayDateTime(row.assignedAt)
        ]
          .map(directoryCsvCell)
          .join(",")
      );

      const csvContent = [header, ...lines].join("\n");
      const dateStr = new Date().toISOString().slice(0, 10);
      const filename = `CareGanga_Staff_Accounts_${dateStr}.csv`;

      if (Platform.OS === "web" && typeof document !== "undefined") {
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
      } else {
        const csvFile = new File(Paths.cache, filename);
        csvFile.write(csvContent);
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(csvFile.uri, { mimeType: "text/csv", dialogTitle: filename });
        }
      }
      setNotice({ kind: "success", text: `Exported ${allRows.length} staff accounts to CSV.` });
    } catch {
      setNotice({ kind: "error", text: "Could not export staff directory CSV." });
    } finally {
      setExporting(false);
    }
  };

  // Action: Open User Details
  const handleViewDetails = (account: CG01AccountView) => {
    setUserAuditHistory(null);
    setSelectedUser(account);
    if (canAudit) {
      void loadUserHistory(account.accountRef);
    }
  };

  // Action: Open Edit Profile Modal
  const handleOpenEdit = (account: CG01AccountView) => {
    setEditUser(account);
    setSelectedRoleRef(account.roleRef ?? "");
    setEditStatus(account.status);
    setNotice(null);
    if (canAssign) void searchRoles("");
  };

  // Action: Open Assign Role Modal
  const handleOpenAssignRole = (account: CG01AccountView) => {
    setAssignRoleUser(account);
    setSelectedRoleRef(account.roleRef ?? "");
    setNotice(null);
    if (canAssign) void searchRoles("");
  };

  // Action: Save Profile Changes
  const handleSaveProfile = async () => {
    if (!editUser || busy || unknown || editUser.roleProtected || editUser.status === "DEACTIVATED") return;
    const roleChanged = canAssign && Boolean(selectedRoleRef) && selectedRoleRef !== editUser.roleRef;
    const statusChanged = canStatus && editStatus !== editUser.status;
    if (roleChanged && statusChanged) {
      setNotice({ kind: "error", text: "Save the role and account status separately." });
      return;
    }
    if (!roleChanged && !statusChanged) {
      setEditUser(null);
      return;
    }
    setBusy(true);
    setNotice(null);
    const requestKey = Crypto.randomUUID();
    try {
      const root = "accounts/" + editUser.accountRef;
      if (roleChanged) {
        await call(token, root + "/role", "PUT", {
          roleRef: selectedRoleRef,
          expectedRevision: editUser.revision,
          requestKey
        });
      }
      if (statusChanged) {
        await call(token, root + "/status", "PATCH", {
          status: editStatus,
          expectedRevision: editUser.revision,
          requestKey
        });
      }
      setEditUser(null);
      setNotice({ kind: "success", text: "Profile changes saved successfully." });
      await load(search, offset, filter);
    } catch (e) {
      const reason = e instanceof Error ? e.message : "UNAVAILABLE";
      if (reason === "SESSION_EXPIRED" || reason === "PERMISSION_DENIED") deny(reason);
      else if (reason === "CONFLICT") {
        setNotice({ kind: "error", text: "The account changed elsewhere. Refresh before saving." });
      } else if (reason === "UNKNOWN") {
        setUnknown(true);
        setNotice({ kind: "uncertain", text: "The result could not be confirmed. Refresh before retrying." });
      } else {
        setNotice({ kind: "error", text: "Profile update could not be confirmed." });
      }
    } finally {
      setBusy(false);
    }
  };

  // Action: Confirm Role Assignment
  const handleConfirmRoleAssignment = async () => {
    if (
      !assignRoleUser ||
      !selectedRoleRef ||
      busy ||
      unknown ||
      !canAssign ||
      assignRoleUser.roleProtected ||
      assignRoleUser.status === "DEACTIVATED"
    )
      return;
    setBusy(true);
    setNotice(null);
    const requestKey = Crypto.randomUUID();
    try {
      const root = "accounts/" + assignRoleUser.accountRef;
      await call(token, root + "/role", "PUT", {
        roleRef: selectedRoleRef,
        expectedRevision: assignRoleUser.revision,
        requestKey
      });
      setAssignRoleUser(null);
      setNotice({ kind: "success", text: "Role assigned successfully." });
      await load(search, offset, filter);
    } catch (e) {
      const reason = e instanceof Error ? e.message : "UNAVAILABLE";
      if (reason === "SESSION_EXPIRED" || reason === "PERMISSION_DENIED") deny(reason);
      else if (reason === "CONFLICT") {
        setNotice({ kind: "error", text: "The account changed elsewhere. Refresh before saving." });
      } else {
        setNotice({ kind: "error", text: "Role assignment could not be confirmed." });
      }
    } finally {
      setBusy(false);
    }
  };

  // Action: Quick Status Change (Suspend / Reactivate)
  const handleStatusChange = async (
    account: CG01AccountView,
    newStatus: "ACTIVE" | "SUSPENDED" | "DEACTIVATED"
  ) => {
    if (
      !canStatus ||
      account.roleProtected ||
      account.status === "DEACTIVATED" ||
      account.status === newStatus ||
      busy ||
      unknown
    )
      return;
    if (newStatus === "DEACTIVATED") {
      setDeleteConfirmUser(account);
      return;
    }
    setBusy(true);
    setNotice(null);
    const requestKey = Crypto.randomUUID();
    try {
      const root = "accounts/" + account.accountRef;
      await call(token, root + "/status", "PATCH", {
        status: newStatus,
        expectedRevision: account.revision,
        requestKey
      });
      setNotice({
        kind: "success",
        text: `Account status updated to ${accountStatusLabel(newStatus)}.`
      });
      await load(search, offset, filter);
    } catch (e) {
      const reason = e instanceof Error ? e.message : "UNAVAILABLE";
      if (reason === "SESSION_EXPIRED" || reason === "PERMISSION_DENIED") deny(reason);
      else if (reason === "CONFLICT") {
        setNotice({ kind: "error", text: "The account changed elsewhere. Refresh before saving." });
      } else {
        setNotice({ kind: "error", text: "Status change could not be confirmed." });
      }
    } finally {
      setBusy(false);
    }
  };

  // Action: Bulk Status Update for Selected Accounts
  const handleBulkStatus = (targetStatus: "ACTIVE" | "SUSPENDED") => {
    if (!canStatus || busy || unknown || selectedRefs.size === 0) return;
    const eligible = accounts.filter(
      a =>
        selectedRefs.has(a.accountRef) &&
        !a.roleProtected &&
        a.status !== "DEACTIVATED" &&
        a.status !== targetStatus
    );
    if (eligible.length === 0) {
      setNotice({
        kind: "error",
        text: "No eligible non-protected accounts selected for this status change."
      });
      return;
    }
    const label = targetStatus === "ACTIVE" ? "Reactivate" : "Suspend";
    Alert.alert(
      `${label} ${eligible.length} Account(s)?`,
      `This will update ${eligible.length} selected staff account(s) to ${accountStatusLabel(targetStatus)}.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: label,
          style: targetStatus === "SUSPENDED" ? "destructive" : "default",
          onPress: async () => {
            setBusy(true);
            setNotice(null);
            let updated = 0;
            for (const acc of eligible) {
              try {
                await call(token, `accounts/${acc.accountRef}/status`, "PATCH", {
                  status: targetStatus,
                  expectedRevision: acc.revision,
                  requestKey: Crypto.randomUUID()
                });
                updated += 1;
              } catch {
                // Continue remaining eligible accounts
              }
            }
            setSelectedRefs(new Set());
            setBusy(false);
            setNotice({
              kind: updated > 0 ? "success" : "error",
              text:
                updated > 0
                  ? `Updated ${updated} of ${eligible.length} account(s) to ${accountStatusLabel(targetStatus)}.`
                  : "Bulk status update could not be completed."
            });
            await load(search, offset, filter);
          }
        }
      ]
    );
  };

  // Action: Deactivate Account
  const handleConfirmDeactivation = async () => {
    if (
      !deleteConfirmUser ||
      busy ||
      unknown ||
      !canStatus ||
      deleteConfirmUser.roleProtected ||
      deleteConfirmUser.status === "DEACTIVATED"
    )
      return;
    setBusy(true);
    setNotice(null);
    const requestKey = Crypto.randomUUID();
    try {
      const root = "accounts/" + deleteConfirmUser.accountRef;
      await call(token, root + "/status", "PATCH", {
        status: "DEACTIVATED",
        expectedRevision: deleteConfirmUser.revision,
        requestKey
      });
      setDeleteConfirmUser(null);
      if (selectedUser?.accountRef === deleteConfirmUser.accountRef) {
        setSelectedUser(null);
        setUserAuditHistory(null);
      }
      setNotice({ kind: "success", text: "User account deactivated." });
      await load(search, offset, filter);
    } catch (e) {
      const reason = e instanceof Error ? e.message : "UNAVAILABLE";
      if (reason === "SESSION_EXPIRED" || reason === "PERMISSION_DENIED") deny(reason);
      else if (reason === "CONFLICT") {
        setNotice({ kind: "error", text: "The account changed elsewhere. Refresh before saving." });
      } else {
        setNotice({ kind: "error", text: "Account deactivation could not be confirmed." });
      }
    } finally {
      setBusy(false);
    }
  };

  // Action: Add Staff Submission
  const handleAddStaffSubmit = async (data: {
    fullName: string;
    phone: string;
    email?: string;
    password: string;
    roleRef: string;
    currentPassword?: string;
  }) => {
    if (busy || unknown) return;
    setBusy(true);
    setNotice(null);
    const requestKey = Crypto.randomUUID();
    try {
      await call(token, "accounts", "POST", {
        displayName: data.fullName,
        email: data.email,
        mobile: data.phone,
        password: data.password,
        roleRef: data.roleRef,
        ...(data.currentPassword ? { currentPassword: data.currentPassword } : {}),
        requestKey
      });
      setIsAddStaffOpen(false);
      if (activeNavTab === "create" && !createOnly) setActiveNavTab("users");
      setNotice({ kind: "success", text: "Staff account created and active." });
      await load(search, 0, filter);
    } catch (e) {
      const reason = e instanceof Error ? e.message : "UNAVAILABLE";
      if (reason === "SESSION_EXPIRED" || (reason === "PERMISSION_DENIED" && !data.currentPassword)) deny(reason);
      else if (reason === "PERMISSION_DENIED") {
        setNotice({
          kind: "error",
          text: "Verify your current Super Admin password and permission before creating a protected account."
        });
      } else if (reason === "UNKNOWN") {
        setUnknown(true);
        setNotice({
          kind: "uncertain",
          text: "Account creation result is uncertain. Refresh the directory before retrying."
        });
      } else if (reason === "CONFLICT") {
        setNotice({ kind: "error", text: "This mobile or email is already registered." });
      } else {
        setNotice({ kind: "error", text: "The account could not be created." });
      }
    } finally {
      setBusy(false);
    }
  };

  // Authorized drawer modules
  const authorizedModules = useMemo(() => {
    if (actor && handlers) {
      return getAuthorizedModules(actions, actor, handlers);
    }
    return [];
  }, [actions, actor, handlers]);

  // Custom Bottom Navigation Tabs
  const bottomTabs: AuthenticatedBottomNavItem[] = useMemo(() => {
    const items: AuthenticatedBottomNavItem[] = [
      {
        id: "users",
        label: "Staff Directory",
        icon: color => <IconUsers size={21} color={color} />
      }
    ];
    if (canCreate) {
      items.push({
        id: "create",
        label: "Add Staff",
        icon: color => <IconPlus size={21} color={color} />
      });
    }
    if (canAudit) {
      items.push({
        id: "history",
        label: "Security Audit",
        icon: color => <IconClock size={21} color={color} />
      });
    }
    return items;
  }, [canCreate, canAudit]);

  // Apply client-side KPI slice when ASSIGNED or NEW_THIS_MONTH is selected
  const rawAccounts = useMemo(() => list?.accounts ?? [], [list]);
  const accounts = useMemo(() => {
    if (activeKpi === "ASSIGNED") {
      return rawAccounts.filter(a => Boolean(a.roleRef));
    }
    if (activeKpi === "NEW_THIS_MONTH") {
      const now = new Date();
      return rawAccounts.filter(a => {
        if (!a.createdAt) return false;
        const d = new Date(a.createdAt);
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
      });
    }
    return rawAccounts;
  }, [rawAccounts, activeKpi]);

  // Selection helpers
  const allOnPageSelected =
    accounts.length > 0 && accounts.every(a => selectedRefs.has(a.accountRef));

  const toggleSelectAccount = (accountRef: string) => {
    setSelectedRefs(prev => {
      const next = new Set(prev);
      if (next.has(accountRef)) next.delete(accountRef);
      else next.add(accountRef);
      return next;
    });
  };

  const toggleSelectAllOnPage = () => {
    setSelectedRefs(prev => {
      if (allOnPageSelected) return new Set();
      const next = new Set(prev);
      accounts.forEach(a => next.add(a.accountRef));
      return next;
    });
  };

  const cycleDensity = () => {
    setDensity(prev => (prev === "comfortable" ? "compact" : prev === "compact" ? "card" : "comfortable"));
  };

  const densityLabel =
    density === "comfortable" ? "Comfortable" : density === "compact" ? "Compact" : "Card View";

  // Pagination details
  const total = list?.total ?? 0;
  const startItem = total > 0 ? offset + 1 : 0;
  const endItem = Math.min(offset + pageSize, total);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.floor(offset / pageSize) + 1;

  return (
    <View style={styles.rootContainer}>
      {/* Reusable Dark Navy App Header */}
      <AuthenticatedScreenHeader
        variant="standard"
        title="Users Management"
        hasNotifications={canViewNotifications}
        onOpenDrawer={() => setIsDrawerOpen(true)}
        onOpenNotifications={() => handlers?.openNotifications?.()}
      />

      {/* Sticky Command Center Page Header */}
      <View style={styles.commandBar}>
        <View style={styles.commandTitleCol}>
          <View style={styles.titleWithBadge}>
            <Text accessibilityRole="header" style={styles.pageTitle} numberOfLines={1}>
              Users Management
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
            accessibilityLabel="Users Management Help"
            onPress={() => setHelpOpen(true)}
            style={styles.headerIconBtn}
          >
            <IconHelpCircle size={18} color="#475569" />
          </Pressable>

          <View style={styles.adminAvatarPill}>
            <Text style={styles.adminAvatarText}>{getInitials(actor?.displayName ?? "Admin")}</Text>
          </View>

          {canCreate && !createOnly && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add new staff account"
              onPress={() => {
                void searchRoles("", true);
                setIsAddStaffOpen(true);
              }}
              style={styles.addPrimaryBtn}
            >
              <IconPlus size={15} color="#FFFFFF" />
              <Text style={styles.addPrimaryBtnText}>Add</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Main Scrollable Content */}
      <ScrollView
        contentContainerStyle={[styles.mainScroll, { paddingBottom: bottomPadding }]}
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={activeNavTab === "users" ? [1] : undefined}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load(search, offset, filter, roleFilter);
            }}
            colors={["#1D4ED8"]}
            tintColor="#1D4ED8"
          />
        }
      >
        {/* Notice Banner */}
        <View>
          {notice && (
            <View
              style={[
                styles.noticeBanner,
                notice.kind === "success"
                  ? styles.noticeBannerSuccess
                  : notice.kind === "uncertain"
                  ? styles.noticeBannerUncertain
                  : styles.noticeBannerError
              ]}
            >
              <Text
                style={[
                  styles.noticeBannerText,
                  notice.kind === "success"
                    ? styles.noticeBannerTextSuccess
                    : notice.kind === "uncertain"
                    ? styles.noticeBannerTextUncertain
                    : styles.noticeBannerTextError
                ]}
              >
                {notice.text}
              </Text>
            </View>
          )}
        </View>

        {/* TAB 1: USERS DIRECTORY VIEW */}
        {activeNavTab === "users" && (
          <View style={styles.stickySearchContainer}>
            <UsersSearchFilter
              search={search}
              onSearchChange={setSearch}
              onSubmitSearch={keyword => void load(keyword, 0, filter, roleFilter)}
              filter={filter}
              roleFilter={roleFilter}
              roles={list?.filterRoles ?? []}
              rolesTruncated={list?.filterRolesTruncated === true}
              activeKpi={activeKpi}
              onClearKpi={() => handleSelectKpi("all")}
              onFilterChange={(newStatus, newRole) => {
                if (newStatus === "ACTIVE" || newStatus === "SUSPENDED" || newStatus === "DEACTIVATED") {
                  setActiveKpi(newStatus);
                } else {
                  setActiveKpi("all");
                }
                void load(search, 0, newStatus, newRole);
              }}
              onResetAll={handleResetAll}
              onExportCsv={() => void handleExportCsv()}
              exporting={exporting}
              loading={loading}
            />
          </View>
        )}

        {activeNavTab === "users" && (
          <>
            {/* 6 KPI Summary Cards (2x3 Grid with Tap-to-Filter) */}
            {loading && !list ? (
              <StatsCardsSkeleton />
            ) : (
              <UsersSummaryStats
                summary={list?.summary}
                loading={loading}
                activeKpi={activeKpi}
                onSelectKpi={handleSelectKpi}
              />
            )}

            {/* Staff Account List Section Header & Controls */}
            <View style={styles.listHeaderCard}>
              <View style={styles.listTitleRow}>
                <View style={styles.listTitleLeft}>
                  <Text style={styles.listSectionTitle}>Staff Account List</Text>
                  <View style={styles.totalCountBadge}>
                    <Text style={styles.totalCountText}>{total}</Text>
                  </View>
                </View>

                <View style={styles.listControlsRight}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Switch view density, currently ${densityLabel}`}
                    onPress={cycleDensity}
                    style={styles.densityBtn}
                  >
                    {density === "card" ? (
                      <IconGrid size={14} color="#475569" />
                    ) : (
                      <IconList size={14} color="#475569" />
                    )}
                    <Text style={styles.densityBtnText}>{densityLabel}</Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Refresh directory"
                    onPress={() => void load(search, offset, filter, roleFilter)}
                    disabled={loading || busy}
                    style={styles.refreshBtn}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color="#2563EB" />
                    ) : (
                      <IconRefreshCw size={15} color="#475569" />
                    )}
                  </Pressable>
                </View>
              </View>

              <View style={styles.listSubRow}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: allOnPageSelected }}
                  onPress={toggleSelectAllOnPage}
                  style={styles.selectAllBtn}
                >
                  <View style={[styles.checkboxBox, allOnPageSelected && styles.checkboxBoxChecked]}>
                    {allOnPageSelected && <IconCheck size={11} color="#FFFFFF" />}
                  </View>
                  <Text style={styles.entriesInfo}>
                    Showing {startItem} to {endItem} of {total} entries
                  </Text>
                </Pressable>
              </View>

              {/* Multi-Select Bulk Actions Bar */}
              {selectedRefs.size > 0 && (
                <View style={styles.bulkBar}>
                  <Text style={styles.bulkCountText}>{selectedRefs.size} selected</Text>
                  <View style={styles.bulkActionsRow}>
                    {canStatus && (
                      <>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => handleBulkStatus("ACTIVE")}
                          style={styles.bulkActionBtn}
                        >
                          <Text style={styles.bulkActionText}>Activate</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => handleBulkStatus("SUSPENDED")}
                          style={[styles.bulkActionBtn, styles.bulkActionWarn]}
                        >
                          <Text style={styles.bulkActionWarnText}>Suspend</Text>
                        </Pressable>
                      </>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setSelectedRefs(new Set())}
                      style={styles.bulkClearBtn}
                    >
                      <Text style={styles.bulkClearText}>Clear</Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>

            {/* User Cards List */}
            {loading && !list ? (
              <UserCardsSkeleton />
            ) : accounts.length === 0 ? (
              <View style={styles.emptyStateContainer}>
                <IconUsers size={40} color="#CBD5E1" />
                <Text style={styles.emptyStateTitle}>No staff accounts found</Text>
                <Text style={styles.emptyStateDesc}>
                  No accounts matched your search keyword or selected filters.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={handleResetAll}
                  style={styles.resetFiltersBtn}
                >
                  <Text style={styles.resetFiltersText}>Reset Search &amp; Filters</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.cardsWrap}>
                {accounts.map(account => (
                  <UserCardItem
                    key={account.accountRef}
                    account={account}
                    density={density}
                    selected={selectedRefs.has(account.accountRef)}
                    onToggleSelect={toggleSelectAccount}
                    canAssign={canAssign}
                    canStatus={canStatus}
                    onViewDetails={handleViewDetails}
                    onEditAccount={handleOpenEdit}
                    onAssignRole={handleOpenAssignRole}
                    onStatusChange={handleStatusChange}
                    onDeleteAccount={acc => setDeleteConfirmUser(acc)}
                  />
                ))}
              </View>
            )}

            {/* Pagination Controls & Page Size Selector */}
            {total > 0 && (
              <View style={styles.paginationFooter}>
                <View style={styles.pageSizeRow}>
                  <Text style={styles.pageSizeLabel}>Rows per page:</Text>
                  {([10, 20, 50] as const).map(size => (
                    <Pressable
                      key={size}
                      accessibilityRole="button"
                      onPress={() => {
                        setPageSize(size);
                        void load(search, 0, filter, roleFilter, size);
                      }}
                      style={[styles.sizeChip, pageSize === size && styles.sizeChipActive]}
                    >
                      <Text style={[styles.sizeChipText, pageSize === size && styles.sizeChipTextActive]}>
                        {size}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {total > pageSize && (
                  <View style={styles.paginationRow}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={offset === 0 || loading || busy}
                      onPress={() =>
                        void load(search, Math.max(0, offset - pageSize), filter, roleFilter)
                      }
                      style={[
                        styles.pageBtn,
                        (offset === 0 || loading || busy) && styles.pageBtnDisabled
                      ]}
                    >
                      <IconChevronLeft size={16} color={offset === 0 ? "#94A3B8" : "#1D4ED8"} />
                      <Text
                        style={[
                          styles.pageBtnText,
                          offset === 0 && styles.pageBtnTextDisabled
                        ]}
                      >
                        Prev
                      </Text>
                    </Pressable>

                    <Text style={styles.pageCountText}>
                      Page {currentPage} of {totalPages}
                    </Text>

                    <Pressable
                      accessibilityRole="button"
                      disabled={offset + pageSize >= total || loading || busy}
                      onPress={() => void load(search, offset + pageSize, filter, roleFilter)}
                      style={[
                        styles.pageBtn,
                        (offset + pageSize >= total || loading || busy) && styles.pageBtnDisabled
                      ]}
                    >
                      <Text
                        style={[
                          styles.pageBtnText,
                          offset + pageSize >= total && styles.pageBtnTextDisabled
                        ]}
                      >
                        Next
                      </Text>
                      <IconChevronRight
                        size={16}
                        color={offset + pageSize >= total ? "#94A3B8" : "#1D4ED8"}
                      />
                    </Pressable>
                  </View>
                )}
              </View>
            )}
          </>
        )}

        {/* TAB 2: ADD STAFF VIEW */}
        {activeNavTab === "create" && (
          <View style={styles.fullTabWrap}>
            <ScreenAddStaffModal
              isOpen
              onClose={() => {
                if (createOnly) onExit();
                else setActiveNavTab("users");
              }}
              roles={roles}
              rolesLoading={rolesLoading}
              onSearchRoles={q => void searchRoles(q, true)}
              busy={busy}
              uncertain={unknown}
              notice={notice}
              onSubmit={handleAddStaffSubmit}
            />
          </View>
        )}

        {/* TAB 3: SECURITY AUDIT VIEW */}
        {activeNavTab === "history" && canAudit && (
          <View style={styles.auditTabWrap}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Security Access History</Text>
                <Text style={styles.sectionSubtitle}>
                  Verified security actions and account modifications
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => void loadHistory()}
                style={styles.refreshBtn}
              >
                <IconRefreshCw size={15} color="#475569" />
              </Pressable>
            </View>

            {!history ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color="#2563EB" />
                <Text style={styles.loadingText}>Loading verified audit events…</Text>
              </View>
            ) : history.length === 0 ? (
              <View style={styles.emptyStateContainer}>
                <IconClock size={36} color="#CBD5E1" />
                <Text style={styles.emptyStateTitle}>No security events recorded</Text>
              </View>
            ) : (
              <View style={styles.historyListCard}>
                {history.map(item => (
                  <View key={item.eventRef} style={styles.historyItemRow}>
                    <View style={styles.historyMarker} />
                    <View style={styles.historyItemContent}>
                      <Text style={styles.historyActionTitle}>{item.actionLabel}</Text>
                      <View style={styles.historyMetaRow}>
                        <View
                          style={[
                            styles.outcomePill,
                            item.outcome === "Confirmed"
                              ? styles.outcomeSuccess
                              : item.outcome === "Denied"
                              ? styles.outcomeDenied
                              : styles.outcomePending
                          ]}
                        >
                          <Text
                            style={[
                              styles.outcomePillText,
                              item.outcome === "Confirmed"
                                ? styles.outcomeTextSuccess
                                : item.outcome === "Denied"
                                ? styles.outcomeTextDenied
                                : styles.outcomeTextPending
                            ]}
                          >
                            {auditOutcomeLabel(item.outcome)}
                          </Text>
                        </View>
                        {!!item.actorDisplay && (
                          <Text style={styles.historyActor}>by {item.actorDisplay}</Text>
                        )}
                        <Text style={styles.historyDate}>
                          {new Date(item.occurredAt).toLocaleString()}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Reusable Bottom Navigation */}
      <AuthenticatedBottomNavigation
        activeTab={activeNavTab}
        onSelectTab={tab => {
          setActiveNavTab(tab as UserTab);
          if (tab === "history" && !history) void loadHistory();
          if (tab === "create") void searchRoles("", true);
        }}
        customTabs={bottomTabs}
      />

      {/* Navigation Drawer */}
      <NavigationDrawer
        visible={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        displayName={actor?.displayName ?? "Admin User"}
        roleName={actor?.roleName ?? "Super Admin"}
        scope={actor?.scope ?? "Foundation"}
        authorizedModules={authorizedModules}
        activeKey="accounts"
        onOpenDashboard={onExit}
        onSignOut={() => onSignOut?.()}
      />

      {/* Quick Help Modal */}
      <Modal visible={helpOpen} transparent animationType="fade" onRequestClose={() => setHelpOpen(false)}>
        <View style={styles.helpBackdrop}>
          <View style={styles.helpCard}>
            <View style={styles.helpHeader}>
              <Text style={styles.helpTitle}>Users Management Guide</Text>
              <Pressable onPress={() => setHelpOpen(false)} style={styles.helpCloseBtn}>
                <IconX size={18} color="#475569" />
              </Pressable>
            </View>
            <Text style={styles.helpBody}>
              • Tap any KPI card above to filter the Staff Account List.{"\n"}
              • Use the search bar for instant name, email, or mobile filtering.{"\n"}
              • Tap any account card to inspect full profile, role, and audit history.{"\n"}
              • Use checkboxes to select multiple accounts for bulk status updates.
            </Text>
          </View>
        </View>
      </Modal>

      {/* User Details Full Screen Modal */}
      <Modal
        visible={Boolean(selectedUser)}
        animationType="slide"
        transparent={false}
        onRequestClose={() => {
          setSelectedUser(null);
          setUserAuditHistory(null);
        }}
      >
        {selectedUser && (
          <ScreenUserDetails
            account={selectedUser}
            actions={actions}
            history={userAuditHistory}
            onLoadHistory={ref => void loadUserHistory(ref)}
            onEditProfile={handleOpenEdit}
            onAssignRole={handleOpenAssignRole}
            onStatusChange={handleStatusChange}
            onDeleteAccount={acc => setDeleteConfirmUser(acc)}
            onClose={() => {
              setSelectedUser(null);
              setUserAuditHistory(null);
            }}
            busy={busy}
          />
        )}
      </Modal>

      {/* Edit Profile Modal */}
      <EditProfileModal
        canAssign={canAssign}
        canStatus={canStatus}
        isOpen={Boolean(editUser)}
        onClose={() => setEditUser(null)}
        account={editUser}
        roles={roles.filter(r => !r.protected)}
        rolesLoading={rolesLoading}
        roleRef={selectedRoleRef}
        onRoleRefChange={setSelectedRoleRef}
        status={editStatus}
        onStatusChange={setEditStatus}
        busy={busy}
        uncertain={unknown}
        notice={notice}
        onSave={handleSaveProfile}
      />

      {/* Assign Role Modal */}
      <AssignRoleModal
        isOpen={Boolean(assignRoleUser)}
        onClose={() => setAssignRoleUser(null)}
        account={assignRoleUser}
        roles={roles.filter(r => !r.protected)}
        rolesLoading={rolesLoading}
        selectedRoleRef={selectedRoleRef}
        onSelectRoleRef={setSelectedRoleRef}
        busy={busy}
        uncertain={unknown}
        notice={notice}
        onConfirm={handleConfirmRoleAssignment}
      />

      {/* Delete / Deactivate Confirmation Modal */}
      <DeleteConfirmationModal
        isOpen={Boolean(deleteConfirmUser)}
        onClose={() => setDeleteConfirmUser(null)}
        account={deleteConfirmUser}
        busy={busy}
        uncertain={unknown}
        notice={notice}
        onConfirm={handleConfirmDeactivation}
      />

      {/* Add Staff Modal */}
      <ScreenAddStaffModal
        isOpen={isAddStaffOpen && !createOnly}
        onClose={() => setIsAddStaffOpen(false)}
        roles={roles}
        rolesLoading={rolesLoading}
        onSearchRoles={q => void searchRoles(q, true)}
        busy={busy}
        uncertain={unknown}
        notice={notice}
        onSubmit={handleAddStaffSubmit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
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
    gap: 10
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
    fontSize: 17,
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
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  adminAvatarPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center"
  },
  adminAvatarText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#FFFFFF"
  },
  addPrimaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: "#1D4ED8"
  },
  addPrimaryBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  mainScroll: {
    paddingTop: 6,
    gap: 8
  },
  stickySearchContainer: {
    backgroundColor: "#F8FAFC"
  },
  noticeBanner: {
    marginHorizontal: 16,
    marginTop: 4,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1
  },
  noticeBannerSuccess: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0"
  },
  noticeBannerUncertain: {
    backgroundColor: "#FFFBEB",
    borderColor: "#FDE68A"
  },
  noticeBannerError: {
    backgroundColor: "#FFF1F2",
    borderColor: "#FECDD3"
  },
  noticeBannerText: {
    fontSize: 12.5,
    fontWeight: "600"
  },
  noticeBannerTextSuccess: {
    color: "#059669"
  },
  noticeBannerTextUncertain: {
    color: "#B45309"
  },
  noticeBannerTextError: {
    color: "#E11D48"
  },
  listHeaderCard: {
    marginHorizontal: 16,
    marginTop: 4,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 10
  },
  listTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  listTitleLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1
  },
  listSectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A"
  },
  totalCountBadge: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12
  },
  totalCountText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155"
  },
  listControlsRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  densityBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    minHeight: 36,
    borderRadius: 9,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  densityBtnText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#334155"
  },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  listSubRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  selectAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 32
  },
  checkboxBox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  checkboxBoxChecked: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB"
  },
  entriesInfo: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B"
  },
  bulkBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#EFF6FF",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#BFDBFE"
  },
  bulkCountText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1D4ED8"
  },
  bulkActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  bulkActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#1D4ED8"
  },
  bulkActionText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  bulkActionWarn: {
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#FDE68A"
  },
  bulkActionWarnText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#92400E"
  },
  bulkClearBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6
  },
  bulkClearText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#475569"
  },
  cardsWrap: {
    paddingHorizontal: 16,
    gap: 10
  },
  emptyStateContainer: {
    alignItems: "center",
    paddingVertical: 40,
    paddingHorizontal: 24,
    gap: 8
  },
  emptyStateTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A"
  },
  emptyStateDesc: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center"
  },
  resetFiltersBtn: {
    marginTop: 6,
    paddingHorizontal: 16,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center"
  },
  resetFiltersText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1D4ED8"
  },
  paginationFooter: {
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 10
  },
  pageSizeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6
  },
  pageSizeLabel: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "600"
  },
  sizeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  sizeChipActive: {
    backgroundColor: "#EFF6FF",
    borderColor: "#2563EB"
  },
  sizeChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569"
  },
  sizeChipTextActive: {
    color: "#1D4ED8",
    fontWeight: "700"
  },
  paginationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  pageBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  pageBtnDisabled: {
    opacity: 0.5
  },
  pageBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1D4ED8"
  },
  pageBtnTextDisabled: {
    color: "#94A3B8"
  },
  pageCountText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#475569"
  },
  fullTabWrap: {
    flex: 1,
    minHeight: 400
  },
  auditTabWrap: {
    paddingHorizontal: 16,
    gap: 12
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A"
  },
  sectionSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2
  },
  loadingBox: {
    paddingVertical: 32,
    alignItems: "center",
    gap: 8
  },
  loadingText: {
    fontSize: 13,
    color: "#64748B"
  },
  historyListCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 12
  },
  historyItemRow: {
    flexDirection: "row",
    gap: 10
  },
  historyMarker: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#2563EB",
    marginTop: 6
  },
  historyItemContent: {
    flex: 1,
    gap: 4
  },
  historyActionTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0F172A"
  },
  historyMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8
  },
  outcomePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8
  },
  outcomeSuccess: {
    backgroundColor: "#DCFCE7"
  },
  outcomeDenied: {
    backgroundColor: "#FEE2E2"
  },
  outcomePending: {
    backgroundColor: "#FEF3C7"
  },
  outcomePillText: {
    fontSize: 11,
    fontWeight: "700"
  },
  outcomeTextSuccess: {
    color: "#166534"
  },
  outcomeTextDenied: {
    color: "#991B1B"
  },
  outcomeTextPending: {
    color: "#92400E"
  },
  historyActor: {
    fontSize: 11.5,
    color: "#475569",
    fontWeight: "600"
  },
  historyDate: {
    fontSize: 11,
    color: "#94A3B8"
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
  helpHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  helpTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A"
  },
  helpCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center"
  },
  helpBody: {
    fontSize: 13.5,
    color: "#334155",
    lineHeight: 22
  }
});
