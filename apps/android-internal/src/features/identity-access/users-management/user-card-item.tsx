import React, { useState } from "react";
import { View, Text, Pressable, StyleSheet, Modal } from "react-native";
import type { CG01AccountView } from "@careganga/api-contracts";
import {
  accountStatusLabel,
  formatEmployeeId,
  formatDisplayDate,
  formatDepartmentDesignation,
  formatEmploymentType,
  formatJoiningAndLevel,
  getInitials,
  getAvatarColor,
  type ViewDensity
} from "./users-management-types";
import {
  IconMail,
  IconPhone,
  IconEye,
  IconEdit,
  IconMoreVertical,
  IconShield,
  IconUserX,
  IconUserCheck,
  IconTrash2,
  IconCheck,
  IconX
} from "./users-management-icons";

export interface UserCardItemProps {
  account: CG01AccountView;
  density?: ViewDensity;
  selected?: boolean;
  onToggleSelect?: (accountRef: string) => void;
  canAssign: boolean;
  canStatus: boolean;
  onViewDetails: (account: CG01AccountView) => void;
  onEditAccount: (account: CG01AccountView) => void;
  onAssignRole: (account: CG01AccountView) => void;
  onStatusChange: (account: CG01AccountView, newStatus: "ACTIVE" | "SUSPENDED" | "DEACTIVATED") => void;
  onDeleteAccount: (account: CG01AccountView) => void;
}

