import React, { useEffect, useMemo, useRef, useState } from "react";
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
import { File, Paths } from "expo-file-system";
import * as Crypto from "expo-crypto";
import * as Sharing from "expo-sharing";
import type {
  CG04RosterPage,
  CG04RosterExport,
  CG04RosterRow,
  CG04ReviewPage,
  CG04ReviewItem
} from "@careganga/api-contracts";
import { identityRequest } from "../identity-access/http-client";
import { NativeMemberDocuments } from "./native-member-documents";
import { NativeMemberReview } from "./native-member-review";

type Filter = {
  q: string;
  status: string;
  category: string;
  feeClass: string;
  joinedFrom: string;
  joinedTo: string;
  branch: string;
  state: string;
};

type PaginationEntry = {
  cursor: string;
  pendingOffset: number;
  memberDone: boolean;
  pendingDone: boolean;
};

const emptyFilter = (): Filter => ({
  q: "",
  status: "ALL",
  category: "ALL",
  feeClass: "ALL",
  joinedFrom: "",
  joinedTo: "",
  branch: "",
  state: ""
});

const CATEGORIES = [
  { value: "ALL", label: "All tiers" },
  { value: "ANNUAL", label: "Annual" },
  { value: "LIFETIME", label: "Lifetime" },
  { value: "HONORARY", label: "Honorary" },
  { value: "STUDENT", label: "Student" },
  { value: "OTHER", label: "Other" }
];

const FEE_CLASSES = [
  { value: "ALL", label: "All members" },
  { value: "GENERAL", label: "General (no joining fee)" },
  { value: "PAID", label: "Paid membership" }
];

function human(v: string): string {
  return v
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b[a-z]/g, c => c.toUpperCase());
}

