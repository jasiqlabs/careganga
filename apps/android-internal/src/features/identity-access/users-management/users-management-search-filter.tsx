import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Modal,
  ScrollView,
  ActivityIndicator
} from "react-native";
import {
  IconSearch,
  IconX,
  IconSlidersHorizontal,
  IconCheck,
  IconDownload,
  IconChevronDown
} from "./users-management-icons";
import type { KpiFilterKey } from "./users-management-types";

export interface UsersSearchFilterProps {
  search: string;
  onSearchChange: (text: string) => void;
  onSubmitSearch: (keyword: string) => void;
  filter: string;
  roleFilter: string;
  roles: Array<{ value: string; label: string }>;
  rolesTruncated?: boolean;
  activeKpi?: KpiFilterKey;
  onClearKpi?: () => void;
  onFilterChange: (newStatus: string, newRole: string) => void;
  onResetAll: () => void;
  onExportCsv?: () => void;
  exporting?: boolean;
  loading?: boolean;
}

export function UsersSearchFilter({
  search,
  onSearchChange,
  onSubmitSearch,
  filter,
  roleFilter,
  roles,
  rolesTruncated = false,
  activeKpi = "all",
  onClearKpi,
  onFilterChange,
  onResetAll,
  onExportCsv,
  exporting = false,
  loading = false
}: UsersSearchFilterProps) {
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState(filter);
  const [draftRole, setDraftRole] = useState(roleFilter);
  const [showMoreDirectoryFilters, setShowMoreDirectoryFilters] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirstMount = useRef(true);

  useEffect(() => {
    setDraftStatus(filter);
  }, [filter]);

  useEffect(() => {
    setDraftRole(roleFilter);
  }, [roleFilter]);

  // Instant debounced keyword filtering
  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onSubmitSearch(search);
    }, 350);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const statusOptions = [
    { id: "all", label: "All Statuses", dot: "#64748B" },
    { id: "ACTIVE", label: "Active", dot: "#16A34A" },
    { id: "SUSPENDED", label: "Suspended", dot: "#D97706" },
    { id: "DEACTIVATED", label: "Deactivated", dot: "#DC2626" }
  ];

  const activeFilterCount =
    (filter !== "all" ? 1 : 0) +
    (roleFilter !== "all" ? 1 : 0) +
    (activeKpi === "ASSIGNED" || activeKpi === "NEW_THIS_MONTH" ? 1 : 0);

  const selectedRoleLabel =
    roleFilter === "all"
      ? null
      : roles.find(r => r.value === roleFilter)?.label ?? "Selected Role";

  const selectedStatusLabel =
    filter === "all"
      ? null
      : statusOptions.find(s => s.id === filter)?.label ?? filter;

  const kpiBadgeLabel =
    activeKpi === "ASSIGNED"
      ? "Assigned Roles Only"
      : activeKpi === "NEW_THIS_MONTH"
      ? "New This Month"
      : null;

  return (
    <View style={styles.wrapper}>
      {/* Sticky Search Input + Filter & Export Row */}
      <View style={styles.searchRow}>
        <View style={styles.searchInputWrap}>
          <IconSearch size={18} color="#64748B" />
          <TextInput
            value={search}
            onChangeText={onSearchChange}
            onSubmitEditing={() => {
              if (debounceRef.current) clearTimeout(debounceRef.current);
              onSubmitSearch(search);
            }}
            placeholder="Search staff by name, mobile, email..."
            placeholderTextColor="#94A3B8"
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.searchInput}
            accessibilityLabel="Search staff by name, mobile, email"
          />
          {search.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search text"
              onPress={() => {
                if (debounceRef.current) clearTimeout(debounceRef.current);
                onSearchChange("");
                onSubmitSearch("");
              }}
              style={styles.clearBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <IconX size={15} color="#475569" />
            </Pressable>
          )}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open filters${activeFilterCount > 0 ? `, ${activeFilterCount} active` : ""}`}
          onPress={() => {
            setDraftStatus(filter);
            setDraftRole(roleFilter);
            setFilterModalOpen(true);
          }}
          style={[styles.iconActionBtn, activeFilterCount > 0 && styles.iconActionBtnActive]}
        >
          <IconSlidersHorizontal size={18} color={activeFilterCount > 0 ? "#1D4ED8" : "#475569"} />
          {activeFilterCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{activeFilterCount}</Text>
            </View>
          )}
        </Pressable>

        {onExportCsv && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Export staff directory to CSV"
            onPress={onExportCsv}
            disabled={loading || exporting}
            style={[styles.iconActionBtn, (loading || exporting) && styles.iconActionBtnDisabled]}
          >
            {exporting ? (
              <ActivityIndicator size="small" color="#2563EB" />
            ) : (
              <IconDownload size={18} color="#475569" />
            )}
          </Pressable>
        )}
      </View>

      {/* Active Filter Chips */}
      {(selectedStatusLabel || selectedRoleLabel || kpiBadgeLabel || search.trim().length > 0) && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {selectedStatusLabel && (
            <Pressable
              accessibilityRole="button"
              onPress={() => onFilterChange("all", roleFilter)}
              style={styles.activeChip}
            >
              <Text style={styles.activeChipText}>Status: {selectedStatusLabel}</Text>
              <IconX size={12} color="#1D4ED8" />
            </Pressable>
          )}
          {selectedRoleLabel && (
            <Pressable
              accessibilityRole="button"
              onPress={() => onFilterChange(filter, "all")}
              style={styles.activeChip}
            >
              <Text style={styles.activeChipText}>Role: {selectedRoleLabel}</Text>
              <IconX size={12} color="#1D4ED8" />
            </Pressable>
          )}
          {kpiBadgeLabel && (
            <Pressable
              accessibilityRole="button"
              onPress={() => onClearKpi?.()}
              style={styles.activeChip}
            >
              <Text style={styles.activeChipText}>{kpiBadgeLabel}</Text>
              <IconX size={12} color="#1D4ED8" />
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={onResetAll}
            style={styles.clearAllChip}
          >
            <Text style={styles.clearAllChipText}>Clear All</Text>
          </Pressable>
        </ScrollView>
      )}

      {/* Filter Selection Bottom Sheet Modal */}
      <Modal
        visible={filterModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setFilterModalOpen(false)} />
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Advanced Digital Search</Text>
                <Text style={styles.modalSubtitle}>Filter staff accounts by status or role</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close filters"
                onPress={() => setFilterModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <IconX size={20} color="#475569" />
              </Pressable>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              {/* Status Section */}
              <Text style={styles.sectionLabel}>ACCOUNT STATUS</Text>
              <View style={styles.pillGrid}>
                {statusOptions.map(opt => {
                  const isSelected = draftStatus === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      accessibilityRole="button"
                      onPress={() => setDraftStatus(opt.id)}
                      style={[styles.statusPillBtn, isSelected && styles.statusPillBtnActive]}
                    >
                      <View style={[styles.dot, { backgroundColor: opt.dot }]} />
                      <Text style={[styles.statusPillText, isSelected && styles.statusPillTextActive]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Role / Designation Level Section */}
              <Text style={[styles.sectionLabel, { marginTop: 18 }]}>ROLE / DESIGNATION LEVEL</Text>
              {rolesTruncated && (
                <Text style={styles.truncatedNote}>First 200 assigned roles shown.</Text>
              )}
              <View style={styles.optionsList}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setDraftRole("all")}
                  style={[styles.optionRow, draftRole === "all" && styles.optionRowSelected]}
                >
                  <Text style={[styles.optionText, draftRole === "all" && styles.optionTextSelected]}>
                    All Roles
                  </Text>
                  {draftRole === "all" && <IconCheck size={16} color="#1D4ED8" />}
                </Pressable>
                {roles.map(r => {
                  const isSelected = draftRole === r.value;
                  return (
                    <Pressable
                      key={r.value}
                      accessibilityRole="button"
                      onPress={() => setDraftRole(r.value)}
                      style={[styles.optionRow, isSelected && styles.optionRowSelected]}
                    >
                      <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>
                        {r.label}
                      </Text>
                      {isSelected && <IconCheck size={16} color="#1D4ED8" />}
                    </Pressable>
                  );
                })}
              </View>

              {/* Collapsible Directory Filters Notice (100% Web Parity) */}
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowMoreDirectoryFilters(v => !v)}
                style={styles.moreFiltersToggle}
              >
                <Text style={styles.moreFiltersToggleText}>
                  {showMoreDirectoryFilters ? "Hide Directory Filters" : "More Directory Filters"}
                </Text>
                <IconChevronDown size={14} color="#475569" />
              </Pressable>

              {showMoreDirectoryFilters && (
                <View style={styles.directoryInfoBox}>
                  <Text style={styles.directoryInfoText}>
                    Employee ID, Employee Type, Employment Type, Department, Designation, State, District,
                    Branch / Office, and Joined Between filters use the authorized Employee Directory.
                  </Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setDraftStatus("all");
                  setDraftRole("all");
                  setFilterModalOpen(false);
                  onFilterChange("all", "all");
                }}
                style={styles.resetBtn}
              >
                <Text style={styles.resetBtnText}>Clear All</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setFilterModalOpen(false);
                  onFilterChange(draftStatus, draftRole);
                }}
                style={styles.applyBtn}
              >
                <Text style={styles.applyBtnText}>Apply Filters</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
    gap: 8
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 12,
    minHeight: 48,
    gap: 8
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#0F172A",
    paddingVertical: 8
  },
  clearBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center"
  },
  iconActionBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  iconActionBtnActive: {
    borderColor: "#2563EB",
    backgroundColor: "#EFF6FF"
  },
  iconActionBtnDisabled: {
    opacity: 0.55
  },
  badge: {
    position: "absolute",
    top: 6,
    right: 6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700"
  },
  chipsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 2
  },
  activeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20
  },
  activeChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1D4ED8"
  },
  clearAllChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: "#F1F5F9"
  },
  clearAllChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569"
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end"
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
    maxHeight: "82%"
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginBottom: 12
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A"
  },
  modalSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2
  },
  modalCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center"
  },
  modalScroll: {
    maxHeight: 420
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.6,
    marginBottom: 8
  },
  pillGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  statusPillBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 14,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC"
  },
  statusPillBtnActive: {
    borderColor: "#2563EB",
    backgroundColor: "#EFF6FF"
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  statusPillText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155"
  },
  statusPillTextActive: {
    color: "#1D4ED8",
    fontWeight: "700"
  },
  truncatedNote: {
    fontSize: 11,
    color: "#D97706",
    marginBottom: 6
  },
  optionsList: {
    gap: 6
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    minHeight: 46,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  optionRowSelected: {
    backgroundColor: "#EFF6FF",
    borderColor: "#93C5FD"
  },
  optionText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#334155"
  },
  optionTextSelected: {
    color: "#1D4ED8",
    fontWeight: "700"
  },
  moreFiltersToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  moreFiltersToggleText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569"
  },
  directoryInfoBox: {
    marginTop: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: "#F1F5F9"
  },
  directoryInfoText: {
    fontSize: 12,
    color: "#475569",
    lineHeight: 18
  },
  modalFooter: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0"
  },
  resetBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center"
  },
  resetBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#475569"
  },
  applyBtn: {
    flex: 1.5,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#1D4ED8",
    alignItems: "center",
    justifyContent: "center"
  },
  applyBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF"
  }
});
