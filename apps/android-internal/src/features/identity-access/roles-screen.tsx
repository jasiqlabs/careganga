import React, { useCallback, useEffect, useState, useMemo, useRef } from "react";
import {
  View,
  StyleSheet,
  ActivityIndicator,
  BackHandler,
  Modal,
  Alert
} from "react-native";
import * as Crypto from "expo-crypto";
import type { CG01SessionView, CG01AccountList } from "@careganga/api-contracts";
import { identityRequest } from "./http-client";
import {roleEditorCommand,roleCommandFingerprint,confirmedRoleOutcome} from "./roles-permissions/role-editor-command";
import {emptyRoleOrigin,roleOriginParams,explicitReadKeys,type RoleOriginFilter,type CreatorChoice} from "./roles-permissions/role-filter-query";
import { AuthenticatedScreenHeader } from "../dashboard/authenticated-screen-header";
import {
  AuthenticatedBottomNavigation,
  type RolesNavTab
} from "../dashboard/authenticated-bottom-navigation";
import type { ModuleActionHandlers } from "../dashboard/dashboard-modules";
import { NavigationDrawer } from "../dashboard/navigation-drawer";
import { getAuthorizedModules } from "../dashboard/dashboard-modules";

import { ScreenOverviewDashboard } from "./roles-permissions/screen-overview-dashboard";
import { ScreenRolesList } from "./roles-permissions/screen-roles-list";
import { ScreenPermissionMatrix } from "./roles-permissions/screen-permission-matrix";
import { ScreenModulePermissions } from "./roles-permissions/screen-module-permissions";
import { ScreenSetPermission } from "./roles-permissions/screen-set-permission";
import { ScreenRoleDetails } from "./roles-permissions/screen-role-details";
import { ScreenCreateRoleWizard } from "./roles-permissions/screen-create-role-wizard";
import { ScreenAccessHistory } from "./roles-permissions/screen-access-history";

