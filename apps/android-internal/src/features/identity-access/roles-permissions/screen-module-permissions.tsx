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
  IconChevronDown,
  IconCheck,
  IconLock,
  IconShieldAlert,
  IconClose,
  IconCheckboxChecked,
  IconCheckboxUnchecked
} from "./roles-permissions-icons";
import type { Role, Group, Capability } from "./roles-permissions-types";

export interface ScreenModulePermissionsProps {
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

export function ScreenModulePermissions({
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
}: ScreenModulePermissionsProps) {
  const [selectedGroup, setSelectedGroup] = useState<string>(groups[0]?.group ?? "");
  const [rolePickerOpen, setRolePickerOpen] = useState(false);
  const [modulePickerOpen, setModulePickerOpen] = useState(false);

  useEffect(() => {
    if (groups.length > 0 && !groups.some(g => g.group === selectedGroup)) {
      setSelectedGroup(groups[0].group);
    }
  }, [groups, selectedGroup]);

  const activeGroupObj = useMemo(
    () => groups.find(g => g.group === selectedGroup) ?? groups[0] ?? null,
    [groups, selectedGroup]
  );

  const isProtected = Boolean(selectedRole?.protected);
  const isRetired = Boolean(selectedRole && !selectedRole.active);
  const isEditable = Boolean(selectedRole && canManage && !isProtected && !isRetired && !saving);

  const displayedKeys = useMemo(() => {
    if (isProtected) return groups.flatMap(g => g.actions.map(a => a.key));
    return localActionKeys;
  }, [isProtected, groups, localActionKeys]);

  const actions = activeGroupObj?.actions ?? [];
  const grantedInModule = actions.filter(a => displayedKeys.includes(a.key)).length;
  const notGrantedInModule = actions.length - grantedInModule;

  const toggleCap = (cap: Capability) => {
    if (!isEditable) return;
    if (!cap.assignable && cap.key !== "roles.manage") return;
    const exists = localActionKeys.includes(cap.key);
    const next = exists
      ? localActionKeys.filter(k => k !== cap.key)
      : [...localActionKeys, cap.key];
    onChangeLocalActionKeys(next);
  };

  return (
    <View style={styles.container}>
      {/* Selectors */}
      <View style={styles.controlsCard}>
        <Text style={styles.controlLabel}>ROLE</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setRolePickerOpen(true)}
          style={styles.dropdownBtn}
        >
          <Text style={styles.dropdownText} numberOfLines={1}>
            {selectedRole ? selectedRole.name : "None"}
          </Text>
          <IconChevronDown size={16} color="#64748B" />
        </Pressable>

        <Text style={[styles.controlLabel, { marginTop: 8 }]}>SELECTED MODULE</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setModulePickerOpen(true)}
          style={styles.dropdownBtn}
        >
          <Text style={styles.dropdownText} numberOfLines={1}>
            {activeGroupObj
              ? `${activeGroupObj.group} (${activeGroupObj.actions.length} actions)`
              : "Select module"}
          </Text>
          <IconChevronDown size={16} color="#64748B" />
        </Pressable>
      </View>

      {/* 4 Summary Boxes */}
      <View style={styles.summaryGrid}>
        <View style={styles.summaryBox}>
          <Text style={styles.summaryLabel}>Module</Text>
          <Text style={styles.summaryValueText} numberOfLines={1}>
            {activeGroupObj?.group ?? "—"}
          </Text>
        </View>
        <View style={styles.summaryBox}>
          <Text style={styles.summaryLabel}>Total Actions</Text>
          <Text style={styles.summaryValueNum}>{actions.length}</Text>
        </View>
        <View style={[styles.summaryBox, styles.summaryBoxGreen]}>
          <Text style={[styles.summaryLabel, { color: "#166534" }]}>Granted</Text>
          <Text style={[styles.summaryValueNum, { color: "#15803D" }]}>{grantedInModule}</Text>
        </View>
        <View style={styles.summaryBox}>
          <Text style={styles.summaryLabel}>Not Granted</Text>
          <Text style={styles.summaryValueNum}>{notGrantedInModule}</Text>
        </View>
      </View>

      {isProtected && (
        <View style={styles.protectedBanner}>
          <IconShieldAlert size={16} color="#92400E" />
          <Text style={styles.protectedBannerText}>
            Protected system role permissions are policy-defined and cannot be altered here.
          </Text>
        </View>
      )}