export function UserCardItem({
  account,
  density = "comfortable",
  selected = false,
  onToggleSelect,
  canAssign,
  canStatus,
  onViewDetails,
  onEditAccount,
  onAssignRole,
  onStatusChange,
  onDeleteAccount
}: UserCardItemProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const initials = getInitials(account.displayName);
  const avatarColor = getAvatarColor(account.displayName);
  const empId = formatEmployeeId(account);
  const isProtected = account.roleProtected === true;
  const isDeactivated = account.status === "DEACTIVATED";
  const isSuspended = account.status === "SUSPENDED";
  const isCompact = density === "compact";

  const statusColors =
    account.status === "ACTIVE"
      ? { bg: "#DCFCE7", text: "#166534", dot: "#16A34A" }
      : account.status === "SUSPENDED"
      ? { bg: "#FEF3C7", text: "#92400E", dot: "#D97706" }
      : { bg: "#FEE2E2", text: "#991B1B", dot: "#DC2626" };

  const deptDesig = formatDepartmentDesignation(account);
  const empType = formatEmploymentType(account);
  const joinAndLevel = formatJoiningAndLevel(account);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View details for ${account.displayName}`}
      onPress={() => onViewDetails(account)}
      style={({ pressed }) => [
        styles.card,
        isCompact && styles.cardCompact,
        selected && styles.cardSelected,
        pressed && styles.cardPressed
      ]}
    >
      {/* Top Row: Checkbox + Avatar + Full Name + Status Pill + 3-Dot Menu */}
      <View style={styles.topRow}>
        {onToggleSelect && (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={`Select ${account.displayName}`}
            onPress={e => {
              e.stopPropagation?.();
              onToggleSelect(account.accountRef);
            }}
            style={styles.checkboxHitTarget}
          >
            <View style={[styles.checkboxBox, selected && styles.checkboxBoxChecked]}>
              {selected && <IconCheck size={12} color="#FFFFFF" />}
            </View>
          </Pressable>
        )}

        <View style={[styles.avatar, isCompact && styles.avatarCompact, { backgroundColor: avatarColor.bg }]}>
          <Text style={[styles.avatarText, isCompact && styles.avatarTextCompact, { color: avatarColor.text }]}>
            {initials}
          </Text>
        </View>

        <View style={styles.nameBlock}>
          <Text style={styles.displayName} numberOfLines={1}>
            {account.displayName}
          </Text>
          <View style={styles.inlineStatusRow}>
            <View style={[styles.statusPill, { backgroundColor: statusColors.bg }]}>
              <View style={[styles.statusDot, { backgroundColor: statusColors.dot }]} />
              <Text style={[styles.statusText, { color: statusColors.text }]}>
                {accountStatusLabel(account.status)}
              </Text>
            </View>
            <View style={styles.empIdPill}>
              <Text style={styles.empIdText} numberOfLines={1}>
                {empId}
              </Text>
            </View>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`More actions for ${account.displayName}`}
          onPress={e => {
            e.stopPropagation?.();
            setMenuOpen(true);
          }}
          style={styles.moreMenuBtn}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        >
          <IconMoreVertical size={18} color="#475569" />
        </Pressable>
      </View>

      {/* Contact Row */}
      <View style={styles.contactRow}>
        <View style={styles.contactItem}>
          <IconMail size={13} color="#64748B" />
          <Text style={styles.contactText} numberOfLines={1}>
            {account.email || account.phone || "Mobile login"}
          </Text>
        </View>
        {!!account.phone && !!account.email && (
          <View style={styles.contactItem}>
            <IconPhone size={13} color="#64748B" />
            <Text style={styles.contactText} numberOfLines={1}>
              {account.phone}
            </Text>
          </View>
        )}
      </View>

      {/* Metadata 2-Column Grid (Always visible in Comfortable/Card; condensed in Compact) */}
      {isCompact ? (
        <View style={styles.compactMetaRow}>
          <View style={[styles.roleBadge, isProtected && styles.roleBadgeProtected]}>
            <Text style={[styles.roleBadgeText, isProtected && styles.roleBadgeTextProtected]} numberOfLines={1}>
              {account.roleName || "Unassigned"}
            </Text>
          </View>
          <Text style={styles.compactDateText} numberOfLines={1}>
            Reg. {formatDisplayDate(account.createdAt)}
          </Text>
        </View>
      ) : (
        <View style={styles.metaGrid}>
          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>ROLE</Text>
            <View style={[styles.roleBadge, isProtected && styles.roleBadgeProtected]}>
              <Text style={[styles.roleBadgeText, isProtected && styles.roleBadgeTextProtected]} numberOfLines={1}>
                {account.roleName || "Unassigned"}
              </Text>
            </View>
          </View>

          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>DEPT &amp; DESIGNATION</Text>
            <Text style={styles.metaValue} numberOfLines={1}>
              {deptDesig}
            </Text>
          </View>

          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>EMPLOYMENT TYPE</Text>
            <Text style={styles.metaValue} numberOfLines={1}>
              {empType}
            </Text>
          </View>

          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>JOINING &amp; LEVEL</Text>
            <Text style={styles.metaValue} numberOfLines={1}>
              {joinAndLevel !== "—" ? joinAndLevel : `Reg. ${formatDisplayDate(account.createdAt)}`}
            </Text>
          </View>
        </View>
      )}

      {/* Row Action Bottom Sheet Modal */}
      <Modal
        visible={menuOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setMenuOpen(false)}
      >
        <View style={styles.sheetBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} />
          <View style={styles.sheetCard}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={styles.sheetHeaderInfo}>
                <Text style={styles.sheetTitle} numberOfLines={1}>
                  {account.displayName}
                </Text>
                <Text style={styles.sheetSub} numberOfLines={1}>
                  {account.roleName || "Unassigned"} • {empId}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close action menu"
                onPress={() => setMenuOpen(false)}
                style={styles.sheetCloseBtn}
              >
                <IconX size={18} color="#475569" />
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setMenuOpen(false);
                onViewDetails(account);
              }}
              style={styles.sheetActionRow}
            >
              <IconEye size={18} color="#2563EB" />
              <Text style={styles.sheetActionText}>View Full Profile &amp; Details</Text>
            </Pressable>

            {!isProtected && (canAssign || canStatus) && !isDeactivated && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMenuOpen(false);
                  onEditAccount(account);
                }}
                style={styles.sheetActionRow}
              >
                <IconEdit size={18} color="#1D4ED8" />
                <Text style={styles.sheetActionText}>Edit User &amp; Status</Text>
              </Pressable>
            )}

            {!isProtected && canAssign && !isDeactivated && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMenuOpen(false);
                  onAssignRole(account);
                }}
                style={styles.sheetActionRow}
              >
                <IconShield size={18} color="#4F46E5" />
                <Text style={styles.sheetActionText}>Assign / Change Role</Text>
              </Pressable>
            )}

            {!isProtected && canStatus && !isDeactivated && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMenuOpen(false);
                  onStatusChange(account, isSuspended ? "ACTIVE" : "SUSPENDED");
                }}
                style={styles.sheetActionRow}
              >
                {isSuspended ? (
                  <>
                    <IconUserCheck size={18} color="#059669" />
                    <Text style={[styles.sheetActionText, { color: "#059669" }]}>
                      Reactivate Account
                    </Text>
                  </>
                ) : (
                  <>
                    <IconUserX size={18} color="#D97706" />
                    <Text style={[styles.sheetActionText, { color: "#D97706" }]}>
                      Suspend Account
                    </Text>
                  </>
                )}
              </Pressable>
            )}

            {!isProtected && canStatus && !isDeactivated && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMenuOpen(false);
                  onDeleteAccount(account);
                }}
                style={[styles.sheetActionRow, styles.sheetActionDanger]}
              >
                <IconTrash2 size={18} color="#DC2626" />
                <Text style={[styles.sheetActionText, { color: "#DC2626" }]}>
                  Deactivate / Delete Account
                </Text>
              </Pressable>
            )}

            {isProtected && (
              <View style={styles.protectedNote}>
                <Text style={styles.protectedNoteText}>
                  Protected Super Admin account — role and status modifications are restricted.
                </Text>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
    gap: 10
  },
  cardCompact: {
    padding: 11,
    gap: 7
  },
  cardSelected: {
    borderColor: "#2563EB",
    backgroundColor: "#F8FAFF"
  },
  cardPressed: {
    opacity: 0.96
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  checkboxHitTarget: {
    width: 36,
    height: 40,
    alignItems: "center",
    justifyContent: "center"
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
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
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0
  },
  avatarCompact: {
    width: 34,
    height: 34,
    borderRadius: 17
  },
  avatarText: {
    fontSize: 14,
    fontWeight: "800"
  },
  avatarTextCompact: {
    fontSize: 12
  },
  nameBlock: {
    flex: 1,
    minWidth: 0,
    gap: 4
  },
  displayName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A"
  },
  inlineStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3
  },
  statusText: {
    fontSize: 11,
    fontWeight: "700"
  },
  empIdPill: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8
  },
  empIdText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569"
  },
  moreMenuBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center"
  },
  contactRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    paddingLeft: 2
  },
  contactItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    maxWidth: "100%"
  },
  contactText: {
    fontSize: 12.5,
    color: "#475569",
    fontWeight: "500",
    flexShrink: 1
  },
  metaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    padding: 10,
    gap: 10,
    borderWidth: 1,
    borderColor: "#F1F5F9"
  },
  metaCell: {
    width: "47%",
    minWidth: 0,
    gap: 3
  },
  metaLabel: {
    fontSize: 9.5,
    fontWeight: "700",
    color: "#94A3B8",
    letterSpacing: 0.4
  },
  metaValue: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155"
  },
  roleBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    maxWidth: "100%"
  },
  roleBadgeProtected: {
    backgroundColor: "#FEF3C7"
  },
  roleBadgeText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#1D4ED8"
  },
  roleBadgeTextProtected: {
    color: "#92400E"
  },
  compactMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  compactDateText: {
    fontSize: 11.5,
    color: "#64748B",
    fontWeight: "500"
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end"
  },
  sheetCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 26,
    gap: 4
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginBottom: 10
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 12,
    marginBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0"
  },
  sheetHeaderInfo: {
    flex: 1,
    minWidth: 0
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A"
  },
  sheetSub: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2
  },
  sheetCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center"
  },
  sheetActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 50,
    paddingHorizontal: 10,
    borderRadius: 12
  },
  sheetActionDanger: {
    marginTop: 4,
    backgroundColor: "#FEF2F2"
  },
  sheetActionText: {
    fontSize: 14.5,
    fontWeight: "600",
    color: "#0F172A"
  },
  protectedNote: {
    marginTop: 6,
    padding: 12,
    borderRadius: 10,
    backgroundColor: "#FFFBEB"
  },
  protectedNoteText: {
    fontSize: 12,
    color: "#92400E",
    lineHeight: 17
  }
});