function getInitials(name?: string): string {
  if (!name) return "CG";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatDateDisplay(iso?: string | null, fallback = "—"): string {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function statusPillStyle(status: string): { bg: string; text: string; dot: string } {
  switch (status) {
    case "ACTIVE":
      return { bg: "#DCFCE7", text: "#166534", dot: "#16A34A" };
    case "PENDING":
    case "SUBMITTED":
    case "IN_REVIEW":
      return { bg: "#FEF9C3", text: "#854D0E", dot: "#EAB308" };
    case "EXPIRED":
      return { bg: "#FEF3C7", text: "#92400E", dot: "#F97316" };
    case "CANCELLED":
    case "REJECTED":
      return { bg: "#FEE2E2", text: "#991B1B", dot: "#DC2626" };
    default:
      return { bg: "#F1F5F9", text: "#475569", dot: "#64748B" };
  }
}

export interface NativeMemberRosterProps {
  token: string;
  canExport: boolean;
  canIssueDocs: boolean;
  canReview?: boolean;
  canConfigure?: boolean;
  onExpired: () => void;
}

export function NativeMemberRoster({
  token,
  canExport,
  canIssueDocs,
  canReview = false,
  canConfigure = false,
  onExpired
}: NativeMemberRosterProps) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 600;

  const [draft, setDraft] = useState<Filter>(emptyFilter);
  const [filter, setFilter] = useState<Filter>(emptyFilter);
  const [showFilters, setShowFilters] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);

  // Combined pagination state matching Web member-roster.tsx
  const [cursor, setCursor] = useState("");
  const [pendingOffset, setPendingOffset] = useState(0);
  const [memberDone, setMemberDone] = useState(false);
  const [pendingDone, setPendingDone] = useState(false);
  const [history, setHistory] = useState<PaginationEntry[]>([]);

  const [page, setPage] = useState<CG04RosterPage | null>(null);
  const [pendingPage, setPendingPage] = useState<CG04ReviewPage | null>(null);
  const [pendingError, setPendingError] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [epoch, setEpoch] = useState(0);

  // Modals / Detail views
  const [pickerKind, setPickerKind] = useState<
    null | "status" | "category" | "feeClass" | "state" | "branch"
  >(null);
  const [chosenMember, setChosenMember] = useState<CG04RosterRow | null>(null);
  const [reviewCaseRef, setReviewCaseRef] = useState<string | null>(null);
  const [reviewQueueOpen, setReviewQueueOpen] = useState(false);

  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const listSectionY = useRef(0);
  const seq = useRef(0);
  const exporting = useRef(false);
  const foreground = useRef(true);

  async function request<T>(url: string): Promise<T> {
    const response = await identityRequest(url, {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store"
    });
    if (response.status === 401) {
      onExpired();
      throw Error("Sign in again.");
    }
    if (!response.ok) {
      throw Error(
        response.status === 403
          ? "Your role or branch cannot view these membership records."
          : response.status === 400
          ? "Check the selected membership filters."
          : response.status === 429
          ? "Too many requests. Try again shortly."
          : "Member records could not be confirmed. Refresh and retry."
      );
    }
    return (await response.json()) as T;
  }

  useEffect(() => {
    const sub = AppState.addEventListener("change", s => {
      foreground.current = s === "active";
      if (s !== "active") {
        seq.current++;
        setPage(null);
        setPendingPage(null);
        setChosenMember(null);
        setLoading(true);
      } else {
        setEpoch(x => x + 1);
      }
    });
    return () => sub.remove();
  }, []);

  const includesMembers = filter.status !== "PENDING";
  const includesPending = canReview && (filter.status === "ALL" || filter.status === "PENDING");

  useEffect(() => {
    const n = ++seq.current;
    setLoading(true);
    setError("");
    setPendingError("");

    const memberParams = new URLSearchParams({
      q: filter.q,
      status: includesMembers ? filter.status : "ALL",
      category: filter.category,
      feeClass: filter.feeClass,
      joinedFrom: filter.joinedFrom,
      joinedTo: filter.joinedTo,
      branch: filter.branch,
      state: filter.state,
      cursor: includesMembers && !memberDone ? cursor : ""
    });

    const memberPromise = request<CG04RosterPage>(
      "/api/v1/membership/members?" + memberParams.toString()
    );

    const pendingParams = new URLSearchParams({
      status: "PENDING",
      offset: String(includesPending && !pendingDone ? pendingOffset : 0),
      q: filter.q,
      category: filter.category,
      feeClass: filter.feeClass,
      submittedFrom: filter.joinedFrom,
      submittedTo: filter.joinedTo,
      branch: filter.branch,
      state: filter.state
    });

    const pendingPromise = canReview
      ? request<CG04ReviewPage>("/api/v1/membership/reviews?" + pendingParams.toString())
          .then(res => ({ ok: true as const, data: res }))
          .catch(e => ({
            ok: false as const,
            error: e instanceof Error ? e.message : "Pending applications unavailable."
          }))
      : Promise.resolve(null);

    void Promise.all([memberPromise, pendingPromise])
      .then(([memberRes, pendingRes]) => {
        if (n !== seq.current || !foreground.current) return;
        setPage(memberRes);
        if (pendingRes === null) {
          setPendingPage(null);
        } else if (pendingRes.ok) {
          setPendingPage(pendingRes.data);
        } else {
          setPendingPage(null);
          setPendingError(pendingRes.error);
        }
      })
      .catch(e => {
        if (n !== seq.current || !foreground.current) return;
        setPage(null);
        setError(e instanceof Error ? e.message : "Membership records unavailable.");
      })
      .finally(() => {
        if (n === seq.current && foreground.current) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      seq.current++;
    };
  }, [
    token,
    filter,
    cursor,
    pendingOffset,
    memberDone,
    pendingDone,
    includesMembers,
    includesPending,
    canReview,
    epoch
  ]);

  const applyFilters = () => {
    if (draft.joinedFrom && draft.joinedTo && draft.joinedFrom > draft.joinedTo) {
      setError("Start date must be on or before the end date.");
      return;
    }
    setError("");
    setHistory([]);
    setCursor("");
    setPendingOffset(0);
    setMemberDone(false);
    setPendingDone(false);
    setFilter({ ...draft, q: draft.q.trim() });
  };

  const resetFilters = () => {
    const fresh = emptyFilter();
    setDraft(fresh);
    setFilter(fresh);
    setHistory([]);
    setCursor("");
    setPendingOffset(0);
    setMemberDone(false);
    setPendingDone(false);
    setError("");
  };

  const applyStatusPreset = (nextStatus: string) => {
    const next: Filter = { ...emptyFilter(), status: nextStatus };
    setDraft(next);
    setFilter(next);
    setHistory([]);
    setCursor("");
    setPendingOffset(0);
    setMemberDone(false);
    setPendingDone(false);
    setError("");
  };

  async function shareCsv() {
    if (exporting.current || !includesMembers) return;
    exporting.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    let file: File | null = null;
    try {
      const params = new URLSearchParams(filter);
      const data = await request<CG04RosterExport>(
        "/api/v1/membership/members/export?" + params.toString()
      );
      if (
        typeof data.csv !== "string" ||
        !Number.isSafeInteger(data.rows) ||
        data.rows < 0 ||
        data.rows > 500
      ) {
        throw Error("Member export could not be verified.");
      }

      const filename = "CareGanga-approved-member-roster.csv";
      if (Platform.OS === "web" && typeof document !== "undefined") {
        const blob = new Blob([data.csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
      } else {
        if (!(await Sharing.isAvailableAsync())) {
          throw Error("Private file sharing is unavailable on this device.");
        }
        file = new File(Paths.cache, `careganga-member-roster-${Crypto.randomUUID()}.csv`);
        file.create();
        file.write(data.csv);
        await Sharing.shareAsync(file.uri, {
          mimeType: "text/csv",
          dialogTitle: "Share permitted member roster"
        });
      }
      setNotice(`${data.rows} approved member records prepared. Handle this private roster securely.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Roster export unavailable.");
    } finally {
      try {
        file?.delete();
      } catch {}
      exporting.current = false;
      setBusy(false);
    }
  }

  // Merged state options (roster + pending)
  const mergedStateOptions = useMemo(() => {
    const map = new Map<string, string>();
    page?.stateOptions?.forEach(s => map.set(s.value, s.label));
    pendingPage?.pendingStates?.forEach(s => {
      if (!map.has(s.value)) map.set(s.value, s.label);
    });
    return Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [page?.stateOptions, pendingPage?.pendingStates]);

  // Merged membership plan counts
  const combinedPlans = useMemo(() => {
    const map = new Map<string, number>();
    page?.overview.byPlan?.forEach(p => map.set(p.name, (map.get(p.name) ?? 0) + p.count));
    pendingPage?.pendingPlans?.forEach(p => map.set(p.name, (map.get(p.name) ?? 0) + p.count));
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [page?.overview.byPlan, pendingPage?.pendingPlans]);

  // If reviewing a member/application case directly or opening the review queue
  if ((reviewCaseRef || reviewQueueOpen) && canReview) {
    return (
      <View style={styles.root}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setReviewCaseRef(null);
            setReviewQueueOpen(false);
            setEpoch(x => x + 1);
          }}
          style={styles.backToMembersBtn}
        >
          <Text style={styles.backToMembersText}>← Back to Members</Text>
        </Pressable>
        <NativeMemberReview
          key={reviewCaseRef ?? "queue"}
          initialCaseRef={reviewCaseRef ?? undefined}
          token={token}
          canConfigure={canConfigure}
          onExpired={onExpired}
        />
      </View>
    );
  }

  const pendingCount = canReview ? pendingPage?.overview.pending ?? null : 0;
  const totalMembersKpi =
    page && pendingCount !== null ? page.overview.total + pendingCount : undefined;
  const newThisMonthKpi =
    page && (!canReview || pendingPage?.pendingNewThisMonth !== undefined)
      ? (page.overview.newThisMonth ?? 0) + (pendingPage?.pendingNewThisMonth ?? 0)
      : undefined;

  const kpiCards = [
    {
      key: "ALL",
      label: "Total Members",
      value: totalMembersKpi,
      bg: "#EEF2FF",
      color: "#4F46E5",
      symbol: "◎"
    },
    {
      key: "ACTIVE",
      label: "Active Members",
      value: page?.overview.active,
      bg: "#DCFCE7",
      color: "#16A34A",
      symbol: "✓"
    },
    {
      key: "EXPIRED",
      label: "Expired Members",
      value: page?.overview.expired,
      bg: "#FEF3C7",
      color: "#D97706",
      symbol: "◷"
    },
    {
      key: "CANCELLED",
      label: "Cancelled Members",
      value: page?.overview.cancelled,
      bg: "#FEE2E2",
      color: "#DC2626",
      symbol: "✕"
    },
    {
      key: "NEW",
      label: "New This Month",
      value: newThisMonthKpi,
      bg: "#FCE7F3",
      color: "#DB2777",
      symbol: "★",
      clickable: false
    },
    ...(canReview
      ? [
          {
            key: "PENDING",
            label: "Pending",
            value: pendingCount ?? undefined,
            bg: "#FEF9C3",
            color: "#CA8A04",
            symbol: "◷"
          }
        ]
      : [])
  ];

  const memberRows = includesMembers && !memberDone ? page?.items ?? [] : [];
  const applicationRows: CG04ReviewItem[] =
    includesPending && !pendingDone ? pendingPage?.items ?? [] : [];
  const totalDisplayedRecords = memberRows.length + applicationRows.length;

  const canNext =
    (includesMembers && !memberDone && Boolean(page?.nextCursor)) ||
    (includesPending && !pendingDone && Boolean(pendingPage?.hasMore));

  const statusFilterOptions = [
    { value: "ALL", label: "All statuses" },
    ...(canReview ? [{ value: "PENDING", label: "Pending" }] : []),
    { value: "ACTIVE", label: "Active" },
    { value: "EXPIRED", label: "Expired" },
    { value: "SUSPENDED", label: "Suspended" },
    { value: "CANCELLED", label: "Cancelled" }
  ];

  const statusTabs = [
    { key: "ALL", label: "All Members", count: totalMembersKpi ?? 0 },
    { key: "ACTIVE", label: "Active", count: page?.overview.active ?? 0 },
    ...(canReview ? [{ key: "PENDING", label: "Pending", count: pendingCount ?? 0 }] : []),
    { key: "EXPIRED", label: "Expired", count: page?.overview.expired ?? 0 },
    { key: "CANCELLED", label: "Cancelled", count: page?.overview.cancelled ?? 0 }
  ];

  const summaryBreakdown = [
    { label: "Active", count: page?.overview.active ?? 0, dot: "#16A34A" },
    ...(canReview
      ? [{ label: "Pending", count: pendingCount ?? 0, dot: "#EAB308" }]
      : []),
    { label: "Expired", count: page?.overview.expired ?? 0, dot: "#F97316" },
    { label: "Cancelled", count: page?.overview.cancelled ?? 0, dot: "#DC2626" },
    { label: "Suspended", count: page?.overview.suspended ?? 0, dot: "#64748B" }
  ];
  const summaryTotal = summaryBreakdown.reduce((sum, x) => sum + x.count, 0);
  const planTotal = combinedPlans.reduce((sum, p) => sum + p.count, 0);

  const disabled = busy || loading;

  return (
    <View style={styles.root}>
      {/* Command Center Header */}
      <View style={styles.commandBar}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.titleRow}>
            <Text accessibilityRole="header" style={styles.pageTitle} numberOfLines={1}>
              Members
            </Text>
            <View style={styles.verifiedBadge}>
              <Text style={styles.verifiedCheck}>✓</Text>
            </View>
          </View>
          <Text style={styles.pageSubtitle} numberOfLines={1}>
            Complete Command Center &amp; Control Panel
          </Text>
        </View>

        <View style={styles.commandActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Members Help"
            onPress={() => setHelpOpen(true)}
            style={styles.helpBtn}
          >
            <Text style={styles.helpBtnText}>?</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh members"
            onPress={() => setEpoch(x => x + 1)}
            disabled={busy}
            style={styles.refreshHeaderBtn}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#7C3AED" />
            ) : (
              <Text style={styles.refreshHeaderText}>Refresh</Text>
            )}
          </Pressable>
        </View>
      </View>

      <ScrollView
        ref={scrollViewRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.page}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              setEpoch(x => x + 1);
            }}
            colors={["#7C3AED"]}
            tintColor="#7C3AED"
          />
        }
      >
        {!!error && (
          <View style={styles.errorBanner}>
            <Text accessibilityRole="alert" style={styles.errorText}>
              {error}
            </Text>
          </View>
        )}
        {!!pendingError && (
          <View style={styles.warnBanner}>
            <Text style={styles.warnText}>{pendingError}</Text>
          </View>
        )}
        {!!notice && (
          <View style={styles.noticeBanner}>
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        )}

        {/* 6 KPI Summary Cards */}
        <View style={styles.kpiGrid}>
          {kpiCards.map(card => {
            const isSelected =
              card.clickable !== false &&
              filter.status === card.key &&
              card.key !== "ALL";
            return (
              <Pressable
                key={card.label}
                disabled={card.clickable === false}
                onPress={() => {
                  if (card.clickable !== false) {
                    applyStatusPreset(filter.status === card.key ? "ALL" : card.key);
                  }
                }}
                style={[
                  styles.kpiCard,
                  isTablet ? styles.kpiCardTablet : styles.kpiCardPhone,
                  isSelected && styles.kpiCardSelected
                ]}
              >
                <View style={[styles.kpiIconCircle, { backgroundColor: card.bg }]}>
                  <Text style={[styles.kpiSymbol, { color: card.color }]}>{card.symbol}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.kpiLabel} numberOfLines={2}>
                    {card.label}
                  </Text>
                  <Text style={styles.kpiValue} numberOfLines={1}>
                    {card.value !== undefined ? String(card.value) : "—"}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Collapsible Advanced Filters Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>Advanced Filters</Text>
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
              <TextInput
                accessibilityLabel="Member name, mobile, email, member ID"
                placeholder="Name, mobile, email, member ID"
                placeholderTextColor="#94A3B8"
                value={draft.q}
                maxLength={100}
                onChangeText={v => setDraft(x => ({ ...x, q: v }))}
                onSubmitEditing={applyFilters}
                style={styles.input}
              />

              <View style={styles.twoColRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.fieldLabel}>MEMBERSHIP STATUS</Text>
                  <Pressable
                    disabled={disabled}
                    onPress={() => setPickerKind("status")}
                    style={styles.dropdownBtn}
                  >
                    <Text style={styles.dropdownText} numberOfLines={1}>
                      {statusFilterOptions.find(s => s.value === draft.status)?.label ??
                        "All statuses"}
                    </Text>
                    <Text style={styles.chevronText}>▾</Text>
                  </Pressable>
                </View>

                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.fieldLabel}>MEMBERSHIP TYPE</Text>
                  <Pressable
                    disabled={disabled}
                    onPress={() => setPickerKind("category")}
                    style={styles.dropdownBtn}
                  >
                    <Text style={styles.dropdownText} numberOfLines={1}>
                      {CATEGORIES.find(c => c.value === draft.category)?.label ?? "All tiers"}
                    </Text>
                    <Text style={styles.chevronText}>▾</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.fieldLabel}>FEE CATEGORY</Text>
                  <Pressable
                    disabled={disabled}
                    onPress={() => setPickerKind("feeClass")}
                    style={styles.dropdownBtn}
                  >
                    <Text style={styles.dropdownText} numberOfLines={1}>
                      {FEE_CLASSES.find(f => f.value === draft.feeClass)?.label ?? "All members"}
                    </Text>
                    <Text style={styles.chevronText}>▾</Text>
                  </Pressable>
                </View>

                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.fieldLabel}>STATE</Text>
                  <Pressable
                    disabled={disabled}
                    onPress={() => setPickerKind("state")}
                    style={styles.dropdownBtn}
                  >
                    <Text style={styles.dropdownText} numberOfLines={1}>
                      {draft.state
                        ? mergedStateOptions.find(s => s.value === draft.state)?.label ??
                          draft.state
                        : "All permitted states"}
                    </Text>
                    <Text style={styles.chevronText}>▾</Text>
                  </Pressable>
                </View>
              </View>

              <View style={{ gap: 4 }}>
                <Text style={styles.fieldLabel}>FOUNDATION BRANCH</Text>
                <Pressable
                  disabled={disabled}
                  onPress={() => setPickerKind("branch")}
                  style={styles.dropdownBtn}
                >
                  <Text style={styles.dropdownText} numberOfLines={1}>
                    {draft.branch
                      ? page?.branchOptions.find(b => b.value === draft.branch)?.label ??
                        draft.branch
                      : "All permitted branches"}
                  </Text>
                  <Text style={styles.chevronText}>▾</Text>
                </Pressable>
              </View>

              <View style={styles.twoColRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.fieldLabel}>JOIN DATE FROM (YYYY-MM-DD)</Text>
                  <TextInput
                    value={draft.joinedFrom}
                    onChangeText={v => setDraft(x => ({ ...x, joinedFrom: v }))}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#94A3B8"
                    maxLength={10}
                    autoCapitalize="none"
                    editable={!disabled}
                    style={styles.input}
                  />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.fieldLabel}>JOIN DATE TO (YYYY-MM-DD)</Text>
                  <TextInput
                    value={draft.joinedTo}
                    onChangeText={v => setDraft(x => ({ ...x, joinedTo: v }))}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#94A3B8"
                    maxLength={10}
                    autoCapitalize="none"
                    editable={!disabled}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.filterFooterBtns}>
                <Pressable disabled={disabled} onPress={resetFilters} style={styles.resetBtn}>
                  <Text style={styles.resetBtnText}>Reset</Text>
                </Pressable>
                <Pressable disabled={disabled} onPress={applyFilters} style={styles.applyFiltersBtn}>
                  <Text style={styles.applyFiltersText}>Apply Filters</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        {/* Status Tabs + Refresh / Export Approved + Members List */}
        <View
          style={styles.card}
          onLayout={e => {
            listSectionY.current = e.nativeEvent.layout.y;
          }}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.statusTabsRow}
          >
            {statusTabs.map(tab => {
              const isActive = filter.status === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  disabled={disabled}
                  onPress={() => applyStatusPreset(tab.key)}
                  style={[styles.statusTabPill, isActive && styles.statusTabPillActive]}
                >
                  <Text style={[styles.statusTabText, isActive && styles.statusTabTextActive]}>
                    {tab.label} ({tab.count})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.listToolbar}>
            <Pressable
              disabled={busy}
              onPress={() => setEpoch(x => x + 1)}
              style={styles.toolbarBtn}
            >
              <Text style={styles.toolbarBtnText}>Refresh</Text>
            </Pressable>
            {canExport && (
              <Pressable
                disabled={disabled || !page || !includesMembers}
                onPress={() => void shareCsv()}
                style={[
                  styles.toolbarBtn,
                  (disabled || !page || !includesMembers) && { opacity: 0.45 }
                ]}
              >
                <Text style={styles.toolbarBtnText}>
                  {busy ? "Preparing…" : "Export approved"}
                </Text>
              </Pressable>
            )}
          </View>

          {loading && (
            <ActivityIndicator
              accessibilityLabel="Loading permitted members"
              style={{ marginVertical: 16 }}
              color="#7C3AED"
            />
          )}

          {!loading && totalDisplayedRecords === 0 && (
            <Text style={styles.emptyRecordsText}>
              No membership records match your permitted filters.
            </Text>
          )}

          {/* Pending Applications (when canReview & includesPending) */}
          {!loading &&
            applicationRows.map(app => {
              const pill = statusPillStyle(app.status);
              return (
                <View key={`app-${app.caseRef}`} style={styles.memberCard}>
                  <View style={styles.memberTopRow}>
                    <View style={styles.idPill}>
                      <Text style={styles.idPillText}>{app.applicationNumber}</Text>
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: pill.bg }]}>
                      <View style={[styles.statusDot, { backgroundColor: pill.dot }]} />
                      <Text style={[styles.statusPillText, { color: pill.text }]}>
                        {human(app.status)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.memberIdentityRow}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{getInitials(app.name)}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.memberName} numberOfLines={1}>
                        {app.name}
                      </Text>
                      <Text style={styles.muted} numberOfLines={1}>
                        {app.mobile || "No mobile"}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.metaGrid}>
                    <View style={styles.metaCell}>
                      <Text style={styles.metaLabel}>MEMBERSHIP TYPE</Text>
                      <Text style={styles.metaValue} numberOfLines={1}>
                        {app.plan} ({human(app.category)})
                      </Text>
                    </View>
                    <View style={styles.metaCell}>
                      <Text style={styles.metaLabel}>LOCATION</Text>
                      <Text style={styles.metaValue} numberOfLines={1}>
                        {app.city ? `${app.city}, ` : ""}
                        {app.district || app.state || "Foundation"}
                      </Text>
                    </View>
                    <View style={styles.metaCell}>
                      <Text style={styles.metaLabel}>APPLIED DATE</Text>
                      <Text style={styles.metaValue} numberOfLines={1}>
                        {formatDateDisplay(app.submittedAt)}
                      </Text>
                    </View>
                    <View style={styles.metaCell}>
                      <Text style={styles.metaLabel}>EXPIRY DATE</Text>
                      <Text style={styles.metaValue} numberOfLines={1}>
                        After activation
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => setReviewCaseRef(app.caseRef)}
                    style={styles.viewDetailsBtn}
                  >
                    <Text style={styles.viewDetailsText}>View Details</Text>
                  </Pressable>
                </View>
              );
            })}

          {/* Approved / Roster Members */}
          {!loading &&
            memberRows.map(m => {
              const pill = statusPillStyle(m.status);
              return (
                <View key={m.ref} style={styles.memberCard}>
                  <View style={styles.memberTopRow}>
                    <View style={styles.idPill}>
                      <Text style={styles.idPillText}>{m.memberNumber}</Text>
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: pill.bg }]}>
                      <View style={[styles.statusDot, { backgroundColor: pill.dot }]} />
                      <Text style={[styles.statusPillText, { color: pill.text }]}>
                        {human(m.status)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.memberIdentityRow}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{getInitials(m.name)}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.memberName} numberOfLines={1}>
                        {m.name}
                      </Text>
                      <Text style={styles.muted} numberOfLines={1}>
                        {m.mobile}
                        {m.email ? ` • ${m.email}` : ""}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.metaGrid}>
                    <View style={styles.metaCell}>
                      <Text style={styles.metaLabel}>MEMBERSHIP TYPE</Text>
                      <Text style={styles.metaValue} numberOfLines={1}>
                        {m.plan} ({human(m.category)})
                      </Text>
                    </View>
                    <View style={styles.metaCell}>
                      <Text style={styles.metaLabel}>LOCATION</Text>
                      <Text style={styles.metaValue} numberOfLines={1}>
                        {m.city}, {m.district}
                        {m.state ? `, ${m.state}` : ""}
                      </Text>
                    </View>
                    <View style={styles.metaCell}>
                      <Text style={styles.metaLabel}>JOIN DATE</Text>
                      <Text style={styles.metaValue} numberOfLines={1}>
                        {m.joinedOn}
                      </Text>
                    </View>
                    <View style={styles.metaCell}>
                      <Text style={styles.metaLabel}>EXPIRY DATE</Text>
                      <Text style={styles.metaValue} numberOfLines={1}>
                        {m.expiresOn ?? "Lifetime"}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => {
                      if (m.status === "ACTIVE" && canReview && m.reviewCaseRef) {
                        setReviewCaseRef(m.reviewCaseRef);
                      } else {
                        setChosenMember(m);
                      }
                    }}
                    style={styles.viewDetailsBtn}
                  >
                    <Text style={styles.viewDetailsText}>View Details</Text>
                  </Pressable>
                </View>
              );
            })}

          {/* Pagination Footer */}
          <View style={styles.paginationFooter}>
            <Text style={styles.muted}>
              Showing {totalDisplayedRecords} records on page {history.length + 1}
            </Text>
            <View style={styles.paginationBtns}>
              <Pressable
                disabled={disabled || !history.length}
                onPress={() => {
                  const prev = history.at(-1);
                  if (!prev) return;
                  setCursor(prev.cursor);
                  setPendingOffset(prev.pendingOffset);
                  setMemberDone(prev.memberDone);
                  setPendingDone(prev.pendingDone);
                  setHistory(h => h.slice(0, -1));
                }}
                style={[styles.pageBtn, (disabled || !history.length) && { opacity: 0.45 }]}
              >
                <Text style={styles.pageBtnText}>Previous page</Text>
              </Pressable>

              <Pressable
                disabled={disabled || !canNext || Boolean(pendingError)}
                onPress={() => {
                  setHistory(h => [
                    ...h,
                    { cursor, pendingOffset, memberDone, pendingDone }
                  ]);
                  if (includesMembers && !memberDone && page?.nextCursor) {
                    setCursor(page.nextCursor);
                  } else {
                    setMemberDone(true);
                  }
                  if (includesPending && !pendingDone && pendingPage?.hasMore) {
                    setPendingOffset(o => o + (pendingPage.items.length || 25));
                  } else {
                    setPendingDone(true);
                  }
                }}
                style={[
                  styles.pageBtn,
                  (disabled || !canNext || Boolean(pendingError)) && { opacity: 0.45 }
                ]}
              >
                <Text style={styles.pageBtnText}>Next page</Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Membership Summary Card (Donut Ring + Legend) */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Membership Summary</Text>
          <View style={styles.donutWrap}>
            <View style={styles.donutOuter}>
              <View style={styles.donutInner}>
                <Text style={styles.donutTotal}>{summaryTotal}</Text>
                <Text style={styles.donutSub}>Total records</Text>
              </View>
            </View>
          </View>
          <View style={styles.legendList}>
            {summaryBreakdown.map(item => (
              <View key={item.label} style={styles.legendRow}>
                <View style={styles.legendLeft}>
                  <View style={[styles.legendDot, { backgroundColor: item.dot }]} />
                  <Text style={styles.legendLabel}>{item.label}</Text>
                </View>
                <Text style={styles.legendCount}>{item.count}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Membership Types Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Membership Types</Text>
          {combinedPlans.length === 0 ? (
            <Text style={styles.muted}>No membership type totals available.</Text>
          ) : (
            <View style={{ gap: 10 }}>
              {combinedPlans.map(p => {
                const pct = planTotal > 0 ? Math.round((p.count / planTotal) * 100) : 0;
                return (
                  <View key={p.name} style={{ gap: 4 }}>
                    <View style={styles.legendRow}>
                      <Text style={styles.legendLabel}>{p.name}</Text>
                      <Text style={styles.muted}>
                        {pct}% · {p.count} records
                      </Text>
                    </View>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${pct}%` }]} />
                    </View>
                  </View>
                );
              })}
              {page?.overview.byPlanTruncated && (
                <Text style={styles.muted}>Showing top membership plans.</Text>
              )}
            </View>
          )}
        </View>

        {/* Quick Actions Card */}
        {(canReview || canExport) && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Quick Actions</Text>
            <View style={styles.quickActionsRow}>
              {canReview && (
                <Pressable
                  onPress={() => {
                    applyStatusPreset("PENDING");
                    scrollViewRef.current?.scrollTo({
                      y: Math.max(0, listSectionY.current - 12),
                      animated: true
                    });
                  }}
                  style={styles.quickActionBtn}
                >
                  <Text style={styles.quickActionText}>Review applications</Text>
                </Pressable>
              )}
              {canReview && (
                <Pressable
                  onPress={() => setReviewQueueOpen(true)}
                  style={styles.quickActionBtn}
                >
                  <Text style={styles.quickActionText}>Open review queue</Text>
                </Pressable>
              )}
              {canExport && (
                <Pressable
                  disabled={disabled || !page || !includesMembers}
                  onPress={() => void shareCsv()}
                  style={[
                    styles.quickActionBtn,
                    (disabled || !page || !includesMembers) && { opacity: 0.45 }
                  ]}
                >
                  <Text style={styles.quickActionText}>Download Approved</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}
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
                {pickerKind === "status"
                  ? "Membership Status"
                  : pickerKind === "category"
                  ? "Membership Type"
                  : pickerKind === "feeClass"
                  ? "Fee Category"
                  : pickerKind === "state"
                  ? "State"
                  : "Foundation Branch"}
              </Text>
              <Pressable onPress={() => setPickerKind(null)} style={styles.modalCloseBtn}>
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {pickerKind === "status" &&
                statusFilterOptions.map(o => (
                  <Pressable
                    key={o.value}
                    onPress={() => {
                      setDraft(x => ({ ...x, status: o.value }));
                      setPickerKind(null);
                    }}
                    style={[
                      styles.pickerRow,
                      draft.status === o.value && styles.pickerRowSelected
                    ]}
                  >
                    <Text style={styles.pickerText}>{o.label}</Text>
                  </Pressable>
                ))}
              {pickerKind === "category" &&
                CATEGORIES.map(o => (
                  <Pressable
                    key={o.value}
                    onPress={() => {
                      setDraft(x => ({ ...x, category: o.value }));
                      setPickerKind(null);
                    }}
                    style={[
                      styles.pickerRow,
                      draft.category === o.value && styles.pickerRowSelected
                    ]}
                  >
                    <Text style={styles.pickerText}>{o.label}</Text>
                  </Pressable>
                ))}
              {pickerKind === "feeClass" &&
                FEE_CLASSES.map(o => (
                  <Pressable
                    key={o.value}
                    onPress={() => {
                      setDraft(x => ({ ...x, feeClass: o.value }));
                      setPickerKind(null);
                    }}
                    style={[
                      styles.pickerRow,
                      draft.feeClass === o.value && styles.pickerRowSelected
                    ]}
                  >
                    <Text style={styles.pickerText}>{o.label}</Text>
                  </Pressable>
                ))}
              {pickerKind === "state" &&
                [{ value: "", label: "All permitted states" }, ...mergedStateOptions].map(o => (
                  <Pressable
                    key={o.value || "all-states"}
                    onPress={() => {
                      setDraft(x => ({ ...x, state: o.value }));
                      setPickerKind(null);
                    }}
                    style={[
                      styles.pickerRow,
                      draft.state === o.value && styles.pickerRowSelected
                    ]}
                  >
                    <Text style={styles.pickerText}>{o.label}</Text>
                  </Pressable>
                ))}
              {pickerKind === "branch" &&
                [{ value: "", label: "All permitted branches" }, ...(page?.branchOptions ?? [])].map(
                  o => (
                    <Pressable
                      key={o.value || "all-branches"}
                      onPress={() => {
                        setDraft(x => ({ ...x, branch: o.value }));
                        setPickerKind(null);
                      }}
                      style={[
                        styles.pickerRow,
                        draft.branch === o.value && styles.pickerRowSelected
                      ]}
                    >
                      <Text style={styles.pickerText}>{o.label}</Text>
                    </Pressable>
                  )
                )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Member Details Modal (with Card Preview & CG19 Documents) */}
      <Modal
        visible={Boolean(chosenMember)}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setChosenMember(null)}
      >
        {chosenMember && (
          <ScrollView style={styles.root} contentContainerStyle={styles.detailModalBody}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setChosenMember(null)}
              style={styles.backToMembersBtn}
            >
              <Text style={styles.backToMembersText}>← Back to Members</Text>
            </Pressable>

            <View style={styles.card}>
              <Text style={styles.detailHeading}>{chosenMember.name}</Text>
              <Text style={styles.muted}>
                {chosenMember.memberNumber} · {human(chosenMember.status)}
              </Text>
              <Text style={styles.detailLine}>
                Plan: {chosenMember.plan} ({human(chosenMember.category)})
              </Text>
              <Text style={styles.detailLine}>
                Joined: {chosenMember.joinedOn} · Valid until:{" "}
                {chosenMember.expiresOn ?? "Lifetime"}
              </Text>
              <Text style={styles.detailLine}>
                Location: {chosenMember.city}, {chosenMember.district}
                {chosenMember.state ? `, ${chosenMember.state}` : ""} ·{" "}
                {chosenMember.branch ?? "Foundation"}
              </Text>
              <Text style={styles.detailLine}>
                Contact: {chosenMember.mobile}
                {chosenMember.email ? ` · ${chosenMember.email}` : ""}
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Member card preview — not issued</Text>
              <Text style={styles.muted}>
                Actual signed card, certificate and QR are only available after verified CG19
                issuance. This preview is not proof of membership.
              </Text>
              <View style={styles.cardFace}>
                <Text style={styles.faceTag}>CAREGANGA FOUNDATION · MEMBER</Text>
                <Text style={styles.faceName}>{chosenMember.name}</Text>
                <Text style={styles.faceText}>
                  Membership number: {chosenMember.memberNumber}
                </Text>
                <Text style={styles.faceText}>
                  Plan: {chosenMember.plan} · {human(chosenMember.category)}
                </Text>
                <Text style={styles.faceText}>Status: {human(chosenMember.status)}</Text>
                <Text style={styles.faceText}>
                  Valid until: {chosenMember.expiresOn ?? "Lifetime"}
                </Text>
              </View>
              <View style={styles.cardFace}>
                <Text style={styles.faceTag}>MEMBERSHIP INFORMATION</Text>
                <Text style={styles.faceText}>
                  Branch: {chosenMember.branch ?? "Foundation"}
                </Text>
                <Text style={styles.faceText}>Joined: {chosenMember.joinedOn}</Text>
                <Text style={styles.faceText}>No verification QR issued</Text>
              </View>
            </View>

            {canIssueDocs && (
              <NativeMemberDocuments
                token={token}
                memberRef={chosenMember.ref}
                memberNumber={chosenMember.memberNumber}
                onExpired={onExpired}
              />
            )}
          </ScrollView>
        )}
      </Modal>

      {/* Help Modal */}
      <Modal
        visible={helpOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHelpOpen(false)}
      >
        <View style={styles.centerBackdrop}>
          <View style={styles.confirmCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Members Directory Guide</Text>
              <Pressable onPress={() => setHelpOpen(false)} style={styles.modalCloseBtn}>
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>
            <Text style={styles.helpBody}>
              • Tap any KPI card or Status Tab to filter members by status.{"\n"}
              • Use Advanced Filters to search by keyword, tier, fee category, state, branch, or
              join dates.{"\n"}
              • Tap View Details on any member card to inspect their profile, card preview, or
              review/issue official documents.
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
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A"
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
  verifiedCheck: {
    fontSize: 10,
    fontWeight: "800",
    color: "#2563EB"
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
  refreshHeaderBtn: {
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  refreshHeaderText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155"
  },
  page: {
    padding: 14,
    paddingBottom: 96,
    gap: 12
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
    color: "#DC2626"
  },
  warnBanner: {
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: 10,
    padding: 12
  },
  warnText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#92400E"
  },
  noticeBanner: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 10,
    padding: 12
  },
  noticeText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#059669"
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
    borderColor: "#7C3AED",
    borderWidth: 1.5,
    backgroundColor: "#F5F3FF"
  },
  kpiIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0
  },
  kpiSymbol: {
    fontSize: 16,
    fontWeight: "800"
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
  cardTitle: {
    fontSize: 15,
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
  input: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 46,
    fontSize: 13.5,
    color: "#0F172A",
    backgroundColor: "#FFFFFF"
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
  dropdownText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
    color: "#0F172A"
  },
  chevronText: {
    fontSize: 12,
    color: "#64748B"
  },
  filterFooterBtns: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4
  },
  resetBtn: {
    flex: 1,
    minHeight: 48,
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
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: "#7C3AED",
    alignItems: "center",
    justifyContent: "center"
  },
  applyFiltersText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  statusTabsRow: {
    gap: 6,
    paddingBottom: 4
  },
  statusTabPill: {
    paddingHorizontal: 12,
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  statusTabPillActive: {
    backgroundColor: "#F5F3FF",
    borderColor: "#7C3AED"
  },
  statusTabText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#475569"
  },
  statusTabTextActive: {
    color: "#6D28D9",
    fontWeight: "700"
  },
  listToolbar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8
  },
  toolbarBtn: {
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center"
  },
  toolbarBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155"
  },
  emptyRecordsText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#6D28D9",
    paddingVertical: 14
  },
  memberCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 12,
    gap: 10,
    backgroundColor: "#FFFFFF"
  },
  memberTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  idPill: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8
  },
  idPillText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#334155"
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700"
  },
  memberIdentityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#EEF2FF",
    alignItems: "center",
    justifyContent: "center"
  },
  avatarText: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#4F46E5"
  },
  memberName: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#0F172A"
  },
  muted: {
    fontSize: 12,
    color: "#64748B"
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
    gap: 2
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
  viewDetailsBtn: {
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: "#EEF2FF",
    alignItems: "center",
    justifyContent: "center"
  },
  viewDetailsText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#4F46E5"
  },
  paginationFooter: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    gap: 8
  },
  paginationBtns: {
    flexDirection: "row",
    gap: 8
  },
  pageBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  pageBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155"
  },
  donutWrap: {
    alignItems: "center",
    paddingVertical: 8
  },
  donutOuter: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 14,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  donutInner: {
    alignItems: "center",
    justifyContent: "center"
  },
  donutTotal: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0F172A"
  },
  donutSub: {
    fontSize: 10.5,
    color: "#64748B",
    fontWeight: "600"
  },
  legendList: {
    gap: 6
  },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  legendLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  legendLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155"
  },
  legendCount: {
    fontSize: 13,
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
    borderRadius: 4,
    backgroundColor: "#7C3AED"
  },
  quickActionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  quickActionBtn: {
    flex: 1,
    minWidth: 130,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10
  },
  quickActionText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1D4ED8",
    textAlign: "center"
  },
  backToMembersBtn: {
    margin: 14,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignSelf: "flex-start"
  },
  backToMembersText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#4F46E5"
  },
  detailModalBody: {
    padding: 14,
    gap: 12,
    paddingBottom: 40
  },
  detailHeading: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A"
  },
  detailLine: {
    fontSize: 13,
    color: "#334155"
  },
  cardFace: {
    backgroundColor: "#1D4ED8",
    borderRadius: 12,
    padding: 15,
    gap: 6
  },
  faceTag: {
    fontSize: 11,
    fontWeight: "700",
    color: "#DBEAFE"
  },
  faceName: {
    fontSize: 19,
    fontWeight: "800",
    color: "#FFFFFF"
  },
  faceText: {
    fontSize: 12.5,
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
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center"
  },
  modalCloseText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#475569"
  },
  pickerRow: {
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
    minHeight: 46,
    justifyContent: "center"
  },
  pickerRowSelected: {
    backgroundColor: "#F5F3FF"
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
  helpBody: {
    fontSize: 13.5,
    color: "#334155",
    lineHeight: 22
  }
});
