import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
  Modal,
  Platform
} from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { AuthenticatedScreenHeader } from "../../dashboard/authenticated-screen-header";
import { useBottomNavPadding } from "../../dashboard/authenticated-bottom-navigation";
import { AuditRecordItem } from "./audit-record-item";
import { AccessHistorySkeleton } from "./roles-permissions-skeletons";
import {
  IconSearch,
  IconFilter,
  IconCalendar,
  IconClose,
  IconSystemShield,
  IconDownload
} from "./roles-permissions-icons";
import { formatRoleDateTime, roleCsvCell, type AuditEvent } from "./roles-permissions-types";

export interface ScreenAccessHistoryProps {
  history: AuditEvent[] | null;
  historyCursor: string | null;
  busy: boolean;
  error?: string;
  roleName?: string;
  onClose: () => void;
  onLoadMore: () => void;
}

export function ScreenAccessHistory({
  history,
  historyCursor,
  busy,
  error,
  roleName,
  onClose,
  onLoadMore
}: ScreenAccessHistoryProps) {
  const bottomPadding = useBottomNavPadding(28);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterAction, setFilterAction] = useState<string>("all");
  const [filterOutcome, setFilterOutcome] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [showDateInput, setShowDateInput] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<AuditEvent | null>(null);

  const filteredEvents = useMemo(() => {
    return (history ?? []).filter(e => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        e.actionLabel.toLowerCase().includes(q) ||
        e.actorDisplay.toLowerCase().includes(q) ||
        e.targetDisplay.toLowerCase().includes(q);

      const act = e.actionLabel.toLowerCase();
      const matchesAction =
        filterAction === "all" ||
        (filterAction === "sign_in" && act.includes("sign")) ||
        (filterAction === "security" && act.includes("security")) ||
        (filterAction === "role" && act.includes("role")) ||
        (filterAction === "status" && act.includes("status")) ||
        (filterAction === "permission" && act.includes("permission"));

      const out = e.outcome.toLowerCase();
      const matchesOutcome =
        filterOutcome === "all" ||
        (filterOutcome === "confirmed" && (out.includes("confirm") || out.includes("success"))) ||
        (filterOutcome === "verified" && out.includes("verif")) ||
        (filterOutcome === "rejected" && (out.includes("reject") || out.includes("denied") || out.includes("fail")));

      const matchesDate =
        !dateFilter.trim() ||
        (e.occurredAt && e.occurredAt.slice(0, 10).includes(dateFilter.trim()));

      return matchesSearch && matchesAction && matchesOutcome && matchesDate;
    });
  }, [history, searchQuery, filterAction, filterOutcome, dateFilter]);

  const handleExportCsv = async () => {
    const header = ["Event Type", "Actor", "Target", "Timestamp", "Status"]
      .map(roleCsvCell)
      .join(",");
    const rows = filteredEvents.map(ev =>
      [
        ev.actionLabel,
        ev.actorDisplay,
        ev.targetDisplay,
        formatRoleDateTime(ev.occurredAt),
        ev.outcome
      ]
        .map(roleCsvCell)
        .join(",")
    );
    const csv = [header, ...rows].join("\n");
    const filename = `careganga-access-history-loaded-${new Date().toISOString().slice(0, 10)}.csv`;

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
      // Ignore user share cancellation
    }
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    filterAction !== "all" ||
    filterOutcome !== "all" ||
    Boolean(dateFilter.trim());

  return (
    <View style={styles.container}>
      <AuthenticatedScreenHeader
        variant="workflow"
        title={roleName ? "Role Activity" : "Access History"}
        onBack={onClose}
        onClose={onClose}
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: bottomPadding }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Title Card */}
        <View style={styles.titleCard}>
          <View style={styles.titleIconBox}>
            <IconSystemShield size={22} color="#1D4ED8" />
          </View>
          <View style={styles.titleTextWrap}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              {roleName ? `Activity: ${roleName}` : "Foundation Access History"}
            </Text>
            <Text style={styles.cardSubtitle}>
              {roleName
                ? "Recorded activity linked to this role. Older unlinked events are not included."
                : "Audit trail of role, permission and access related activities."}
            </Text>
          </View>
        </View>

        {/* Search & Filter Controls Bar */}
        <View style={styles.controlsBar}>
          <View style={styles.searchWrap}>
            <IconSearch size={16} color="#64748B" />
            <TextInput
              accessibilityLabel="Search access history"
              placeholder="Search actor, event, target…"
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
              style={styles.searchInput}
            />
            {searchQuery.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => setSearchQuery("")}
                style={styles.clearBtn}
              >
                <IconClose size={15} color="#64748B" />
              </Pressable>
            )}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filter history by event type and status"
            onPress={() => setShowFilters(prev => !prev)}
            style={[
              styles.iconActionBtn,
              (showFilters || filterAction !== "all" || filterOutcome !== "all") &&
                styles.iconActionBtnActive
            ]}
          >
            <IconFilter
              size={18}
              color={
                filterAction !== "all" || filterOutcome !== "all" ? "#1D4ED8" : "#0F172A"
              }
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filter history by date"
            onPress={() => setShowDateInput(prev => !prev)}
            style={[
              styles.iconActionBtn,
              (showDateInput || Boolean(dateFilter.trim())) && styles.iconActionBtnActive
            ]}
          >
            <IconCalendar size={18} color={dateFilter.trim() ? "#1D4ED8" : "#0F172A"} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Export access history CSV"
            onPress={() => void handleExportCsv()}
            style={styles.iconActionBtn}
          >
            <IconDownload size={18} color="#0F172A" />
          </Pressable>
        </View>

        {/* Date Filter Input */}
        {showDateInput && (
          <View style={styles.dateFilterBox}>
            <Text style={styles.filterGroupLabel}>FILTER BY DATE (YYYY-MM-DD)</Text>
            <TextInput
              value={dateFilter}
              onChangeText={setDateFilter}
              placeholder="e.g. 2026-12-03"
              placeholderTextColor="#94A3B8"
              style={styles.dateInput}
            />
          </View>
        )}

        {/* Filter Chips */}
        {showFilters && (
          <View style={styles.filterPanel}>
            <Text style={styles.filterGroupLabel}>EVENT TYPE</Text>
            <View style={styles.filterChipsRow}>
              {[
                { key: "all", label: "All Events" },
                { key: "sign_in", label: "Sign In" },
                { key: "security", label: "Security" },
                { key: "role", label: "Role" },
                { key: "status", label: "Status" },
                { key: "permission", label: "Permission" }
              ].map(chip => {
                const isActive = filterAction === chip.key;
                return (
                  <Pressable
                    key={chip.key}
                    onPress={() => setFilterAction(chip.key)}
                    style={[styles.filterChip, isActive && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.filterGroupLabel, { marginTop: 8 }]}>OUTCOME STATUS</Text>
            <View style={styles.filterChipsRow}>
              {[
                { key: "all", label: "All" },
                { key: "confirmed", label: "Confirmed" },
                { key: "verified", label: "Verified" },
                { key: "rejected", label: "Rejected" }
              ].map(chip => {
                const isActive = filterOutcome === chip.key;
                return (
                  <Pressable
                    key={chip.key}
                    onPress={() => setFilterOutcome(chip.key)}
                    style={[styles.filterChip, isActive && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {hasActiveFilters && (
              <Pressable
                onPress={() => {
                  setSearchQuery("");
                  setFilterAction("all");
                  setFilterOutcome("all");
                  setDateFilter("");
                }}
                style={styles.clearAllBtn}
              >
                <Text style={styles.clearAllBtnText}>Clear All Filters</Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Audit Events List */}
        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {history === null ? (
          <AccessHistorySkeleton />
        ) : filteredEvents.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No access history found</Text>
            <Text style={styles.emptyDesc}>
              {hasActiveFilters
                ? "Try clearing your search or filter selections."
                : "No recorded role or permission audit events yet."}
            </Text>
          </View>
        ) : (
          <View style={styles.eventsList}>
            {filteredEvents.map((ev, index) => (
              <AuditRecordItem
                key={`${ev.occurredAt}-${ev.actionLabel}-${index}`}
                event={ev}
                onPress={() => setSelectedEvent(ev)}
              />
            ))}
          </View>
        )}

        {/* Load More Pagination */}
        {historyCursor && (
          <Pressable
            accessibilityRole="button"
            onPress={onLoadMore}
            disabled={busy}
            style={[styles.loadMoreBtn, busy && { opacity: 0.6 }]}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#1D4ED8" />
            ) : (
              <Text style={styles.loadMoreText}>Fetch More from Server</Text>
            )}
          </Pressable>
        )}
      </ScrollView>

      {/* Security Event Details Modal */}
      <Modal
        visible={Boolean(selectedEvent)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedEvent(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedEvent(null)} />
          {selectedEvent && (
            <View style={styles.detailModalCard}>
              <View style={styles.detailModalHeader}>
                <Text style={styles.detailModalTitle}>Security Event Details</Text>
                <Pressable onPress={() => setSelectedEvent(null)} style={styles.detailCloseBtn}>
                  <IconClose size={18} color="#475569" />
                </Pressable>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Event Type</Text>
                <Text style={styles.detailVal}>{selectedEvent.actionLabel}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Actor</Text>
                <Text style={styles.detailVal}>{selectedEvent.actorDisplay || "System"}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Target</Text>
                <Text style={styles.detailVal}>{selectedEvent.targetDisplay || "—"}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Timestamp</Text>
                <Text style={styles.detailVal}>{formatRoleDateTime(selectedEvent.occurredAt)}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Outcome</Text>
                <Text style={styles.detailVal}>{selectedEvent.outcome}</Text>
              </View>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC"
  },
  scrollView: {
    flex: 1
  },
  contentContainer: {
    padding: 16,
    gap: 12
  },
  titleCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  titleIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center"
  },
  titleTextWrap: {
    flex: 1
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A"
  },
  cardSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2
  },
  controlsBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  searchWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 10,
    minHeight: 48,
    gap: 6
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: "#0F172A"
  },
  clearBtn: {
    padding: 4
  },
  iconActionBtn: {
    width: 46,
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
  dateFilterBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    gap: 6
  },
  dateInput: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 44,
    fontSize: 13.5,
    color: "#0F172A",
    backgroundColor: "#F8FAFC"
  },
  filterPanel: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    gap: 8
  },
  filterGroupLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.5
  },
  filterChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  filterChipActive: {
    backgroundColor: "#EFF6FF",
    borderColor: "#2563EB"
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569"
  },
  filterChipTextActive: {
    color: "#1D4ED8",
    fontWeight: "700"
  },
  clearAllBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
    marginTop: 4
  },
  clearAllBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569"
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
    color: "#991B1B",
    fontWeight: "600"
  },
  eventsList: {
    gap: 8
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: 36,
    gap: 6
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A"
  },
  emptyDesc: {
    fontSize: 12.5,
    color: "#64748B",
    textAlign: "center"
  },
  loadMoreBtn: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center"
  },
  loadMoreText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#1D4ED8"
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    padding: 20
  },
  detailModalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 18,
    gap: 10
  },
  detailModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0"
  },
  detailModalTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A"
  },
  detailCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center"
  },
  detailRow: {
    gap: 2
  },
  detailKey: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B"
  },
  detailVal: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#0F172A"
  }
});
