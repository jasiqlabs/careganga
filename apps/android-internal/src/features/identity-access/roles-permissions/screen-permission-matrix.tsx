import React, { useState, useMemo, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Modal
} from "react-native";
import {
  IconInfo,
  IconChevronDown,
  IconChevronRight,
  IconCheck,
  IconCheckCircle,
  IconLock,
  IconShieldAlert,
  IconCollapseAll,
  IconClose,
  IconCheckboxChecked,
  IconCheckboxUnchecked,
  getGroupIcon
} from "./roles-permissions-icons";
import {
  getActionColumn,
  type Role,
  type Group,
  type Capability,
  type MatrixActionColumn
} from "./roles-permissions-types";

export interface ScreenPermissionMatrixProps {
  roles: Role[];
  selectedRole: Role | null;
  groups: Group[];
  localActionKeys: string[];
  hasUnsavedChanges: boolean;
  canManage: boolean;
  saving: boolean;
  onSelectRole: (roleRef: string) => void;
  onChangeLocalActionKeys: (nextKeys: string[]) => void;
  onResetLocalChanges: () => void;
  onSaveRolePermissions: () => void;
}

const COLUMNS: { key: MatrixActionColumn; label: string }[] = [
  { key: "view", label: "View" },
  { key: "add", label: "Add" },
  { key: "edit", label: "Edit" },
  { key: "delete", label: "Delete" },
  { key: "approve", label: "Approve" },
  { key: "export", label: "Export" }
];

