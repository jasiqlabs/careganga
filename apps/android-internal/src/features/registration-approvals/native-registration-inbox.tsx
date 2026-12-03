import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  ActivityIndicator,
  AppState,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions
} from "react-native";
import * as Crypto from "expo-crypto";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { identityRequest } from "../identity-access/http-client";
import { ProposalScreen } from "./proposal-screen";
import { NativeMemberReview } from "../membership/native-member-review";
import { NativeVolunteerStaff } from "../volunteers/native-volunteer-staff";
import {
  IconCheck,
  IconCheckCircle,
  IconChevronDown,
  IconClock,
  IconClose,
  IconFileText,
  IconSliders,
  IconHourglass,
  IconRefreshCw,
  IconSearch,
  IconUser,
  IconXCircle
} from "./registration-approvals-icons";

type Kind = "Member" | "Volunteer";

type Summary = {
  total: number;
  pending: number;
  underReview: number;
  approved: number;
  rejected: number;
  returned: number;
  today: number;
  decisionCount: number;
  decisionHours: number;
};

type Row = {
  caseRef: string;
  reference?: string;
  applicationNumber: string;
  name: string;
  mobile?: string;
  status: string;
  revision?: number;
  submittedAt: string;
  plan?: string;
  category?: string;
  paymentStatus?: string;
  feeMinor?: number;
  canDecide?: boolean;
  kind: Kind;
};

type Page = {
  items: Omit<Row, "kind">[];
  registrationSummary: Summary;
  hasMore: boolean;
};

type Filters = {
  q: string;
  kind: "ALL" | Kind;
  category: string;
  payment: string;
  status: string;
  from: string;
  to: string;
};

const EMPTY_FILTERS: Filters = {
  q: "",
  kind: "ALL",
  category: "ALL",
  payment: "ALL",
  status: "ALL",
  from: "",
  to: ""
};

const ZERO_SUMMARY: Summary = {
  total: 0,
  pending: 0,
  underReview: 0,
  approved: 0,
  rejected: 0,
  returned: 0,
  today: 0,
  decisionCount: 0,
  decisionHours: 0
};

const SOURCES = [
  { kind: "Member" as const, path: "/api/v1/membership/reviews" },
  { kind: "Volunteer" as const, path: "/api/v1/volunteers/reviews" }
];

const MEMBERSHIP_CATEGORIES = [
  { value: "ALL", label: "All Membership Types" },
  { value: "ANNUAL", label: "Annual" },
  { value: "LIFETIME", label: "Lifetime" },
  { value: "HONORARY", label: "Honorary" },
  { value: "STUDENT", label: "Student" },
  { value: "OTHER", label: "Other" }
];

const PAYMENT_STATUSES = [
  { value: "ALL", label: "All Status" },
  { value: "NOT_DUE", label: "Free" },
  { value: "PENDING", label: "Pending" },
  { value: "GATEWAY_CAPTURED", label: "Paid · reconciliation pending" },
  { value: "VERIFIED", label: "Paid" },
  { value: "AWAITING_BANK_VERIFICATION", label: "Bank verification pending" },
  { value: "REFUNDED", label: "Refunded" },
  { value: "REFUND_PENDING", label: "Refund pending" },
  { value: "REFUND_AWAITING_BANK_VERIFICATION", label: "Refund verification pending" }
];

const APPLICATION_STATUSES = [
  { value: "ALL", label: "All Status" },
  { value: "SUBMITTED", label: "Pending Review" },
  { value: "IN_REVIEW", label: "Under Review" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "RETURNED", label: "Returned for correction" }
];

function statusLabel(s: string): string {
  return (
    (
      {
        ALL: "All Applications",
        SUBMITTED: "Pending Review",
        IN_REVIEW: "Under Review",
        APPROVED: "Approved",
        OWNER_COMPLETED: "Approved",
        PENDING_OWNER: "Approved · activation pending",
        FINAL_APPROVED: "Approved · activation pending",
        REJECTED: "Rejected",
        RETURNED: "Returned for correction",
        OWNER_BLOCKED: "Activation blocked",
        OWNER_FAILED_RETRYABLE: "Activation needs retry"
      } as Record<string, string>
    )[s] ?? s.replace(/_/g, " ")
  );
}

function paymentLabel(s?: string): string {
  if (!s) return "—";
  return PAYMENT_STATUSES.find(p => p.value === s)?.label ?? s.replace(/_/g, " ");
}

function matchesStatusFilter(rowStatus: string, target: string): boolean {
  if (target === "ALL") return true;
  if (target === "APPROVED") {
    return ["APPROVED", "OWNER_COMPLETED", "PENDING_OWNER", "FINAL_APPROVED"].includes(rowStatus);
  }
  return rowStatus === target;
}