import type {
  Role,
  Group,
  RoleSummary,
  AuditEvent,
  RoleStatus,
  RoleKind,
  FormMode,
  PermissionManagerTab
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
    // Lost response after a mutation may conceal a successful commit.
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
    // A successful HTTP response with a truncated body is not confirmation of the write.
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

/**
 * CareGanga Foundation Internal Android — Roles & Permissions Module
 * Complete 10-screen UI redesign matching the wireframe target pixel-for-pixel:
 * 1. Overview Dashboard
 * 2. Roles List
 * 3. Permission Matrix (Mobile)
 * 4. Module Permissions (Mobile)
 * 5. Set Permission (Mobile)
 * 6. Role Details
 * 7. Create Role — Step 1 (Basic Info)
 * 8. Create Role — Step 5 (Permission Assignment)
 * 9. Create Role — Step 6 (Permission Summary)
 * 10. Access History (Mobile)
 *
 * Reusable components: AuthenticatedScreenHeader and AuthenticatedBottomNavigation
 * Full RBAC, authentication, API contracts, security checks, and data integrity strictly preserved.
 */
export function RolesScreen({
  token,
  actor,
  roleActions = [],
  handlers,
  onSignOut,
  onExit,
  onExpired
}: RolesScreenProps) {
  // Navigation tabs state
  const [activeTab, setActiveTab] = useState<RolesNavTab>("overview");
  const [permissionTab, setPermissionTab] = useState<PermissionManagerTab>("matrix");

  // Drawer state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Data states
  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [detailsRole, setDetailsRole] = useState<Role | null>(null);
  const [status, setStatus] = useState<RoleStatus>("all");
  const [roleKind, setRoleKind] = useState<RoleKind>("all");
  const [groups, setGroups] = useState<Group[]>([]);
  const [allowed, setAllowed] = useState<string[]>(roleActions);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<RoleSummary | null>(null);
  const [origin,setOrigin]=useState<RoleOriginFilter>(emptyRoleOrigin);
  const [creators,setCreators]=useState<CreatorChoice[]>([]);
  const [creatorsTruncated,setCreatorsTruncated]=useState(false);
  const requestGeneration=useRef(0),mutating=useRef(false);
  const pendingEditor=useRef<{fingerprint:string;requestKey:string}|null>(null);
  const [editorUncertain,setEditorUncertain]=useState(false);

  // Create / Edit wizard modal state
  const [editor, setEditor] = useState<{ mode: FormMode; source?: Role } | null>(null);
  const [copyCandidates, setCopyCandidates] = useState<Role[]>([]);
  const [copySearching, setCopySearching] = useState(false);

  // Access history state
  const [history, setHistory] = useState<AuditEvent[] | null>(null);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRole,setHistoryRole]=useState<Role|null>(null);
  const auditRead=useRef(0);
  const [auditBusy,setAuditBusy]=useState(false);
  const [assignedUsers,setAssignedUsers]=useState<{roleRef:string;accounts:CG01AccountList['accounts'];error?:boolean}|null>(null);

  // Effective permissions
  const canEdit = allowed.includes("roles.manage")&&allowed.includes("roles.view");
  const canAudit = allowed.includes("access.audit.view");
  const canViewRoles = allowed.includes("roles.view");
  useEffect(()=>{if(!canAudit){++auditRead.current;setHistory(null);setHistoryCursor(null);setHistoryRole(null);setAuditBusy(false);setHistoryOpen(false);}return()=>{++auditRead.current;};},[token,canAudit]);
  const canViewNotifications = allowed.includes("communications.notifications.view");
  const canViewAssigned=allowed.includes("accounts.view")&&canViewRoles;
  useEffect(()=>{
    setAssignedUsers(null);
    if(!detailsRole||!canViewAssigned)return;
    let active=true;const roleRef=detailsRole.roleRef;
    void call(token,"accounts?"+new URLSearchParams({roleRef,limit:"5",offset:"0"}))
      .then(value=>{const data=value as CG01AccountList;if(!Array.isArray(data?.accounts)||data.accounts.some(row=>row.roleRef!==roleRef))throw Error("INVALID");if(active)setAssignedUsers({roleRef,accounts:data.accounts});})
      .catch(error=>{if(active){setAssignedUsers({roleRef,accounts:[],error:true});if(error instanceof Error&&error.message==="SESSION_EXPIRED")onExpired();}});
    return()=>{active=false;};
  },[token,detailsRole?.roleRef,detailsRole?.revision,canViewAssigned,onExpired]);

  // Load roles & capabilities from real backend
  const load = useCallback(
    async (
      q = "",
      skip = 0,
      filter: RoleStatus = "all",
      kind: RoleKind = "all",
      filters:RoleOriginFilter=emptyRoleOrigin
    ) => {
      const generation=++requestGeneration.current;
      setBusy(true);
      setError("");
      try {
        const query = new URLSearchParams({
          search: q,
          limit: "30",
          offset: String(skip),
          status: filter,
          type: kind,...roleOriginParams(filters)
        });
        const [list, cap, effective] = await Promise.all([
          call(token, "roles?" + query),
          call(token, "capabilities"),
          call(token, "effective")
        ]);
        if(generation!==requestGeneration.current)return;
        const a = list as { roles: Role[]; total: number; summary: RoleSummary;creators?:CreatorChoice[];creatorsTruncated?:boolean };
        const c = cap as { groups: Group[] };
        const eff = effective as { actions: { key: string }[] };

        if (!Array.isArray(a.roles) || !Array.isArray(c.groups) || !Array.isArray(eff.actions)||eff.actions.some(x=>!x||typeof x.key!=="string"||!x.key.trim())||!eff.actions.some(x=>x.key==="roles.view")) {
          throw new Error("INVALID");
        }

        setRoles(a.roles);
        setDetailsRole(previous=>previous?a.roles.find(role=>role.roleRef===previous.roleRef)??null:null);
        setCreators(Array.isArray(a.creators)?a.creators.filter(x=>x&&typeof x.value==="string"&&typeof x.label==="string"):[]);
        setCreatorsTruncated(a.creatorsTruncated===true);
        setGroups(c.groups);
        setAllowed(eff.actions.map(x => x.key));
        setOffset(skip);
        setTotal(a.total);
        setSummary(a.summary);

        // Keep selected role synced if exists
        setSelectedRole(prev =>
          a.roles.find(r => r.roleRef === prev?.roleRef) ?? a.roles[0] ?? null
        );
      } catch (e) {
        if(generation!==requestGeneration.current)return;
        setRoles([]);setCreators([]);setCreatorsTruncated(false);setSelectedRole(null);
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
        if(generation===requestGeneration.current)setBusy(false);
      }
    },
    [token, onExpired]
  );

  useEffect(() => {
    void load();
    return()=>{requestGeneration.current++;};
  }, [load]);

  // Hardware Back Handler
  useEffect(() => {
    const onBackPress = () => {
      if (isDrawerOpen) {
        setIsDrawerOpen(false);
        return true;
      }
      if(editor&&(saving||editorUncertain))return true;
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
  }, [isDrawerOpen, editor, saving, editorUncertain, detailsRole, historyOpen, activeTab, onExit]);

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
      const result = (await call(token, "roles?" + params.toString())) as {
        roles: Role[];
      };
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
    copySource?:Role|null;
    areaLevel:import("@careganga/api-contracts").CG01RoleAreaLevel;
  }) => {
    if (!editor || !canEdit || saving || mutating.current || data.name.trim().length < 2) return;
    const command=roleEditorCommand(editor,data);
    if(!command){setError("Choose an active, permitted source role again.");return;}
    const fingerprint=roleCommandFingerprint(command);
    if(pendingEditor.current&&pendingEditor.current.fingerprint!==fingerprint){
      setError("The previous save is unconfirmed. Retry the original role details without changing them.");return;
    }
    if(!pendingEditor.current)pendingEditor.current={fingerprint,requestKey:Crypto.randomUUID()};
    const requestKey=pendingEditor.current.requestKey;
    mutating.current=true;setSaving(true);setError("");
    try {
      const result=await call(token,command.url,command.method,{...command.body,requestKey});
      if(!confirmedRoleOutcome(result))throw new Error("UNKNOWN");
      pendingEditor.current=null;setEditorUncertain(false);setEditor(null);
      await load(search,offset,status,roleKind,origin);
      Alert.alert("Success","Role successfully saved.");
    }catch(e){
      const code=e instanceof Error?e.message:"UNKNOWN";
      if(code==="SESSION_EXPIRED"){pendingEditor.current=null;setEditorUncertain(false);onExpired();return;}
      if(code==="PERMISSION_DENIED"){pendingEditor.current=null;setEditorUncertain(false);setRoles([]);setGroups([]);setAllowed([]);setHistory(null);setEditor(null);}
      const uncertain=!["INVALID","DUPLICATE_ROLE","STALE_ROLE","ROLE_RETIRED","CONFLICT","REPLAY_CONFLICT","PERMISSION_DENIED"].includes(code);
      if(!uncertain)pendingEditor.current=null;
      setEditorUncertain(uncertain);
      const msg=uncertain?"Role save could not be confirmed. Retry the original save with the same details."
        :code==="DUPLICATE_ROLE"?"A role with this name already exists."
        :code==="PERMISSION_DENIED"?"You don't have permission for this change."
        :"The role or permissions may have changed. Check the original details before saving.";
      setError(msg);Alert.alert("Role save",msg);
    }finally{mutating.current=false;setSaving(false);}
  };

  // Retire Role
  const handleRetireRole = async (role: Role) => {
    if (!canEdit || role.protected || !role.active || role.assignedCount > 0 || saving)
      return;
    setSaving(true);
    setError("");

    try {
      await call(token, "roles/" + role.roleRef + "/retire", "POST", {
        expectedRevision: role.revision,
        requestKey: Crypto.randomUUID()
      });
      setDetailsRole(null);
      await load(search, offset, status, roleKind,origin);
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

  // Toggle single action on a role (Permission Matrix / Module / Set)
  const handleToggleAction = async (role: Role, actionKey: string, grant: boolean) => {
    if (!canEdit || !role.active || role.protected || saving || mutating.current || busy) return;
    const capability=groups.flatMap(g=>g.actions).find(a=>a.key===actionKey);
    if(!capability||(!capability.assignable&&capability.key!=="roles.manage"))return;
    mutating.current=true;setSaving(true);
    const newKeys = grant
      ? Array.from(new Set([...role.actionKeys, actionKey]))
      : role.actionKeys.filter(k => k !== actionKey);

    try {
      await call(token, "roles/" + role.roleRef, "PATCH", {
        name: role.name,
        description: role.description,
        colorKey: role.colorKey,
        actionKeys: newKeys,
        requestKey: Crypto.randomUUID(),
        expectedRevision: role.revision
      });
      await load(search, offset, status, roleKind,origin);
    } catch (e) {
      if (e instanceof Error && e.message === "SESSION_EXPIRED") {
        onExpired();
        return;
      }
      Alert.alert("Error", "Permission change could not be saved. Refreshing…");
      await load(search, offset, status, roleKind,origin);
    }finally{mutating.current=false;setSaving(false);}
  };

  // Quick action apply (e.g. Grant view, Grant all, Revoke all)
  const handleQuickActionApply = async (role: Role, actionType: string) => {
    if (!canEdit || !role.active || role.protected || saving || busy || mutating.current || !["grant_view","grant_all","revoke_all"].includes(actionType)) return;
    mutating.current=true;setSaving(true);
    let targetKeys = [...role.actionKeys];
    const allAssignable = groups
      .flatMap(g => g.actions)
      .filter(a => a.assignable || a.key === "roles.manage")
      .map(a => a.key);

    if (actionType === "grant_view") {
      targetKeys = explicitReadKeys(groups.flatMap(g=>g.actions));
    } else if (actionType === "grant_all") {
      targetKeys = Array.from(new Set([...targetKeys, ...allAssignable]));
    } else if (actionType === "revoke_all") {
      targetKeys = [];
    }

    try {
      await call(token, "roles/" + role.roleRef, "PATCH", {
        name: role.name,
        description: role.description,
        colorKey: role.colorKey,
        actionKeys: targetKeys,
        requestKey: Crypto.randomUUID(),
        expectedRevision: role.revision
      });
      await load(search, offset, status, roleKind,origin);
      Alert.alert("Success", "Quick action successfully applied.");
    } catch {
      Alert.alert("Error", "Quick action could not be confirmed. Check the current role before retrying.");
      await load(search,offset,status,roleKind,origin);
    }finally{mutating.current=false;setSaving(false);}
  };

  // Load audit history
  const loadHistory = async (role:Role|null=null) => {
    if(!canAudit)return;
    const generation=++auditRead.current;
    setHistoryRole(role);setHistory(null);setHistoryCursor(null);
    setAuditBusy(true);
    setError("");
    try {
      const result = (await call(token, "audit?limit=30"+(role?"&roleRef="+encodeURIComponent(role.roleRef):""))) as {
        events: AuditEvent[];
        nextCursor: string | null;
      };
      if (!Array.isArray(result.events)) throw new Error("INVALID");
      if(generation!==auditRead.current)return;
      setHistory(result.events);
      setHistoryCursor(result.nextCursor);
    } catch (e) {
      if (e instanceof Error && e.message === "SESSION_EXPIRED") {
        onExpired();
        return;
      }
      if(generation===auditRead.current)setError("Security history is unavailable.");
    } finally {
      if(generation===auditRead.current)setAuditBusy(false);
    }
  };

  const moreHistory = async () => {
    if (!canAudit || !historyCursor || auditBusy) return;
    const generation=++auditRead.current;
    setAuditBusy(true);
    try {
      const data = (await call(
        token,
        "audit?limit=30&cursor=" + encodeURIComponent(historyCursor)+(historyRole?"&roleRef="+encodeURIComponent(historyRole.roleRef):"")
      )) as { events: AuditEvent[]; nextCursor: string | null };
      if (!Array.isArray(data.events)) throw new Error("INVALID");
      if(generation!==auditRead.current)return;
      setHistory(old => [...(old ?? []), ...data.events]);
      setHistoryCursor(data.nextCursor);
    } catch (e) {
      if (e instanceof Error && e.message === "SESSION_EXPIRED") {
        onExpired();
        return;
      }
      if(generation===auditRead.current)setError("Additional history could not be confirmed.");
    } finally {
      if(generation===auditRead.current)setAuditBusy(false);
    }
  };

  // Open Access History tab / modal
  const handleOpenHistoryTab = () => {
    if (!canAudit) return;
    setActiveTab("history");
    void loadHistory();
  };

  // Drawer handlers
  const handleOpenDrawer = () => {
    setIsDrawerOpen(true);
  };

  const handleOpenNotifications = () => {
    if (canViewNotifications && handlers?.openNotifications) {
      handlers.openNotifications();
    }
  };

  const authorizedModules = useMemo(() => {
    if (actor && handlers) {
      return getAuthorizedModules(allowed, actor, handlers);
    }
    return [];
  }, [allowed, actor, handlers]);

  return (
    <View style={styles.screenRoot}>
      {/* ------------------------------------------------------------- */}
      {/* REUSABLE TOP SCREEN HEADER (Screens 1 to 5)                    */}
      {/* ------------------------------------------------------------- */}
      {activeTab !== "history" && (
        <AuthenticatedScreenHeader
          variant="standard"
          hasNotifications={false}
          onOpenDrawer={handleOpenDrawer}
          onOpenNotifications={canViewNotifications ? handleOpenNotifications : undefined}
        />
      )}

      {/* ------------------------------------------------------------- */}
      {/* SCREEN CONTENT BY ACTIVE TAB                                   */}
      {/* ------------------------------------------------------------- */}
      <View style={styles.mainContent}>
        {/* Screen 1: Overview Dashboard */}
        {activeTab === "overview" && (
          <ScreenOverviewDashboard
            summary={summary}
            roles={roles}
            busy={busy}
            error={error}
            canEdit={canEdit&&!saving&&!busy}
            canAudit={canAudit}
            onCreateRole={() => openEditor("create")}
            onOpenHistory={handleOpenHistoryTab}
            onSelectRole={role => setDetailsRole(role)}
            onViewAllRoles={() => setActiveTab("roles")}
          />
        )}

        {/* Screen 2: Roles List */}
        {activeTab === "roles" && (
          <ScreenRolesList
            roles={roles}
            total={total}
            offset={offset}
            busy={busy}
            status={status}
            roleKind={roleKind}
            search={search}
            origin={origin} creators={creators} creatorsTruncated={creatorsTruncated}
            onOriginChange={filter=>{setOrigin(filter);void load(search,0,status,roleKind,filter);}}
            onSearchChange={q => {
              setSearch(q);
              void load(q, 0, status, roleKind,origin);
            }}
            onStatusChange={s => {
              setStatus(s);
              void load(search, 0, s, roleKind,origin);
            }}
            onRoleKindChange={k => {
              setRoleKind(k);
              void load(search, 0, status, k,origin);
            }}
            onSelectRole={role => setDetailsRole(role)}
            onPageChange={newOffset => void load(search, newOffset, status, roleKind,origin)}
          />
        )}

        {/* Screens 3, 4, 5: Permission Manager (Matrix / Module / Set) */}
        {activeTab === "permissions" && (
          <>
            {permissionTab === "matrix" && (
              <ScreenPermissionMatrix
                roles={roles}
                selectedRole={selectedRole}
                groups={groups}
                busy={busy}
                canEdit={canEdit&&!saving&&!busy}
                onSelectRole={setSelectedRole}
                onSelectTab={setPermissionTab}
                onToggleAction={handleToggleAction}
                onQuickActionApply={handleQuickActionApply}
              />
            )}

            {permissionTab === "module" && (
              <ScreenModulePermissions
                roles={roles}
                selectedRole={selectedRole}
                groups={groups}
                canEdit={canEdit&&!saving&&!busy}
                onSelectTab={setPermissionTab}
                onToggleAction={handleToggleAction}
              />
            )}

            {permissionTab === "set" && (
              <ScreenSetPermission
                roles={roles}
                selectedRole={selectedRole}
                groups={groups}
                canEdit={canEdit&&!saving&&!busy}
                onSelectRole={setSelectedRole}
                onSelectTab={setPermissionTab}
                onToggleAction={handleToggleAction}
              />
            )}
          </>
        )}

        {/* Screen 10: Access History (as Tab 4) */}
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

      {/* ------------------------------------------------------------- */}
      {/* REUSABLE BOTTOM NAVIGATION BAR (Screens 1 to 5, 10)            */}
      {/* ------------------------------------------------------------- */}
      <AuthenticatedBottomNavigation
        activeTab={activeTab}
        onSelectTab={tab => {
          setActiveTab(tab);
          if (tab === "history" && (!history||historyRole)) {
            void loadHistory();
          }
        }}
        canViewRoles={canViewRoles}
        canAudit={canAudit}
      />

      {/* ------------------------------------------------------------- */}
      {/* SCREEN 6: ROLE DETAILS MODAL                                  */}
      {/* ------------------------------------------------------------- */}
      <Modal
        visible={Boolean(detailsRole)}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setDetailsRole(null)}
      >
        {detailsRole && (
          <ScreenRoleDetails
            role={detailsRole}
            canEdit={canEdit&&!saving&&!busy}
            canAudit={canAudit}
            onClose={() => setDetailsRole(null)}
            onViewPermissions={role => {
              setSelectedRole(role);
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
            assignedUsers={assignedUsers?.roleRef===detailsRole.roleRef?assignedUsers:null}
            onViewActivity={role => {
              setDetailsRole(null);
              setActiveTab("history");
              void loadHistory(role);
            }}
          />
        )}
      </Modal>

      {/* ------------------------------------------------------------- */}
      {/* SCREENS 7, 8, 9: CREATE / EDIT / COPY ROLE WIZARD MODAL       */}
      {/* ------------------------------------------------------------- */}
      <Modal
        visible={Boolean(editor)}
        animationType="slide"
        transparent={false}
        onRequestClose={() => {
          if (!saving&&!editorUncertain) setEditor(null);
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
                  prev.some(c => c.roleRef === source.roleRef)
                    ? prev
                    : [source, ...prev]
                );
              }
            }}
            onSubmit={handleWizardSubmit}
            onCancel={() => {
              if (!saving&&!editorUncertain) setEditor(null);
            }}
          />
        )}
      </Modal>

      {/* ------------------------------------------------------------- */}
      {/* SCREEN 10: STANDALONE ACCESS HISTORY MODAL (IF TRIGGERED)     */}
      {/* ------------------------------------------------------------- */}
      <Modal
        visible={historyOpen&&canAudit}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setHistoryOpen(false)}
      >
        <ScreenAccessHistory
            roleName={historyRole?.name}
          history={history}
          historyCursor={historyCursor}
          busy={auditBusy}
          error={error}
          onClose={() => setHistoryOpen(false)}
          onLoadMore={() => void moreHistory()}
        />
      </Modal>

      {/* ------------------------------------------------------------- */}
      {/* REUSABLE NAVIGATION DRAWER (HAMBURGER MENU)                   */}
      {/* ------------------------------------------------------------- */}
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
  mainContent: {
    flex: 1
  }
});