export function ScreenPermissionMatrix({
  roles,
  selectedRole,
  groups,
  localActionKeys,
  hasUnsavedChanges,
  canManage,
  saving,
  onSelectRole,
  onChangeLocalActionKeys,
  onResetLocalChanges,
  onSaveRolePermissions
}: ScreenPermissionMatrixProps) {
  const [rolePickerOpen, setRolePickerOpen] = useState(false);
  const [quickActionOpen, setQuickActionOpen] = useState(false);
  const [quickAction, setQuickAction] = useState<"" | "grant_all" | "revoke_all" | "view_only">("");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const initial: Record<string, boolean> = {};
    groups.forEach((g, idx) => {
      initial[g.group] = idx < 2;
    });
    setExpandedGroups(initial);
  }, [groups]);

  const allCapabilities = useMemo(() => groups.flatMap(g => g.actions), [groups]);
  const totalActionsCount = allCapabilities.length;

  const isProtected = Boolean(selectedRole?.protected);
  const isRetired = Boolean(selectedRole && !selectedRole.active);
  const isEditable = Boolean(selectedRole && canManage && !isProtected && !isRetired && !saving);

  const displayedKeys = useMemo(() => {
    if (isProtected) return allCapabilities.map(c => c.key);
    return localActionKeys;
  }, [isProtected, allCapabilities, localActionKeys]);

  const grantedCount = useMemo(
    () => displayedKeys.filter(k => allCapabilities.some(c => c.key === k)).length,
    [displayedKeys, allCapabilities]
  );

  const allExpanded = groups.length > 0 && groups.every(g => expandedGroups[g.group]);

  const toggleExpandAll = () => {
    const target = !allExpanded;
    const next: Record<string, boolean> = {};
    groups.forEach(g => {
      next[g.group] = target;
    });
    setExpandedGroups(next);
  };

  const toggleGroup = (groupName: string) => {
    setExpandedGroups(prev => ({ ...prev, [groupName]: !prev[groupName] }));
  };

  const toggleCapability = (cap: Capability) => {
    if (!isEditable) return;
    if (!cap.assignable && cap.key !== "roles.manage") return;
    const exists = localActionKeys.includes(cap.key);
    const next = exists
      ? localActionKeys.filter(k => k !== cap.key)
      : [...localActionKeys, cap.key];
    onChangeLocalActionKeys(next);
  };

  const handleApplyQuickAction = () => {
    if (!isEditable) return;
    if (quickAction === "grant_all") {
      const next = allCapabilities
        .filter(c => c.assignable || c.key === "roles.manage" || localActionKeys.includes(c.key))
        .map(c => c.key);
      onChangeLocalActionKeys(Array.from(new Set(next)));
      setQuickAction("");
    } else if (quickAction === "revoke_all") {
      const locked = allCapabilities
        .filter(c => !c.assignable && c.key !== "roles.manage" && localActionKeys.includes(c.key))
        .map(c => c.key);
      onChangeLocalActionKeys(locked);
      setQuickAction("");
    } else if (quickAction === "view_only") {
      const viewKeys = allCapabilities
        .filter(
          c =>
            (c.assignable && /\.(view|read)$/i.test(c.key)) ||
            (!c.assignable && c.key !== "roles.manage" && localActionKeys.includes(c.key))
        )
        .map(c => c.key);
      onChangeLocalActionKeys(Array.from(new Set(viewKeys)));
      setQuickAction("");
    } else if (hasUnsavedChanges) {
      onSaveRolePermissions();
    }
  };

  const quickActionLabel =
    quickAction === "grant_all"
      ? "Grant All Assignable"
      : quickAction === "revoke_all"
      ? "Revoke All"
      : quickAction === "view_only"
      ? "View Only"
      : "Select Action";

  return (
    <View style={styles.container}>
      {/* Info Callout Banner */}
      <View style={styles.infoBanner}>
        <IconInfo size={16} color="#1D4ED8" />
        <Text style={styles.infoBannerText}>
          Permission Matrix lets you view and manage all module permissions for a selected role in a
          single grid (View, Add, Edit, Delete, Approve, Export).
        </Text>
      </View>

      {/* Role & Quick Action Controls */}
      <View style={styles.controlsCard}>
        <Text style={styles.controlLabel}>SELECT ROLE</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setRolePickerOpen(true)}
          style={styles.dropdownBtn}
        >
          <Text style={styles.dropdownText} numberOfLines={1}>
            {selectedRole
              ? `${selectedRole.name} (${selectedRole.active ? "Active" : "Retired"})`
              : "Select a role..."}
          </Text>
          <IconChevronDown size={16} color="#64748B" />
        </Pressable>

        <Text style={[styles.controlLabel, { marginTop: 8 }]}>QUICK ACTION</Text>
        <View style={styles.quickActionRow}>
          <Pressable
            accessibilityRole="button"
            disabled={!isEditable}
            onPress={() => setQuickActionOpen(true)}
            style={[styles.dropdownBtn, { flex: 1 }, !isEditable && styles.dropdownDisabled]}
          >
            <Text style={styles.dropdownText} numberOfLines={1}>
              {quickActionLabel}
            </Text>
            <IconChevronDown size={16} color="#64748B" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={!isEditable || (!quickAction && !hasUnsavedChanges)}
            onPress={handleApplyQuickAction}
            style={[
              styles.applyBtn,
              (!isEditable || (!quickAction && !hasUnsavedChanges)) && styles.applyBtnDisabled
            ]}
          >
            <Text style={styles.applyBtnText}>Apply</Text>
          </Pressable>
        </View>
      </View>

      {/* Sub-bar: Collapse/Expand All & Granted Counter */}
      <View style={styles.subBar}>
        <Pressable
          accessibilityRole="button"
          onPress={toggleExpandAll}
          style={styles.collapseAllBtn}
        >
          <IconCollapseAll size={14} color="#475569" />
          <Text style={styles.collapseAllText}>
            {allExpanded ? "Collapse All" : "Expand All"}
          </Text>
        </Pressable>

        <View style={styles.grantedCounter}>
          <IconCheckCircle size={15} color="#16A34A" />
          <Text style={styles.grantedCounterText}>
            {grantedCount} of {totalActionsCount} actions granted
          </Text>
        </View>
      </View>

      {/* Protected Role Amber Warning Banner */}
      {isProtected && (
        <View style={styles.protectedBanner}>
          <IconShieldAlert size={18} color="#92400E" />
          <Text style={styles.protectedBannerText}>
            This protected Foundation system role has policy-defined authority across the
            implemented catalog. Actual availability also depends on enabled modules and access
            scope. It cannot be altered here.
          </Text>
        </View>
      )}

      {isRetired && !isProtected && (
        <View style={styles.protectedBanner}>
          <IconLock size={16} color="#92400E" />
          <Text style={styles.protectedBannerText}>
            This role is retired and read-only. Permissions cannot be modified for retired roles.
          </Text>
        </View>
      )}

      {/* Module Accordions */}
      <View style={styles.groupsList}>
        {groups.map(group => {
          const isExpanded = Boolean(expandedGroups[group.group]);
          const groupGranted = group.actions.filter(a => displayedKeys.includes(a.key)).length;

          return (
            <View key={group.group} style={styles.groupCard}>
              <Pressable
                accessibilityRole="button"
                onPress={() => toggleGroup(group.group)}
                style={styles.groupHeader}
              >
                <View style={styles.groupHeaderLeft}>
                  {getGroupIcon(group.group)}
                  <Text style={styles.groupTitle} numberOfLines={1}>
                    {group.group}
                  </Text>
                </View>
                <View style={styles.groupHeaderRight}>
                  <View style={styles.groupCountBadge}>
                    <Text style={styles.groupCountText}>
                      {groupGranted}/{group.actions.length}
                    </Text>
                  </View>
                  {isExpanded ? (
                    <IconChevronDown size={16} color="#64748B" />
                  ) : (
                    <IconChevronRight size={16} color="#64748B" />
                  )}
                </View>
              </Pressable>

              {isExpanded && (
                <View style={styles.groupBody}>
                  {group.actions.map(cap => {
                    const col = getActionColumn(cap.key);
                    const checked = displayedKeys.includes(cap.key);
                    const locked = !cap.assignable && cap.key !== "roles.manage";
                    const canToggle = isEditable && !locked;

                    return (
                      <View key={cap.key} style={styles.capRow}>
                        <View style={styles.capInfo}>
                          <Text style={styles.capLabel}>{cap.businessLabel}</Text>
                          <View style={styles.capMetaRow}>
                            <Text style={styles.capKey} numberOfLines={1}>
                              {cap.key}
                            </Text>
                            <View style={styles.colBadge}>
                              <Text style={styles.colBadgeText}>
                                {COLUMNS.find(c => c.key === col)?.label ?? "Edit"}
                              </Text>
                            </View>
                            {cap.sensitive && (
                              <View style={styles.sensitiveBadge}>
                                <Text style={styles.sensitiveBadgeText}>Sensitive</Text>
                              </View>
                            )}
                          </View>
                        </View>

                        <Pressable
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked, disabled: !canToggle }}
                          disabled={!canToggle}
                          onPress={() => toggleCapability(cap)}
                          style={styles.capToggleHit}
                        >
                          {locked ? (
                            <IconLock size={16} color="#94A3B8" />
                          ) : checked ? (
                            <IconCheckboxChecked size={22} />
                          ) : (
                            <IconCheckboxUnchecked size={22} />
                          )}
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          );
        })}
      </View>

      {/* Unsaved Changes Save Bar */}
      {hasUnsavedChanges && isEditable && (
        <View style={styles.unsavedBar}>
          <Text style={styles.unsavedText}>You have unsaved permission changes</Text>
          <View style={styles.unsavedActions}>
            <Pressable
              accessibilityRole="button"
              onPress={onResetLocalChanges}
              style={styles.resetBtn}
            >
              <Text style={styles.resetBtnText}>Reset</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onSaveRolePermissions}
              disabled={saving}
              style={styles.saveBtn}
            >
              <Text style={styles.saveBtnText}>
                {saving ? "Saving…" : "Save Permission Changes"}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Role Picker Modal */}
      <Modal
        visible={rolePickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setRolePickerOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setRolePickerOpen(false)} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Role</Text>
              <Pressable onPress={() => setRolePickerOpen(false)} style={styles.modalClose}>
                <IconClose size={18} color="#475569" />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {roles.map(r => {
                const isSelected = selectedRole?.roleRef === r.roleRef;
                return (
                  <Pressable
                    key={r.roleRef}
                    onPress={() => {
                      setRolePickerOpen(false);
                      onSelectRole(r.roleRef);
                    }}
                    style={[styles.pickerRow, isSelected && styles.pickerRowSelected]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.pickerText, isSelected && styles.pickerTextSelected]}>
                        {r.name}
                      </Text>
                      <Text style={styles.pickerSub}>
                        {r.active ? "Active" : "Retired"} • {r.protected ? "System" : "Custom"}
                      </Text>
                    </View>
                    {isSelected && <IconCheck size={16} color="#1D4ED8" />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Quick Action Picker Modal */}
      <Modal
        visible={quickActionOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQuickActionOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setQuickActionOpen(false)} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Quick Action</Text>
              <Pressable onPress={() => setQuickActionOpen(false)} style={styles.modalClose}>
                <IconClose size={18} color="#475569" />
              </Pressable>
            </View>
            {(
              [
                { id: "", label: "Select Action" },
                { id: "grant_all", label: "Grant All Assignable" },
                { id: "revoke_all", label: "Revoke All" },
                { id: "view_only", label: "View Only" }
              ] as const
            ).map(opt => (
              <Pressable
                key={opt.id || "none"}
                onPress={() => {
                  setQuickAction(opt.id);
                  setQuickActionOpen(false);
                }}
                style={[styles.pickerRow, quickAction === opt.id && styles.pickerRowSelected]}
              >
                <Text
                  style={[
                    styles.pickerText,
                    quickAction === opt.id && styles.pickerTextSelected
                  ]}
                >
                  {opt.label}
                </Text>
                {quickAction === opt.id && <IconCheck size={16} color="#1D4ED8" />}
              </Pressable>
            ))}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12
  },
  infoBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 10,
    padding: 10
  },
  infoBannerText: {
    flex: 1,
    fontSize: 12,
    color: "#1E40AF",
    lineHeight: 17
  },
  controlsCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    gap: 6
  },
  controlLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.5
  },
  dropdownBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 46,
    gap: 8
  },
  dropdownDisabled: {
    opacity: 0.55
  },
  dropdownText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "600",
    color: "#0F172A"
  },
  quickActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  applyBtn: {
    minHeight: 46,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: "#1D4ED8",
    alignItems: "center",
    justifyContent: "center"
  },
  applyBtnDisabled: {
    backgroundColor: "#93C5FD"
  },
  applyBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  subBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8
  },
  collapseAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    minHeight: 38,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1"
  },
  collapseAllText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155"
  },
  grantedCounter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5
  },
  grantedCounterText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#15803D"
  },
  protectedBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#F59E0B",
    borderRadius: 10,
    padding: 12
  },
  protectedBannerText: {
    flex: 1,
    fontSize: 12,
    color: "#92400E",
    lineHeight: 17,
    fontWeight: "500"
  },
  groupsList: {
    gap: 8
  },
  groupCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden"
  },
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    minHeight: 48,
    backgroundColor: "#F8FAFC"
  },
  groupHeaderLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minWidth: 0
  },
  groupTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0F172A",
    flexShrink: 1
  },
  groupHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  groupCountBadge: {
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10
  },
  groupCountText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1D4ED8"
  },
  groupBody: {
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0"
  },
  capRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    gap: 10
  },
  capInfo: {
    flex: 1,
    minWidth: 0,
    gap: 4
  },
  capLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0F172A"
  },
  capMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6
  },
  capKey: {
    fontSize: 11,
    color: "#64748B",
    fontFamily: "monospace"
  },
  colBadge: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6
  },
  colBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#475569"
  },
  sensitiveBadge: {
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6
  },
  sensitiveBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#DC2626"
  },
  capToggleHit: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center"
  },
  unsavedBar: {
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#93C5FD",
    borderRadius: 12,
    padding: 12,
    gap: 10
  },
  unsavedText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1E40AF"
  },
  unsavedActions: {
    flexDirection: "row",
    gap: 8
  },
  resetBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  resetBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569"
  },
  saveBtn: {
    flex: 2,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: "#1D4ED8",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end"
  },
  modalSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    gap: 8
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0"
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A"
  },
  modalClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center"
  },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
    minHeight: 48
  },
  pickerRowSelected: {
    backgroundColor: "#EFF6FF"
  },
  pickerText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A"
  },
  pickerTextSelected: {
    color: "#1D4ED8",
    fontWeight: "700"
  },
  pickerSub: {
    fontSize: 11.5,
    color: "#64748B",
    marginTop: 2
  }
});