function csvCell(value: unknown): string {
  const str = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? "'" + str : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function getInitials(name?: string): string {
  if (!name) return "CG";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function NativeRegistrationInbox({
  token,
  canMember,
  canVolunteer,
  canAccess,
  canConfigure,
  canPropose,
  canReview,
  onExit,
  onExpired
}: {
  token: string;
  canMember: boolean;
  canVolunteer: boolean;
  canAccess: boolean;
  canConfigure: boolean;
  canPropose: boolean;
  canReview: boolean;
  onExit: () => void;
  onExpired: () => void;
}) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 600;

  const [screen, setScreen] = useState<"inbox" | "access" | "Member" | "Volunteer">("inbox");
  const [caseRef, setCaseRef] = useState<string | undefined>();

  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(true);
  const [epoch, setEpoch] = useState(0);

  const [rows, setRows] = useState<Row[]>([]);
  const [summary, setSummary] = useState<Partial<Record<Kind, Summary>>>({});
  const [more, setMore] = useState<Partial<Record<Kind, number>>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Picker modals for dropdowns
  const [pickerKind, setPickerKind] = useState<
    null | "regType" | "category" | "payment" | "status"
  >(null);
  const [helpOpen, setHelpOpen] = useState(false);

  // Multi-select & Bulk Decide Modal
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [bulkAction, setBulkAction] = useState<null | "APPROVE" | "REJECT">(null);
  const [bulkRemarks, setBulkRemarks] = useState("");
  const [bulkPassword, setBulkPassword] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMessage, setBulkMessage] = useState<{ kind: "success" | "error"; text: string } | null>(
    null
  );

  const seq = useRef(0);
  const active = useRef(true);
  const lock = useRef(false);
  const allowed = SOURCES.filter(s => (s.kind === "Member" ? canMember : canVolunteer));

  const load = useCallback(
    async (append = false, offsets: Partial<Record<Kind, number>> = {}) => {
      const n = ++seq.current;
      lock.current = true;
      setLoading(true);
      setErrors([]);
      if (!append) {
        setRows([]);
        setSummary({});
        setMore({});
        setSelectedKeys(new Set());
      }

      const activeSources = SOURCES.filter(
        s =>
          (s.kind === "Member" ? canMember : canVolunteer) &&
          (filters.kind === "ALL" || filters.kind === s.kind) &&
          (!append || offsets[s.kind] !== undefined)
      );

      const results = await Promise.all(
        activeSources.map(async s => {
          const offset = append ? offsets[s.kind] ?? 0 : 0;
          const params = new URLSearchParams({
            q: filters.q,
            offset: String(offset),
            ...(filters.status !== "ALL" ? { status: filters.status } : {})
          });
          if (s.kind === "Member") {
            if (filters.from) params.set("submittedFrom", filters.from);
            if (filters.to) params.set("submittedTo", filters.to);
            if (filters.category !== "ALL") params.set("category", filters.category);
            if (filters.payment !== "ALL") params.set("payment", filters.payment);
          } else {
            if (filters.from) params.set("appliedFrom", filters.from);
            if (filters.to) params.set("appliedTo", filters.to);
          }

          try {
            const r = await identityRequest(s.path + "?" + params.toString(), {
              headers: { Authorization: "Bearer " + token },
              cache: "no-store"
            });
            if (r.status === 401) {
              onExpired();
              throw Error("Sign in again.");
            }
            if (!r.ok) {
              throw Error(
                r.status === 403 ? "Review permission unavailable." : "Applications unavailable."
              );
            }
            const data = (await r.json()) as Page;
            if (
              !Array.isArray(data.items) ||
              !data.registrationSummary ||
              typeof data.hasMore !== "boolean"
            ) {
              throw Error("Invalid application response.");
            }
            return { kind: s.kind, data, offset, error: "" };
          } catch (e) {
            return {
              kind: s.kind,
              data: null,
              offset,
              error: s.kind + ": " + (e instanceof Error ? e.message : "Applications unavailable.")
            };
          }
        })
      );

      if (n !== seq.current || !active.current) return;
      setErrors(results.filter(r => r.error).map(r => r.error));
      setSummary(prev => {
        const next = { ...prev };
        for (const r of results) {
          if (r.data) next[r.kind] = r.data.registrationSummary;
          else delete next[r.kind];
        }
        return next;
      });
      setMore(prev => {
        const next = { ...prev };
        for (const r of results) {
          if (r.data?.hasMore) next[r.kind] = r.offset + 25;
          else if (r.data) delete next[r.kind];
        }
        return next;
      });
      setRows(prev => {
        const next = new Map((append ? prev : []).map(r => [r.kind + ":" + r.caseRef, r]));
        for (const r of results) {
          if (!r.data) {
            for (const [k, v] of next) if (v.kind === r.kind) next.delete(k);
            continue;
          }
          for (const v of r.data.items) next.set(r.kind + ":" + v.caseRef, { ...v, kind: r.kind });
        }
        return [...next.values()].sort(
          (a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt)
        );
      });
      setLoading(false);
      setRefreshing(false);
      lock.current = false;
    },
    [token, canMember, canVolunteer, filters, onExpired]
  );

  useEffect(() => {
    if (screen === "inbox" && (canMember || canVolunteer)) void load();
    return () => {
      seq.current++;
      lock.current = false;
    };
  }, [load, screen, epoch, canMember, canVolunteer]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", s => {
      active.current = s === "active";
      if (!active.current) {
        seq.current++;
        lock.current = false;
        setRows([]);
        setSummary({});
        setMore({});
        setLoading(true);
      } else {
        setEpoch(v => v + 1);
      }
    });
    return () => sub.remove();
  }, []);

  const back = () => {
    setCaseRef(undefined);
    setScreen("inbox");
  };

  if ((!canMember && !canVolunteer) || (screen === "access" && canAccess)) {
    return (
      <ProposalScreen
        token={token}
        canConfigure={canConfigure}
        canPropose={canPropose}
        canReview={canReview}
        onExit={canMember || canVolunteer ? back : onExit}
        onBackToApplications={canMember || canVolunteer ? back : undefined}
        onExpired={onExpired}
      />
    );
  }

  if (screen === "Member" && canMember) {
    return (
      <View style={styles.root}>
        <Pressable accessibilityRole="button" onPress={back} style={styles.backChip}>
          <Text style={styles.backChipText}>← Registration &amp; Approval</Text>
        </Pressable>
        <NativeMemberReview
          key={caseRef ?? "queue"}
          initialCaseRef={caseRef}
          token={token}
          canConfigure={canConfigure}
          onExpired={onExpired}
        />
      </View>
    );
  }

  if (screen === "Volunteer" && canVolunteer) {
    return (
      <View style={styles.root}>
        <Pressable accessibilityRole="button" onPress={back} style={styles.backChip}>
          <Text style={styles.backChipText}>← Registration &amp; Approval</Text>
        </Pressable>
        <NativeVolunteerStaff
          key={caseRef ?? "queue"}
          initialCaseRef={caseRef}
          token={token}
          canReview
          canRoster={false}
          canExport={false}
          canConfigure={canConfigure}
          canIssueCards={false}
          canReimburse={false}
          canImport={false}
          onExpired={onExpired}
        />
      </View>
    );
  }

  const total = Object.values(summary).reduce(
    (a, b) => {
      if (b) {
        for (const k of Object.keys(ZERO_SUMMARY) as (keyof Summary)[]) {
          a[k] += b[k];
        }
      }
      return a;
    },
    { ...ZERO_SUMMARY }
  );

  const expectedSources = allowed.filter(s => filters.kind === "ALL" || filters.kind === s.kind);
  const complete = expectedSources.every(s => summary[s.kind] !== undefined);
  const showMetric = (n: number) => (complete ? String(n) : "—");

  const visible = useMemo(() => {
    return rows.filter(r => {
      if (filters.kind !== "ALL" && filters.kind !== r.kind) return false;
      if (!matchesStatusFilter(r.status, filters.status)) return false;
      if (filters.category !== "ALL" && r.category !== filters.category) return false;
      if (filters.payment !== "ALL" && r.paymentStatus !== filters.payment) return false;
      return true;
    });
  }, [rows, filters]);

  const rowKey = (r: Row) => `${r.kind}:${r.caseRef}`;
  const allVisibleSelected =
    visible.length > 0 && visible.every(r => selectedKeys.has(rowKey(r)));

  const selectedPending = visible.filter(
    r => selectedKeys.has(rowKey(r)) && r.canDecide && r.status === "SUBMITTED"
  );

  const toggleRow = (key: string) => {
    setSelectedKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(visible.map(rowKey)));
    }
  };

  const applyStatusShortcut = (nextStatus: string) => {
    setDraft(prev => ({ ...prev, status: nextStatus }));
    setFilters(prev => ({ ...prev, status: nextStatus }));
  };

  const handleResetFilters = () => {
    setDraft(EMPTY_FILTERS);
    setFilters(EMPTY_FILTERS);
  };

  const handleApplyFilters = () => {
    setFilters({ ...draft, q: draft.q.trim() });
  };

  const handleExportCsv = async () => {
    const exportRows =
      selectedKeys.size > 0 ? visible.filter(r => selectedKeys.has(rowKey(r))) : visible;
    const header = [
      "Application ID",
      "Case Reference",
      "Applicant",
      "Contact",
      "Type",
      "Membership",
      "Payment",
      "Status",
      "Applied on"
    ]
      .map(csvCell)
      .join(",");

    const lines = exportRows.map(r =>
      [
        r.applicationNumber,
        r.reference ?? r.caseRef,
        r.name,
        r.mobile ?? "",
        r.kind,
        r.plan ?? "Volunteer (Free)",
        paymentLabel(r.paymentStatus),
        statusLabel(r.status),
        Number.isFinite(Date.parse(r.submittedAt))
          ? new Date(r.submittedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
          : ""
      ]
        .map(csvCell)
        .join(",")
    );

    const csv = [header, ...lines].join("\n");
    const filename = "careganga-registration-applications.csv";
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
      setBulkMessage({
        kind: "success",
        text: `Exported ${exportRows.length} application(s) to CSV.`
      });
    } catch {
      setBulkMessage({ kind: "error", text: "Could not export applications CSV." });
    }
  };

  const handleCommitBulkDecision = async () => {
    if (!bulkAction || selectedPending.length === 0 || bulkBusy) return;
    if (bulkAction === "REJECT" && bulkRemarks.trim().length < 3) {
      setBulkMessage({ kind: "error", text: "Enter a rejection reason (at least 3 characters)." });
      return;
    }
    if (bulkPassword.length < 8) {
      setBulkMessage({
        kind: "error",
        text: "Enter your current Foundation password (at least 8 characters)."
      });
      return;
    }

    setBulkBusy(true);
    setBulkMessage(null);
    let succeeded = 0;
    for (const row of selectedPending) {
      const endpoint =
        row.kind === "Member"
          ? `/api/v1/membership/reviews/${row.caseRef}/decide`
          : `/api/v1/volunteers/reviews/${row.caseRef}/decide`;
      try {
        const res = await identityRequest(endpoint, {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            requestKey: Crypto.randomUUID(),
            expectedRevision: row.revision ?? 1,
            action: bulkAction,
            remarks: bulkRemarks.trim() || (bulkAction === "APPROVE" ? "Approved in bulk" : ""),
            currentPassword: bulkPassword
          })
        });
        if (res.status === 401) {
          onExpired();
          return;
        }
        if (res.ok) succeeded += 1;
      } catch {
        // Continue processing remaining selected rows
      }
    }

    setBulkBusy(false);
    setBulkAction(null);
    setBulkRemarks("");
    setBulkPassword("");
    setSelectedKeys(new Set());
    setBulkMessage({
      kind: succeeded > 0 ? "success" : "error",
      text:
        succeeded > 0
          ? `${bulkAction === "APPROVE" ? "Approved" : "Rejected"} ${succeeded} of ${selectedPending.length} application(s).`
          : "Bulk decision could not be confirmed."
    });
    setEpoch(v => v + 1);
  };

  const memberCount = summary.Member?.total ?? 0;
  const volunteerCount = summary.Volunteer?.total ?? 0;
  const breakdownTotal = memberCount + volunteerCount;

  const statusTabs = [
    { key: "ALL", label: "All Applications", count: total.total },
    { key: "SUBMITTED", label: "Pending Review", count: total.pending },
    { key: "IN_REVIEW", label: "Under Review", count: total.underReview },
    { key: "APPROVED", label: "Approved", count: total.approved },
    { key: "REJECTED", label: "Rejected", count: total.rejected },
    { key: "RETURNED", label: "Returned", count: total.returned }
  ];

  const kpiCards = [
    {
      label: "Total Applications",
      value: showMetric(total.total),
      statusKey: "ALL",
      bg: "#EFF6FF",
      icon: <IconFileText size={18} color="#2563EB" />
    },
    {
      label: "Pending Approval",
      value: showMetric(total.pending + total.underReview),
      statusKey: "SUBMITTED",
      bg: "#FFFBEB",
      icon: <IconClock size={18} color="#D97706" />
    },
    {
      label: "Approved",
      value: showMetric(total.approved),
      statusKey: "APPROVED",
      bg: "#DCFCE7",
      icon: <IconCheckCircle size={18} color="#16A34A" />
    },
    {
      label: "Rejected",
      value: showMetric(total.rejected),
      statusKey: "REJECTED",
      bg: "#FEE2E2",
      icon: <IconXCircle size={18} color="#DC2626" />
    },
    {
      label: "Today's Registrations",
      value: showMetric(total.today),
      statusKey: null,
      bg: "#ECFEFF",
      icon: <IconUser size={18} color="#0891B2" />
    },
    {
      label: "Avg. Approval Time",
      value:
        complete && total.decisionCount
          ? (total.decisionHours / total.decisionCount).toFixed(1) + " hrs"
          : "—",
      statusKey: null,
      bg: "#F5F3FF",
      icon: <IconHourglass size={18} color="#7C3AED" />
    }
  ];

  return (
    <View style={styles.root}>
      {/* Command Center Header */}
      <View style={styles.commandBar}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.titleRow}>
            <Text accessibilityRole="header" style={styles.pageTitle} numberOfLines={1}>
              Registration &amp; Approval
            </Text>
            <View style={styles.verifiedBadge}>
              <IconCheck size={10} color="#2563EB" />
            </View>
          </View>
          <Text style={styles.pageSubtitle} numberOfLines={1}>
            Complete Command Center &amp; Control Panel
          </Text>
        </View>

        <View style={styles.commandActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Registration & Approval Guide"
            onPress={() => setHelpOpen(true)}
            style={styles.helpBtn}
          >
            <Text style={styles.helpBtnText}>?</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh applications"
            onPress={() => setEpoch(v => v + 1)}
            disabled={loading}
            style={styles.refreshBtn}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#1D4ED8" />
            ) : (
              <IconRefreshCw size={15} color="#334155" />
            )}
            <Text style={styles.refreshBtnText}>Refresh</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              setEpoch(v => v + 1);
            }}
            colors={["#1D4ED8"]}
            tintColor="#1D4ED8"
          />
        }
      >
        {/* Top Mode Switcher */}
        {canAccess && (
          <View style={styles.modeSwitcherRow}>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: true }}
              style={[styles.modeTab, styles.modeTabActive]}
            >
              <Text style={[styles.modeTabText, styles.modeTabTextActive]}>
                Registration applications
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: false }}
              onPress={() => setScreen("access")}
              style={styles.modeTab}
            >
              <Text style={styles.modeTabText}>Staff access approvals</Text>
            </Pressable>
          </View>
        )}

        {bulkMessage && (
          <View
            style={[
              styles.noticeBanner,
              bulkMessage.kind === "success" ? styles.noticeSuccess : styles.noticeError
            ]}
          >
            <Text
              style={[
                styles.noticeText,
                bulkMessage.kind === "success" ? styles.noticeTextSuccess : styles.noticeTextError
              ]}
            >
              {bulkMessage.text}
            </Text>
          </View>
        )}

        {/* 6 KPI Summary Cards */}
        <View style={styles.kpiGrid}>
          {kpiCards.map(card => {
            const isSelected = Boolean(card.statusKey && filters.status === card.statusKey && card.statusKey !== "ALL");
            return (
              <Pressable
                key={card.label}
                disabled={!card.statusKey}
                onPress={() => {
                  if (card.statusKey) {
                    applyStatusShortcut(
                      filters.status === card.statusKey ? "ALL" : card.statusKey
                    );
                  }
                }}
                style={[
                  styles.kpiCard,
                  isTablet ? styles.kpiCardTablet : styles.kpiCardPhone,
                  isSelected && styles.kpiCardSelected
                ]}
              >
                <View style={[styles.kpiIconWrap, { backgroundColor: card.bg }]}>
                  {card.icon}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.kpiLabel} numberOfLines={2}>
                    {card.label}
                  </Text>
                  <Text style={styles.kpiValue} numberOfLines={1}>
                    {card.value}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Collapsible Advanced Search & Filters Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleRow}>
              <IconSliders size={16} color="#1D4ED8" />
              <Text style={styles.cardTitle}>Advanced Search &amp; Filters</Text>
            </View>
            <Pressable
              onPress={() => setShowFilters(v => !v)}
              style={styles.toggleFiltersBtn}
            >
              <Text style={styles.toggleFiltersText}>
                {showFilters ? "Hide Filters" : "Show Filters"}
              </Text>
            </Pressable>
          </View>

          {showFilters && (
            <View style={styles.filtersBody}>
              <Text style={styles.fieldLabel}>SEARCH KEYWORD</Text>
              <View style={styles.inputBox}>
                <IconSearch size={16} color="#64748B" />
                <TextInput
                  style={styles.input}
                  placeholder="Name, mobile, email..."
                  placeholderTextColor="#94A3B8"
                  value={draft.q}
                  maxLength={80}
                  onChangeText={val => setDraft(p => ({ ...p, q: val }))}
                  onSubmitEditing={handleApplyFilters}
                />
                {draft.q.length > 0 && (
                  <Pressable onPress={() => setDraft(p => ({ ...p, q: "" }))}>
                    <IconClose size={15} color="#64748B" />
                  </Pressable>
                )}
              </View>

              <View style={styles.twoColRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.fieldLabel}>REGISTRATION TYPE</Text>
                  <Pressable
                    onPress={() => setPickerKind("regType")}
                    style={styles.dropdownBtn}
                  >
                    <Text style={styles.dropdownText} numberOfLines={1}>
                      {draft.kind === "ALL" ? "All Types" : draft.kind}
                    </Text>
                    <IconChevronDown size={14} color="#64748B" />
                  </Pressable>
                </View>

                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.fieldLabel}>MEMBERSHIP TYPE</Text>
                  <Pressable
                    disabled={!canMember || draft.kind === "Volunteer"}
                    onPress={() => setPickerKind("category")}
                    style={[
                      styles.dropdownBtn,
                      (!canMember || draft.kind === "Volunteer") && styles.dropdownDisabled
                    ]}
                  >
                    <Text style={styles.dropdownText} numberOfLines={1}>
                      {MEMBERSHIP_CATEGORIES.find(c => c.value === draft.category)?.label ??
                        "All Membership Types"}
                    </Text>
                    <IconChevronDown size={14} color="#64748B" />
                  </Pressable>
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.fieldLabel}>PAYMENT STATUS</Text>
                  <Pressable
                    onPress={() => setPickerKind("payment")}
                    style={styles.dropdownBtn}
                  >
                    <Text style={styles.dropdownText} numberOfLines={1}>
                      {PAYMENT_STATUSES.find(p => p.value === draft.payment)?.label ?? "All Status"}
                    </Text>
                    <IconChevronDown size={14} color="#64748B" />
                  </Pressable>
                </View>

                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.fieldLabel}>APPLICATION STATUS</Text>
                  <Pressable
                    onPress={() => setPickerKind("status")}
                    style={styles.dropdownBtn}
                  >
                    <Text style={styles.dropdownText} numberOfLines={1}>
                      {APPLICATION_STATUSES.find(s => s.value === draft.status)?.label ??
                        "All Status"}
                    </Text>
                    <IconChevronDown size={14} color="#64748B" />
                  </Pressable>
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.fieldLabel}>APPLIED FROM (YYYY-MM-DD)</Text>
                  <TextInput
                    value={draft.from}
                    onChangeText={val => setDraft(p => ({ ...p, from: val }))}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#94A3B8"
                    style={styles.dateInput}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.fieldLabel}>APPLIED TO (YYYY-MM-DD)</Text>
                  <TextInput
                    value={draft.to}
                    onChangeText={val => setDraft(p => ({ ...p, to: val }))}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#94A3B8"
                    style={styles.dateInput}
                  />
                </View>
              </View>

              <View style={styles.filterFooterBtns}>
                <Pressable onPress={handleResetFilters} style={styles.resetBtn}>
                  <Text style={styles.resetBtnText}>Reset</Text>
                </Pressable>
                <Pressable onPress={handleApplyFilters} style={styles.applyFiltersBtn}>
                  <IconSearch size={15} color="#FFFFFF" />
                  <Text style={styles.applyFiltersText}>Apply Filters</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        {/* Approval Workflow Overview (2x2 Tinted Step Cards) */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Approval Workflow Overview</Text>
          <View style={styles.workflowGrid}>
            <Pressable
              onPress={() => applyStatusShortcut("ALL")}
              style={[styles.stepCard, { backgroundColor: "#EFF6FF" }]}
            >
              <Text style={[styles.stepNum, { color: "#1D4ED8" }]}>1</Text>
              <Text style={[styles.stepLabel, { color: "#1D4ED8" }]}>Submitted</Text>
              <Text style={[styles.stepCount, { color: "#1D4ED8" }]}>
                {showMetric(total.total)}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => applyStatusShortcut("IN_REVIEW")}
              style={[styles.stepCard, { backgroundColor: "#FEF3C7" }]}
            >
              <Text style={[styles.stepNum, { color: "#92400E" }]}>2</Text>
              <Text style={[styles.stepLabel, { color: "#92400E" }]}>In Review</Text>
              <Text style={[styles.stepCount, { color: "#92400E" }]}>
                {showMetric(total.pending + total.underReview)}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => applyStatusShortcut("APPROVED")}
              style={[styles.stepCard, { backgroundColor: "#DCFCE7" }]}
            >
              <Text style={[styles.stepNum, { color: "#166534" }]}>3</Text>
              <Text style={[styles.stepLabel, { color: "#166534" }]}>Approved</Text>
              <Text style={[styles.stepCount, { color: "#166534" }]}>
                {showMetric(total.approved)}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => applyStatusShortcut("REJECTED")}
              style={[styles.stepCard, { backgroundColor: "#FEE2E2" }]}
            >
              <Text style={[styles.stepNum, { color: "#991B1B" }]}>4</Text>
              <Text style={[styles.stepLabel, { color: "#991B1B" }]}>Rejected</Text>
              <Text style={[styles.stepCount, { color: "#991B1B" }]}>
                {showMetric(total.rejected)}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Registration Type Breakdown */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Registration Type Breakdown</Text>
          {breakdownTotal === 0 ? (
            <Text style={styles.muted}>No applications</Text>
          ) : (
            <View style={{ gap: 8 }}>
              {canMember && (
                <View style={styles.breakdownRow}>
                  <View style={styles.breakdownHeader}>
                    <Text style={styles.breakdownLabel}>Members</Text>
                    <Text style={styles.breakdownVal}>{memberCount}</Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.round((memberCount / breakdownTotal) * 100)}%`,
                          backgroundColor: "#1D4ED8"
                        }
                      ]}
                    />
                  </View>
                </View>
              )}
              {canVolunteer && (
                <View style={styles.breakdownRow}>
                  <View style={styles.breakdownHeader}>
                    <Text style={styles.breakdownLabel}>Volunteers</Text>
                    <Text style={styles.breakdownVal}>{volunteerCount}</Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.round((volunteerCount / breakdownTotal) * 100)}%`,
                          backgroundColor: "#16A34A"
                        }
                      ]}
                    />
                  </View>
                </View>
              )}
            </View>
          )}

          <View style={styles.quickQueueRow}>
            {allowed.map(s => (
              <Pressable
                key={s.kind}
                onPress={() => {
                  setCaseRef(undefined);
                  setScreen(s.kind);
                }}
                style={styles.quickQueueBtn}
              >
                <Text style={styles.quickQueueText}>
                  Open {s.kind.toLowerCase()} review queue →
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {errors.map(e => (
          <Text key={e} accessibilityRole="alert" style={styles.error}>
            {e}
          </Text>
        ))}

        {/* Status Filter Tabs + Export & Applications List */}
        <View style={styles.card}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.statusTabsRow}
          >
            {statusTabs.map(tab => {
              const isActive = filters.status === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => applyStatusShortcut(tab.key)}
                  style={[styles.statusTabPill, isActive && styles.statusTabPillActive]}
                >
                  <Text
                    style={[styles.statusTabText, isActive && styles.statusTabTextActive]}
                  >
                    {tab.label} ({tab.count})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Select All + Export Loaded Toolbar */}
          <View style={styles.listToolbar}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: allVisibleSelected }}
              onPress={toggleAllVisible}
              style={styles.selectAllBtn}
            >
              <View style={[styles.checkboxBox, allVisibleSelected && styles.checkboxBoxChecked]}>
                {allVisibleSelected && <IconCheck size={11} color="#FFFFFF" />}
              </View>
              <Text style={styles.selectAllHeaderText}>APPLICATION ID</Text>
              <Text style={styles.selectAllHeaderText}>APPLICANT DETAILS</Text>
            </Pressable>

            <Pressable
              onPress={() => void handleExportCsv()}
              disabled={visible.length === 0 || loading}
              style={[styles.exportBtn, (visible.length === 0 || loading) && { opacity: 0.5 }]}
            >
              <Text style={styles.exportBtnText}>
                {selectedKeys.size > 0
                  ? `Export selected (${selectedKeys.size})`
                  : "Export loaded"}
              </Text>
            </Pressable>
          </View>

          {/* Bulk Actions Bar */}
          {selectedPending.length > 0 && (
            <View style={styles.bulkBar}>
              <Text style={styles.bulkCountText}>
                {selectedPending.length} pending selected
              </Text>
              <View style={styles.bulkBtnRow}>
                <Pressable
                  onPress={() => {
                    setBulkRemarks("");
                    setBulkPassword("");
                    setBulkAction("APPROVE");
                  }}
                  style={styles.bulkApproveBtn}
                >
                  <Text style={styles.bulkApproveText}>
                    Approve ({selectedPending.length})
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setBulkRemarks("");
                    setBulkPassword("");
                    setBulkAction("REJECT");
                  }}
                  style={styles.bulkRejectBtn}
                >
                  <Text style={styles.bulkRejectText}>
                    Reject ({selectedPending.length})
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Applications List */}
          {loading && <ActivityIndicator style={{ marginVertical: 16 }} color="#1D4ED8" />}
          {!visible.length && !loading && !errors.length && (
            <Text style={styles.muted}>No applications match the current filters.</Text>
          )}

          {visible.map(r => {
            const key = rowKey(r);
            const isSel = selectedKeys.has(key);
            const isPendingDecidable = Boolean(r.canDecide && r.status === "SUBMITTED");
            const feeText =
              typeof r.feeMinor === "number" && r.feeMinor > 0
                ? `₹${(r.feeMinor / 100).toFixed(0)} · ${paymentLabel(r.paymentStatus)}`
                : paymentLabel(r.paymentStatus);

            return (
              <View key={key} style={[styles.appCard, isSel && styles.appCardSelected]}>
                <View style={styles.appTopRow}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isSel }}
                    onPress={() => toggleRow(key)}
                    style={styles.checkboxHit}
                  >
                    <View style={[styles.checkboxBox, isSel && styles.checkboxBoxChecked]}>
                      {isSel && <IconCheck size={11} color="#FFFFFF" />}
                    </View>
                  </Pressable>

                  <View style={styles.appIdPill}>
                    <Text style={styles.appIdText}>{r.applicationNumber}</Text>
                  </View>

                  <View
                    style={[
                      styles.statusBadge,
                      r.status === "REJECTED"
                        ? styles.statusRejected
                        : r.status === "APPROVED" || r.status === "OWNER_COMPLETED"
                        ? styles.statusApproved
                        : styles.statusPending
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        r.status === "REJECTED"
                          ? styles.textRejected
                          : r.status === "APPROVED" || r.status === "OWNER_COMPLETED"
                          ? styles.textApproved
                          : styles.textPending
                      ]}
                    >
                      {statusLabel(r.status)}
                    </Text>
                  </View>
                </View>

                <View style={styles.applicantRow}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{getInitials(r.name)}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.applicantName} numberOfLines={1}>
                      {r.name}
                    </Text>
                    <Text style={styles.muted} numberOfLines={1}>
                      {r.mobile || "No mobile recorded"} •{" "}
                      {Number.isFinite(Date.parse(r.submittedAt))
                        ? new Date(r.submittedAt).toLocaleDateString("en-IN", {
                            timeZone: "Asia/Kolkata"
                          })
                        : "—"}
                    </Text>
                  </View>
                </View>

                <View style={styles.metaChipsRow}>
                  <View style={styles.metaChip}>
                    <Text style={styles.metaChipText}>{r.kind}</Text>
                  </View>
                  <View style={styles.metaChip}>
                    <Text style={styles.metaChipText}>{r.plan ?? "Volunteer (Free)"}</Text>
                  </View>
                  <View style={styles.metaChip}>
                    <Text style={styles.metaChipText}>{feeText}</Text>
                  </View>
                </View>

                <View style={styles.appFooter}>
                  <Pressable
                    onPress={() => {
                      setCaseRef(r.caseRef);
                      setScreen(r.kind);
                    }}
                    style={styles.reviewActionBtn}
                  >
                    <Text style={styles.reviewActionText}>
                      {r.canDecide ? "Review" : "View Details"}
                    </Text>
                  </Pressable>

                  {isPendingDecidable && (
                    <View style={styles.quickDecisionRow}>
                      <Pressable
                        onPress={() => {
                          setSelectedKeys(new Set([key]));
                          setBulkRemarks("");
                          setBulkPassword("");
                          setBulkAction("APPROVE");
                        }}
                        style={styles.quickApproveBtn}
                      >
                        <Text style={styles.quickApproveText}>Approve</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          setSelectedKeys(new Set([key]));
                          setBulkRemarks("");
                          setBulkPassword("");
                          setBulkAction("REJECT");
                        }}
                        style={styles.quickRejectBtn}
                      >
                        <Text style={styles.quickRejectText}>Reject</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              </View>
            );
          })}

          {Object.keys(more).length > 0 && (
            <Pressable
              onPress={() => {
                if (!lock.current) void load(true, more);
              }}
              style={styles.loadMoreBtn}
            >
              <Text style={styles.loadMoreText}>Load more applications</Text>
            </Pressable>
          )}

          <Text style={styles.loadedFooterText}>
            {visible.length} loaded applications
          </Text>
        </View>

        {/* Quick Actions Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Quick Actions</Text>
          <View style={styles.quickQueueRow}>
            {allowed.map(s => (
              <Pressable
                key={s.kind}
                onPress={() => {
                  setCaseRef(undefined);
                  setScreen(s.kind);
                }}
                style={styles.quickQueueBtn}
              >
                <Text style={styles.quickQueueText}>
                  Open {s.kind.toLowerCase()} review queue →
                </Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => void handleExportCsv()}
              disabled={!visible.length || loading}
              style={[
                styles.quickReportBtn,
                (!visible.length || loading) && { opacity: 0.5 }
              ]}
            >
              <Text style={styles.quickReportText}>Download loaded report</Text>
            </Pressable>
          </View>
        </View>

        {/* Recent Applications Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Recent Applications</Text>
          {!rows.length ? (
            <Text style={styles.muted}>No verified applications loaded.</Text>
          ) : (
            <View style={{ gap: 8 }}>
              {rows.slice(0, 5).map(r => (
                <Pressable
                  key={`recent-${r.kind}:${r.caseRef}`}
                  onPress={() => {
                    setCaseRef(r.caseRef);
                    setScreen(r.kind);
                  }}
                  style={styles.recentItemRow}
                >
                  <Text style={styles.recentItemName} numberOfLines={1}>
                    {r.name}
                  </Text>
                  <Text style={styles.muted} numberOfLines={1}>
                    {r.kind} · {statusLabel(r.status)} ·{" "}
                    {Number.isFinite(Date.parse(r.submittedAt))
                      ? new Date(r.submittedAt).toLocaleDateString("en-IN", {
                          timeZone: "Asia/Kolkata"
                        })
                      : "—"}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Dropdown Picker Modal */}
      <Modal
        visible={Boolean(pickerKind)}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerKind(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPickerKind(null)} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {pickerKind === "regType"
                  ? "Registration Type"
                  : pickerKind === "category"
                  ? "Membership Type"
                  : pickerKind === "payment"
                  ? "Payment Status"
                  : "Application Status"}
              </Text>
              <Pressable onPress={() => setPickerKind(null)} style={styles.modalCloseBtn}>
                <IconClose size={18} color="#475569" />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {pickerKind === "regType" &&
                (["ALL", ...allowed.map(s => s.kind)] as const).map(k => (
                  <Pressable
                    key={k}
                    onPress={() => {
                      setDraft(p => ({
                        ...p,
                        kind: k as Filters["kind"],
                        category: k === "Volunteer" ? "ALL" : p.category
                      }));
                      setPickerKind(null);
                    }}
                    style={[styles.pickerRow, draft.kind === k && styles.pickerRowSelected]}
                  >
                    <Text style={styles.pickerText}>{k === "ALL" ? "All Types" : k}</Text>
                    {draft.kind === k && <IconCheck size={16} color="#1D4ED8" />}
                  </Pressable>
                ))}
              {pickerKind === "category" &&
                MEMBERSHIP_CATEGORIES.map(c => (
                  <Pressable
                    key={c.value}
                    onPress={() => {
                      setDraft(p => ({ ...p, category: c.value }));
                      setPickerKind(null);
                    }}
                    style={[
                      styles.pickerRow,
                      draft.category === c.value && styles.pickerRowSelected
                    ]}
                  >
                    <Text style={styles.pickerText}>{c.label}</Text>
                    {draft.category === c.value && <IconCheck size={16} color="#1D4ED8" />}
                  </Pressable>
                ))}
              {pickerKind === "payment" &&
                PAYMENT_STATUSES.map(p => (
                  <Pressable
                    key={p.value}
                    onPress={() => {
                      setDraft(d => ({ ...d, payment: p.value }));
                      setPickerKind(null);
                    }}
                    style={[
                      styles.pickerRow,
                      draft.payment === p.value && styles.pickerRowSelected
                    ]}
                  >
                    <Text style={styles.pickerText}>{p.label}</Text>
                    {draft.payment === p.value && <IconCheck size={16} color="#1D4ED8" />}
                  </Pressable>
                ))}
              {pickerKind === "status" &&
                APPLICATION_STATUSES.map(s => (
                  <Pressable
                    key={s.value}
                    onPress={() => {
                      setDraft(d => ({ ...d, status: s.value }));
                      setPickerKind(null);
                    }}
                    style={[
                      styles.pickerRow,
                      draft.status === s.value && styles.pickerRowSelected
                    ]}
                  >
                    <Text style={styles.pickerText}>{s.label}</Text>
                    {draft.status === s.value && <IconCheck size={16} color="#1D4ED8" />}
                  </Pressable>
                ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Bulk Approve / Reject Confirmation Modal */}
      <Modal
        visible={Boolean(bulkAction)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!bulkBusy) setBulkAction(null);
        }}
      >
        <View style={styles.centerBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>
              {bulkAction === "APPROVE"
                ? `Approve ${selectedPending.length} Application(s)`
                : `Reject ${selectedPending.length} Application(s)`}
            </Text>
            <Text style={styles.muted}>
              Confirm with your current Foundation password to commit this decision.
            </Text>

            {bulkAction === "REJECT" && (
              <View style={{ gap: 4 }}>
                <Text style={styles.fieldLabel}>REJECTION REASON *</Text>
                <TextInput
                  value={bulkRemarks}
                  onChangeText={setBulkRemarks}
                  placeholder="Enter rejection reason (min 3 chars)"
                  placeholderTextColor="#94A3B8"
                  multiline
                  style={[styles.dateInput, { minHeight: 72 }]}
                />
              </View>
            )}

            <View style={{ gap: 4 }}>
              <Text style={styles.fieldLabel}>CURRENT FOUNDATION PASSWORD *</Text>
              <TextInput
                value={bulkPassword}
                onChangeText={setBulkPassword}
                placeholder="Minimum 8 characters"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                style={styles.dateInput}
              />
            </View>

            <View style={styles.filterFooterBtns}>
              <Pressable
                disabled={bulkBusy}
                onPress={() => setBulkAction(null)}
                style={styles.resetBtn}
              >
                <Text style={styles.resetBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                disabled={bulkBusy}
                onPress={() => void handleCommitBulkDecision()}
                style={[
                  styles.applyFiltersBtn,
                  bulkAction === "REJECT" && { backgroundColor: "#DC2626" }
                ]}
              >
                <Text style={styles.applyFiltersText}>
                  {bulkBusy
                    ? "Submitting…"
                    : bulkAction === "APPROVE"
                    ? "Confirm Approve"
                    : "Confirm Reject"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Help Modal */}
      <Modal visible={helpOpen} transparent animationType="fade" onRequestClose={() => setHelpOpen(false)}>
        <View style={styles.centerBackdrop}>
          <View style={styles.confirmCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.confirmTitle}>Registration &amp; Approval Guide</Text>
              <Pressable onPress={() => setHelpOpen(false)} style={styles.modalCloseBtn}>
                <IconClose size={18} color="#475569" />
              </Pressable>
            </View>
            <Text style={styles.helpBody}>
              • Switch between Registration applications and Staff access approvals at the top.{"\n"}
              • Tap any KPI or Workflow Overview card to filter applications by status.{"\n"}
              • Select multiple pending applications to bulk Approve/Reject or Export CSV.{"\n"}
              • Tap Review on any card to inspect documents, payment, and full history.
            </Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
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
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  pageTitle: {
    fontSize: 16.5,
    fontWeight: "800",
    color: "#0F172A",
    flexShrink: 1
  },
  verifiedBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#EFF6FF",
    borderWidth: 1.2,
    borderColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center"
  },
  pageSubtitle: {
    fontSize: 11.5,
    color: "#64748B",
    marginTop: 1
  },
  commandActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  helpBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  helpBtnText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#475569"
  },
  refreshBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    minHeight: 36,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  refreshBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155"
  },
  body: {
    padding: 14,
    gap: 12,
    paddingBottom: 32
  },
  modeSwitcherRow: {
    flexDirection: "row",
    backgroundColor: "#F1F5F9",
    borderRadius: 12,
    padding: 4,
    gap: 6
  },
  modeTab: {
    flex: 1,
    minHeight: 44,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8
  },
  modeTabActive: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2
  },
  modeTabText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#64748B",
    textAlign: "center"
  },
  modeTabTextActive: {
    color: "#1D4ED8",
    fontWeight: "800"
  },
  noticeBanner: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1
  },
  noticeSuccess: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0"
  },
  noticeError: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA"
  },
  noticeText: {
    fontSize: 12.5,
    fontWeight: "600"
  },
  noticeTextSuccess: {
    color: "#059669"
  },
  noticeTextError: {
    color: "#DC2626"
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  kpiCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    gap: 10,
    minHeight: 74,
    minWidth: 0
  },
  kpiCardPhone: {
    width: "48.3%"
  },
  kpiCardTablet: {
    width: "32%"
  },
  kpiCardSelected: {
    borderColor: "#2563EB",
    borderWidth: 1.5,
    backgroundColor: "#F8FAFF"
  },
  kpiIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0
  },
  kpiLabel: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#64748B"
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A"
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    gap: 12
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  cardTitle: {
    fontSize: 14.5,
    fontWeight: "800",
    color: "#0F172A"
  },
  toggleFiltersBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  toggleFiltersText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155"
  },
  filtersBody: {
    gap: 10
  },
  fieldLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.4
  },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 10,
    minHeight: 46,
    backgroundColor: "#F8FAFC"
  },
  input: {
    flex: 1,
    fontSize: 13.5,
    color: "#0F172A"
  },
  twoColRow: {
    flexDirection: "row",
    gap: 8
  },
  dropdownBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 10,
    minHeight: 46,
    backgroundColor: "#FFFFFF",
    gap: 6
  },
  dropdownDisabled: {
    opacity: 0.5
  },
  dropdownText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
    color: "#0F172A"
  },
  dateInput: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 10,
    minHeight: 46,
    fontSize: 13,
    color: "#0F172A",
    backgroundColor: "#FFFFFF"
  },
  filterFooterBtns: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4
  },
  resetBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF"
  },
  resetBtnText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#475569"
  },
  applyFiltersBtn: {
    flex: 1.6,
    flexDirection: "row",
    gap: 6,
    minHeight: 46,
    borderRadius: 10,
    backgroundColor: "#1D4ED8",
    alignItems: "center",
    justifyContent: "center"
  },
  applyFiltersText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  workflowGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  stepCard: {
    width: "48.5%",
    borderRadius: 12,
    padding: 12,
    gap: 2
  },
  stepNum: {
    fontSize: 18,
    fontWeight: "800"
  },
  stepLabel: {
    fontSize: 12.5,
    fontWeight: "700"
  },
  stepCount: {
    fontSize: 18,
    fontWeight: "800",
    marginTop: 4
  },
  breakdownRow: {
    gap: 4
  },
  breakdownHeader: {
    flexDirection: "row",
    justifyContent: "space-between"
  },
  breakdownLabel: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#334155"
  },
  breakdownVal: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#0F172A"
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: "#F1F5F9",
    overflow: "hidden"
  },
  progressFill: {
    height: 8,
    borderRadius: 4
  },
  quickQueueRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4
  },
  quickQueueBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#EFF6FF"
  },
  quickQueueText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1D4ED8"
  },
  statusTabsRow: {
    gap: 6,
    paddingBottom: 6
  },
  statusTabPill: {
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  statusTabPillActive: {
    backgroundColor: "#EFF6FF",
    borderColor: "#2563EB"
  },
  statusTabText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569"
  },
  statusTabTextActive: {
    color: "#1D4ED8",
    fontWeight: "700"
  },
  listToolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4
  },
  selectAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 36
  },
  selectAllText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#475569"
  },
  selectAllHeaderText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#64748B",
    letterSpacing: 0.4
  },
  loadedFooterText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
    paddingTop: 4
  },
  quickReportBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1"
  },
  quickReportText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155"
  },
  recentItemRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    gap: 2
  },
  recentItemName: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#0F172A"
  },
  checkboxHit: {
    width: 32,
    height: 36,
    alignItems: "center",
    justifyContent: "center"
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
    backgroundColor: "#1D4ED8",
    borderColor: "#1D4ED8"
  },
  exportBtn: {
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center"
  },
  exportBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155"
  },
  bulkBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#EFF6FF",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#BFDBFE"
  },
  bulkCountText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1D4ED8"
  },
  bulkBtnRow: {
    flexDirection: "row",
    gap: 6
  },
  bulkApproveBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#16A34A"
  },
  bulkApproveText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  bulkRejectBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#DC2626"
  },
  bulkRejectText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  appCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 12,
    gap: 10,
    backgroundColor: "#FFFFFF"
  },
  appCardSelected: {
    borderColor: "#2563EB",
    backgroundColor: "#F8FAFF"
  },
  appTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  appIdPill: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8
  },
  appIdText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#334155"
  },
  statusBadge: {
    marginLeft: "auto",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8
  },
  statusPending: {
    backgroundColor: "#FEF3C7"
  },
  statusApproved: {
    backgroundColor: "#DCFCE7"
  },
  statusRejected: {
    backgroundColor: "#FEE2E2"
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: "700"
  },
  textPending: {
    color: "#92400E"
  },
  textApproved: {
    color: "#166534"
  },
  textRejected: {
    color: "#991B1B"
  },
  applicantRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center"
  },
  avatarText: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#1D4ED8"
  },
  applicantName: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#0F172A"
  },
  metaChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6
  },
  metaChip: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8
  },
  metaChipText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569"
  },
  appFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9"
  },
  reviewActionBtn: {
    paddingHorizontal: 14,
    minHeight: 38,
    borderRadius: 8,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center"
  },
  reviewActionText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1D4ED8"
  },
  quickDecisionRow: {
    flexDirection: "row",
    gap: 6
  },
  quickApproveBtn: {
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: 8,
    backgroundColor: "#DCFCE7",
    alignItems: "center",
    justifyContent: "center"
  },
  quickApproveText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#166534"
  },
  quickRejectBtn: {
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: 8,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center"
  },
  quickRejectText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#991B1B"
  },
  loadMoreBtn: {
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC"
  },
  loadMoreText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1D4ED8"
  },
  backChip: {
    margin: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignSelf: "flex-start"
  },
  backChipText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1D4ED8"
  },
  muted: {
    fontSize: 12,
    color: "#64748B"
  },
  error: {
    color: "#DC2626",
    fontSize: 12.5,
    fontWeight: "600",
    paddingHorizontal: 4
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
    gap: 10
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
  modalCloseBtn: {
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
  centerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    padding: 20
  },
  confirmCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 18,
    gap: 12
  },
  confirmTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A"
  },
  helpBody: {
    fontSize: 13.5,
    color: "#334155",
    lineHeight: 22
  }
});