      {/* Module Capability Cards */}
      <View style={styles.capList}>
        {actions.map(cap => {
          const isGranted = displayedKeys.includes(cap.key);
          const locked = !cap.assignable && cap.key !== "roles.manage";
          const canToggle = isEditable && !locked;

          return (
            <Pressable
              key={cap.key}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isGranted, disabled: !canToggle }}
              disabled={!canToggle}
              onPress={() => toggleCap(cap)}
              style={[styles.capCard, isGranted && styles.capCardGranted]}
            >
              <View style={styles.capMain}>
                <View style={styles.capBadgeRow}>
                  <View style={[styles.statusBadge, isGranted ? styles.badgeAllowed : styles.badgeDenied]}>
                    <Text style={[styles.statusBadgeText, isGranted ? styles.textAllowed : styles.textDenied]}>
                      {isGranted ? "Allowed" : "Not Granted"}
                    </Text>
                  </View>
                  {cap.sensitive && (
                    <View style={styles.sensitiveBadge}>
                      <Text style={styles.sensitiveText}>Sensitive</Text>
                    </View>
                  )}
                  {locked && (
                    <View style={styles.sysBadge}>
                      <IconLock size={11} color="#64748B" />
                      <Text style={styles.sysText}>System Managed</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.capLabel}>{cap.businessLabel}</Text>
                <Text style={styles.capKey}>{cap.key}</Text>
              </View>

              <View style={styles.toggleCol}>
                {locked ? (
                  <IconLock size={18} color="#94A3B8" />
                ) : isGranted ? (
                  <IconCheckboxChecked size={24} />
                ) : (
                  <IconCheckboxUnchecked size={24} />
                )}
                <Text style={styles.toggleLabel}>{isGranted ? "Granted" : "Grant"}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Unsaved Footer */}
      {hasUnsavedChanges && isEditable && (
        <View style={styles.unsavedBar}>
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
              {saving ? "Saving…" : "Apply Module Permission Changes"}
            </Text>
          </Pressable>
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
              {roles.map(r => (
                <Pressable
                  key={r.roleRef}
                  onPress={() => {
                    setRolePickerOpen(false);
                    onSelectRole(r.roleRef);
                  }}
                  style={[
                    styles.pickerRow,
                    selectedRole?.roleRef === r.roleRef && styles.pickerRowSelected
                  ]}
                >
                  <Text
                    style={[
                      styles.pickerText,
                      selectedRole?.roleRef === r.roleRef && styles.pickerTextSelected
                    ]}
                  >
                    {r.name}
                  </Text>
                  {selectedRole?.roleRef === r.roleRef && <IconCheck size={16} color="#1D4ED8" />}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Module Picker Modal */}
      <Modal
        visible={modulePickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModulePickerOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModulePickerOpen(false)} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Module</Text>
              <Pressable onPress={() => setModulePickerOpen(false)} style={styles.modalClose}>
                <IconClose size={18} color="#475569" />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {groups.map(g => (
                <Pressable
                  key={g.group}
                  onPress={() => {
                    setSelectedGroup(g.group);
                    setModulePickerOpen(false);
                  }}
                  style={[
                    styles.pickerRow,
                    activeGroupObj?.group === g.group && styles.pickerRowSelected
                  ]}
                >
                  <Text
                    style={[
                      styles.pickerText,
                      activeGroupObj?.group === g.group && styles.pickerTextSelected
                    ]}
                  >
                    {g.group} ({g.actions.length} actions)
                  </Text>
                  {activeGroupObj?.group === g.group && <IconCheck size={16} color="#1D4ED8" />}
                </Pressable>
              ))}
            </ScrollView>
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
  dropdownText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "600",
    color: "#0F172A"
  },
  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  summaryBox: {
    width: "48.5%",
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 10,
    gap: 2
  },
  summaryBoxGreen: {
    backgroundColor: "#F0FDF4",
    borderColor: "#BBF7D0"
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748B"
  },
  summaryValueText: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#0F172A"
  },
  summaryValueNum: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A"
  },
  protectedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#F59E0B",
    borderRadius: 10,
    padding: 10
  },
  protectedBannerText: {
    flex: 1,
    fontSize: 12,
    color: "#92400E"
  },
  capList: {
    gap: 8
  },
  capCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    gap: 10
  },
  capCardGranted: {
    borderColor: "#BFDBFE",
    backgroundColor: "#F8FAFF"
  },
  capMain: {
    flex: 1,
    minWidth: 0,
    gap: 4
  },
  capBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8
  },
  badgeAllowed: {
    backgroundColor: "#DCFCE7"
  },
  badgeDenied: {
    backgroundColor: "#F1F5F9"
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontWeight: "700"
  },
  textAllowed: {
    color: "#166534"
  },
  textDenied: {
    color: "#64748B"
  },
  sensitiveBadge: {
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8
  },
  sensitiveText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#DC2626"
  },
  sysBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8
  },
  sysText: {
    fontSize: 10.5,
    fontWeight: "600",
    color: "#64748B"
  },
  capLabel: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0F172A"
  },
  capKey: {
    fontSize: 11,
    color: "#64748B",
    fontFamily: "monospace"
  },
  toggleCol: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 50,
    gap: 2
  },
  toggleLabel: {
    fontSize: 10.5,
    fontWeight: "600",
    color: "#475569"
  },
  unsavedBar: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#93C5FD",
    borderRadius: 12,
    padding: 12
  },
  resetBtn: {
    flex: 1,
    minHeight: 46,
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
    flex: 2.2,
    minHeight: 46,
    borderRadius: 10,
    backgroundColor: "#1D4ED8",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10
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
  }
});
