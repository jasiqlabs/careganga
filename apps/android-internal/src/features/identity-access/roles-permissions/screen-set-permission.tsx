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
  IconClose,
  IconRadioChecked,
  IconRadioUnchecked,
  IconShieldAlert,
  IconLock
} from "./roles-permissions-icons";
import type { Role, Group } from "./roles-permissions-types";

export interface ScreenSetPermissionProps {
  roles: Role[];
  selectedRole: Role | null;
  groups: Group[];
  hasUnsavedChanges: boolean;
  canManage: boolean;
  saving: boolean;
  onSelectRole: (roleRef: string) => void;
  onApplySinglePermission: (role: Role, nextKeys: string[]) => void;
}

export function ScreenSetPermission({
  roles,
  selectedRole,
  groups,
  hasUnsavedChanges,
  canManage,
  saving,
  onSelectRole,
  onApplySinglePermission
}: ScreenSetPermissionProps) {
  const [selectedGroup, setSelectedGroup] = useState<string>(groups[0]?.group ?? "");
  const [selectedCapKey, setSelectedCapKey] = useState<string>(groups[0]?.actions[0]?.key ?? "");
  const [grantMode, setGrantMode] = useState<"grant" | "revoke">("grant");

  const [rolePickerOpen, setRolePickerOpen] = useState(false);
  const [groupPickerOpen, setGroupPickerOpen] = useState(false);
  const [capPickerOpen, setCapPickerOpen] = useState(false);

  useEffect(() => {
    if (groups.length > 0 && !groups.some(g => g.group === selectedGroup)) {
      setSelectedGroup(groups[0].group);
    }
  }, [groups, selectedGroup]);

  const activeGroupObj = useMemo(
    () => groups.find(g => g.group === selectedGroup) ?? groups[0] ?? null,
    [groups, selectedGroup]
  );

  const capabilities = useMemo(() => activeGroupObj?.actions ?? [], [activeGroupObj]);

  useEffect(() => {
    if (capabilities.length > 0 && !capabilities.some(c => c.key === selectedCapKey)) {
      setSelectedCapKey(capabilities[0].key);
    }
  }, [capabilities, selectedCapKey]);

  const activeCap = useMemo(
    () => capabilities.find(c => c.key === selectedCapKey) ?? capabilities[0] ?? null,
    [capabilities, selectedCapKey]
  );

  const isProtected = Boolean(selectedRole?.protected);
  const isRetired = Boolean(selectedRole && !selectedRole.active);
  const isCurrentlyGranted = Boolean(
    selectedRole && activeCap && (isProtected || selectedRole.actionKeys.includes(activeCap.key))
  );
  const locked = Boolean(activeCap && !activeCap.assignable && activeCap.key !== "roles.manage");

  useEffect(() => {
    setGrantMode(isCurrentlyGranted ? "revoke" : "grant");
  }, [isCurrentlyGranted, activeCap?.key, selectedRole?.roleRef]);

  const canSubmit =
    Boolean(selectedRole && activeCap && canManage && !isProtected && !isRetired && !locked && !saving) &&
    !hasUnsavedChanges;

  const handleApply = () => {
    if (!selectedRole || !activeCap || !canSubmit) return;
    const base = selectedRole.actionKeys ?? [];
    const next =
      grantMode === "grant"
        ? Array.from(new Set([...base, activeCap.key]))
        : base.filter(k => k !== activeCap.key);
    onApplySinglePermission(selectedRole, next);
  };

  return (
    <View style={styles.container}>
      <View style={styles.formCard}>
        <Text style={styles.label}>TARGET ROLE</Text>
        <Pressable onPress={() => setRolePickerOpen(true)} style={styles.dropdownBtn}>
          <Text style={styles.dropdownText} numberOfLines={1}>
            {selectedRole ? selectedRole.name : "Select Role"}
          </Text>
          <IconChevronDown size={16} color="#64748B" />
        </Pressable>

        <Text style={styles.label}>SELECT MODULE GROUP</Text>
        <Pressable onPress={() => setGroupPickerOpen(true)} style={styles.dropdownBtn}>
          <Text style={styles.dropdownText} numberOfLines={1}>
            {activeGroupObj?.group ?? "Select Module"}
          </Text>
          <IconChevronDown size={16} color="#64748B" />
        </Pressable>

        <Text style={styles.label}>SELECT PERMISSION ACTION</Text>
        <Pressable onPress={() => setCapPickerOpen(true)} style={styles.dropdownBtn}>
          <Text style={styles.dropdownText} numberOfLines={1}>
            {activeCap ? activeCap.businessLabel : "Select Action"}
          </Text>
          <IconChevronDown size={16} color="#64748B" />
        </Pressable>
      </View>

      {/* Current Status Box */}
      {activeCap && (
        <View style={styles.statusBox}>
          <View style={styles.statusTopRow}>
            <Text style={styles.statusTitle}>{activeCap.businessLabel}</Text>
            <View
              style={[
                styles.statusBadge,
                isCurrentlyGranted ? styles.badgeGranted : styles.badgeRevoked
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  isCurrentlyGranted ? styles.textGranted : styles.textRevoked
                ]}
              >
                {isCurrentlyGranted ? "Currently Granted" : "Currently Revoked / Not Granted"}
              </Text>
            </View>
          </View>
          <Text style={styles.capKeyText}>{activeCap.key}</Text>

          {locked ? (
            <View style={styles.lockRow}>
              <IconLock size={14} color="#64748B" />
              <Text style={styles.lockText}>System-managed capability cannot be toggled.</Text>
            </View>
          ) : (
            <View style={styles.radioGroup}>
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: grantMode === "grant" }}
                disabled={isProtected || isRetired}
                onPress={() => setGrantMode("grant")}
                style={[styles.radioBtn, grantMode === "grant" && styles.radioBtnActive]}
              >
                {grantMode === "grant" ? (
                  <IconRadioChecked size={18} />
                ) : (
                  <IconRadioUnchecked size={18} />
                )}
                <Text style={styles.radioLabel}>Grant Permission</Text>
              </Pressable>

              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: grantMode === "revoke" }}
                disabled={isProtected || isRetired}
                onPress={() => setGrantMode("revoke")}
                style={[styles.radioBtn, grantMode === "revoke" && styles.radioBtnActive]}
              >
                {grantMode === "revoke" ? (
                  <IconRadioChecked size={18} />
                ) : (
                  <IconRadioUnchecked size={18} />
                )}
                <Text style={styles.radioLabel}>Revoke Permission</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {hasUnsavedChanges && (
        <View style={styles.warnBanner}>
          <IconShieldAlert size={16} color="#92400E" />
          <Text style={styles.warnText}>
            Save or discard your matrix changes before applying a single permission.
          </Text>
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        disabled={!canSubmit}
        onPress={handleApply}
        style={[styles.applyBtn, !canSubmit && styles.applyBtnDisabled]}
      >
        <Text style={styles.applyBtnText}>
          {saving ? "Applying…" : "Apply Permission Change"}
        </Text>
      </Pressable>

      {/* Modals for Role, Group, Capability */}
      <Modal visible={rolePickerOpen} transparent animationType="slide" onRequestClose={() => setRolePickerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setRolePickerOpen(false)} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Target Role</Text>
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
                  style={[styles.pickerRow, selectedRole?.roleRef === r.roleRef && styles.pickerRowSelected]}
                >
                  <Text style={styles.pickerText}>{r.name}</Text>
                  {selectedRole?.roleRef === r.roleRef && <IconCheck size={16} color="#1D4ED8" />}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={groupPickerOpen} transparent animationType="slide" onRequestClose={() => setGroupPickerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setGroupPickerOpen(false)} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Module Group</Text>
              <Pressable onPress={() => setGroupPickerOpen(false)} style={styles.modalClose}>
                <IconClose size={18} color="#475569" />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {groups.map(g => (
                <Pressable
                  key={g.group}
                  onPress={() => {
                    setSelectedGroup(g.group);
                    setGroupPickerOpen(false);
                  }}
                  style={[styles.pickerRow, activeGroupObj?.group === g.group && styles.pickerRowSelected]}
                >
                  <Text style={styles.pickerText}>{g.group}</Text>
                  {activeGroupObj?.group === g.group && <IconCheck size={16} color="#1D4ED8" />}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={capPickerOpen} transparent animationType="slide" onRequestClose={() => setCapPickerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCapPickerOpen(false)} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Permission Action</Text>
              <Pressable onPress={() => setCapPickerOpen(false)} style={styles.modalClose}>
                <IconClose size={18} color="#475569" />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {capabilities.map(c => (
                <Pressable
                  key={c.key}
                  onPress={() => {
                    setSelectedCapKey(c.key);
                    setCapPickerOpen(false);
                  }}
                  style={[styles.pickerRow, activeCap?.key === c.key && styles.pickerRowSelected]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickerText}>{c.businessLabel}</Text>
                    <Text style={styles.pickerSub}>{c.key}</Text>
                  </View>
                  {activeCap?.key === c.key && <IconCheck size={16} color="#1D4ED8" />}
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
  formCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    gap: 8
  },
  label: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.5,
    marginTop: 4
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
  statusBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    gap: 8
  },
  statusTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A"
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8
  },
  badgeGranted: {
    backgroundColor: "#DCFCE7"
  },
  badgeRevoked: {
    backgroundColor: "#FEF2F2"
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: "700"
  },
  textGranted: {
    color: "#166534"
  },
  textRevoked: {
    color: "#991B1B"
  },
  capKeyText: {
    fontSize: 11.5,
    color: "#64748B",
    fontFamily: "monospace"
  },
  lockRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingTop: 4
  },
  lockText: {
    fontSize: 12,
    color: "#64748B"
  },
  radioGroup: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4
  },
  radioBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC"
  },
  radioBtnActive: {
    borderColor: "#2563EB",
    backgroundColor: "#EFF6FF"
  },
  radioLabel: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#0F172A"
  },
  warnBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#F59E0B",
    borderRadius: 10,
    padding: 10
  },
  warnText: {
    flex: 1,
    fontSize: 12,
    color: "#92400E"
  },
  applyBtn: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#1D4ED8",
    alignItems: "center",
    justifyContent: "center"
  },
  applyBtnDisabled: {
    backgroundColor: "#93C5FD"
  },
  applyBtnText: {
    fontSize: 14,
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
  pickerSub: {
    fontSize: 11,
    color: "#64748B",
    fontFamily: "monospace",
    marginTop: 2
  }
});
