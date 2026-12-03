import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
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
  CG04VolunteerReviewCase,
  CG04VolunteerReviewPage,
  CG04VolunteerReviewPolicy,
  CG04VolunteerRosterPage,
  CG04VolunteerRosterExport
} from "@careganga/api-contracts";
import { identityRequest } from "../identity-access/http-client";
import { NativeVolunteerCardIssuer } from "./native-volunteer-card-issuer";
import { NativeVolunteerReimbursement } from "./native-volunteer-reimbursement";
import { NativeVolunteerStaffIntake } from "./native-volunteer-staff-intake";
import { NativeVolunteerStaffRegistration } from "./native-volunteer-staff-registration";

type Decision = "APPROVE" | "RETURN" | "REJECT";
type DetailTab =
  | "OVERVIEW"
  | "PERSONAL"
  | "VOLUNTEER"
  | "DOCUMENTS"
  | "GENERATED"
  | "EXPENSES"
  | "COMMUNICATION"
  | "WORKFLOW"
  | "ACTIVITY";

type Pending = {
  ref: string;
  body: { requestKey: string; expectedRevision: number; action: Decision; remarks: string };
  digest: string;
};

const REVIEW_STATUSES = [
  { value: "ALL", label: "All Status" },
  { value: "ACTIVE", label: "Active" },
  { value: "PENDING", label: "Pending" },
  { value: "SUBMITTED", label: "Pending review" },
  { value: "PENDING_OWNER", label: "Approved · activation pending" },
  { value: "RETURNED", label: "Returned" },
  { value: "REJECTED", label: "Rejected" },
  { value: "OWNER_COMPLETED", label: "Activated" }
];

const ROSTER_STATUSES = [
  { value: "ALL", label: "All Status" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "SUSPENDED", label: "Suspended" }
];

const AVAILABILITIES = [
  { value: "ALL", label: "All" },
  { value: "FULL_TIME", label: "Full Time" },
  { value: "PART_TIME", label: "Part Time" },
  { value: "WEEKENDS", label: "Weekends" },
  { value: "FLEXIBLE", label: "Flexible" }
];

function label(v: string): string {
  if (v === "SUBMITTED") return "Pending Review";
  if (v === "IN_REVIEW") return "Under Review";
  if (v === "PENDING_OWNER") return "Awaiting activation";
  if (v === "OWNER_COMPLETED") return "Active";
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

function formatDate(iso?: string | null, fallback = "—"): string {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function statusPillTheme(status: string): { bg: string; text: string; dot: string } {
  switch (status) {
    case "ACTIVE":
    case "OWNER_COMPLETED":
      return { bg: "#DCFCE7", text: "#166534", dot: "#10B981" };
    case "SUBMITTED":
    case "IN_REVIEW":
    case "PENDING":
    case "PENDING_OWNER":
      return { bg: "#FEF3C7", text: "#92400E", dot: "#F59E0B" };
    case "REJECTED":
      return { bg: "#FEE2E2", text: "#991B1B", dot: "#EF4444" };
    case "RETURNED":
      return { bg: "#EFF6FF", text: "#1D4ED8", dot: "#2563EB" };
    default:
      return { bg: "#F1F5F9", text: "#475569", dot: "#64748B" };
  }
}

async function request<T>(token: string, path: string, body?: Record<string, unknown>): Promise<T> {
  const r = await identityRequest(path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const v: unknown = await r.json().catch(() => null);
  if (!r.ok || v === null) {
    throw Object.assign(
      new Error(
        v && typeof v === "object" && typeof (v as { message?: unknown }).message === "string"
          ? (v as { message: string }).message
          : r.status === 401
          ? "Sign in again."
          : r.status === 403
          ? "Your current volunteer permission is unavailable."
          : "Cannot verify this current volunteer record."
      ),
      { status: r.status }
    );
  }
  return v as T;
}

export interface NativeVolunteerStaffProps {
  token: string;
  canReview: boolean;
  canRoster: boolean;
  canExport: boolean;
  canConfigure: boolean;
  canIssueCards: boolean;
  canReimburse: boolean;
  canImport: boolean;
  onExpired: () => void;
  initialCaseRef?: string;
}

export function NativeVolunteerStaff({
  token,
  canReview,
  canRoster,
  canExport,
  canConfigure,
  canIssueCards,
  canReimburse,
  canImport,
  onExpired,
  initialCaseRef
}: NativeVolunteerStaffProps) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 600;

  const [tab, setTab] = useState<"REVIEW" | "ROSTER">(canReview ? "REVIEW" : "ROSTER");
  const [policy, setPolicy] = useState<CG04VolunteerReviewPolicy | null>(null);
  const [reviews, setReviews] = useState<CG04VolunteerReviewPage | null>(null);
  const [detail, setDetail] = useState<CG04VolunteerReviewCase | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>("OVERVIEW");
  const [roster, setRoster] = useState<CG04VolunteerRosterPage | null>(null);
  const [reimbursementRef, setReimbursementRef] = useState<string | null>(null);

  // Filters
  const [showFilters, setShowFilters] = useState(true);
  const [status, setStatus] = useState("ALL");
  const [availability, setAvailability] = useState("ALL");
  const [stateRef, setStateRef] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const [offset, setOffset] = useState(0);

  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);

  // Decision / Doc Review / Notes / Intake Modals
  const [action, setAction] = useState<Decision>("APPROVE");
  const [remarks, setRemarks] = useState("");
  const [password, setPassword] = useState("");
  const [configPassword, setConfigPassword] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [docReviewModal, setDocReviewModal] = useState<{
    fileRef: string;
    verdict: "VERIFIED" | "REJECTED";
  } | null>(null);
  const [docRemarks, setDocRemarks] = useState("");
  const [docPassword, setDocPassword] = useState("");

  // Multi-select bulk approve
  const [checkedRefs, setCheckedRefs] = useState<Set<string>>(() => new Set());
  const [bulkApproveOpen, setBulkApproveOpen] = useState(false);
  const [bulkPassword, setBulkPassword] = useState("");

  // Add / Import Volunteer modal
  const [intakeMode, setIntakeMode] = useState<null | "SINGLE" | "CSV">(null);

  // Dropdown picker modal
  const [pickerKind, setPickerKind] = useState<null | "status" | "state" | "availability">(null);

  const seq = useRef(0);
  const details = useRef(0);
  const active = useRef(true);
  const pending = useRef<Pending | null>(null);
  const tempFiles = useRef<File[]>([]);

  const scrub = () => {
    seq.current++;
    details.current++;
    setDetail(null);
    setReviews(null);
    setRoster(null);
    setPolicy(null);
    setPassword("");
    setConfigPassword("");
    setRemarks("");
    setBulkPassword("");
    setDocPassword("");
    setMessage("");
    setReimbursementRef(null);
    for (const file of tempFiles.current) {
      try {
        file.delete();
      } catch {}
    }
    tempFiles.current = [];
  };

  const refresh = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true);
    setCheckedRefs(new Set());

    const params = new URLSearchParams({
      status,
      q: applied,
      availability,
      offset: String(offset)
    });
    if (tab === "REVIEW") {
      if (stateRef) params.set("stateRef", stateRef);
      if (appliedFrom) params.set("appliedFrom", appliedFrom);
      if (appliedTo) params.set("appliedTo", appliedTo);
    }

    try {
      if (tab === "REVIEW" && canReview) {
        const [p, items] = await Promise.all([
          request<CG04VolunteerReviewPolicy>(token, "/api/v1/volunteers/reviews/policy"),
          request<CG04VolunteerReviewPage>(token, "/api/v1/volunteers/reviews?" + params.toString())
        ]);
        if (id === seq.current && active.current) {
          setPolicy(p);
          setReviews(items);
          setDetail(null);
          setMessage("");
        }
      } else if (canRoster) {
        const items = await request<CG04VolunteerRosterPage>(
          token,
          "/api/v1/volunteers/roster?" + params.toString()
        );
        if (id === seq.current && active.current) {
          setRoster(items);
          setMessage("");
        }
      }
    } catch (e) {
      if (id === seq.current) {
        setMessage(e instanceof Error ? e.message : "Volunteer records unavailable.");
        setReviews(null);
        setRoster(null);
        if (e && typeof e === "object" && "status" in e && e.status === 401) onExpired();
      }
    } finally {
      if (id === seq.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [
    token,
    tab,
    canReview,
    canRoster,
    status,
    availability,
    stateRef,
    appliedFrom,
    appliedTo,
    applied,
    offset,
    onExpired
  ]);

  useEffect(() => {
    void refresh();
    return () => {
      seq.current++;
    };
  }, [refresh]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", state => {
      active.current = state === "active";
      if (state !== "active") {
        scrub();
        setLoading(true);
      } else {
        void refresh();
      }
    });
    return () => {
      sub.remove();
      scrub();
    };
  }, [refresh]);

  const run = async (work: () => Promise<void>) => {
    if (busy || !active.current) return;
    const at = seq.current;
    setBusy(true);
    setMessage("");
    try {
      await work();
    } catch (e) {
      if (at === seq.current && active.current) {
        setMessage(
          e instanceof Error
            ? e.message
            : "The original review result is uncertain. Refresh and check its status."
        );
        if (e && typeof e === "object" && "status" in e && e.status === 401) onExpired();
      }
    } finally {
      setBusy(false);
    }
  };

  const openCase = async (ref: string, initialTab: DetailTab = "OVERVIEW", presetAction?: Decision) => {
    await run(async () => {
      const n = ++details.current;
      const d = await request<CG04VolunteerReviewCase>(token, "/api/v1/volunteers/reviews/" + ref);
      if (n === details.current && active.current) {
        setDetail(d);
        setDetailTab(initialTab);
        if (presetAction) setAction(presetAction);
      }
    });
  };

  const initialOpened = useRef(false);
  useEffect(() => {
    if (initialCaseRef && canReview && reviews && !busy && !initialOpened.current) {
      initialOpened.current = true;
      void openCase(initialCaseRef);
    }
  }, [initialCaseRef, canReview, reviews, busy]);

  const configure = () =>
    void run(async () => {
      if (!canConfigure || !configPassword) {
        throw Error("Enter current password to configure original Foundation volunteer review.");
      }
      const at = seq.current;
      const value = await request<CG04VolunteerReviewPolicy>(
        token,
        "/api/v1/volunteers/reviews/policy",
        { currentPassword: configPassword }
      );
      if (!active.current || seq.current !== at) return;
      setConfigPassword("");
      setPolicy(value);
      setMessage("Original independent volunteer review configured.");
    });

  const decide = () =>
    void run(async () => {
      if (!detail || !detail.canDecide || detail.status !== "SUBMITTED") {
        throw Error("An original submitted case and different reviewer are required.");
      }
      if (action !== "APPROVE" && remarks.trim().length < 3) {
        throw Error("Enter reason for returning or rejecting this application.");
      }
      const digest = JSON.stringify([detail.caseRef, detail.revision, action, remarks.trim()]);
      if (!pending.current || pending.current.digest !== digest) {
        pending.current = {
          ref: detail.caseRef,
          digest,
          body: {
            requestKey: Crypto.randomUUID(),
            expectedRevision: detail.revision,
            action,
            remarks: remarks.trim()
          }
        };
      }
      const p = pending.current;
      const at = seq.current;
      await request(token, "/api/v1/volunteers/reviews/" + p.ref + "/decide", {
        ...p.body,
        currentPassword: password
      });
      if (!active.current || seq.current !== at) return;
      pending.current = null;
      setPassword("");
      setRemarks("");
      setDetail(null);
      await refresh();
      if (active.current && seq.current === at + 1) {
        setMessage("Independent volunteer decision recorded.");
      }
    });

  const handleBulkApprove = () =>
    void run(async () => {
      if (!reviews || checkedRefs.size === 0) return;
      if (bulkPassword.length < 8) {
        throw Error("Enter your current Foundation password (at least 8 characters).");
      }
      const targets = reviews.items.filter(v => checkedRefs.has(v.caseRef) && v.canDecide);
      let approved = 0;
      for (const item of targets) {
        try {
          await request(token, `/api/v1/volunteers/reviews/${item.caseRef}/decide`, {
            requestKey: Crypto.randomUUID(),
            expectedRevision: item.revision,
            action: "APPROVE",
            remarks: "Approved in bulk",
            currentPassword: bulkPassword
          });
          approved += 1;
        } catch {
          // Continue remaining
        }
      }
      setBulkPassword("");
      setBulkApproveOpen(false);
      setCheckedRefs(new Set());
      await refresh();
      setMessage(`Approved ${approved} of ${targets.length} volunteer application(s).`);
    });

  const handleDocReview = () =>
    void run(async () => {
      if (!detail || !docReviewModal) return;
      if (docReviewModal.verdict === "REJECTED" && docRemarks.trim().length < 3) {
        throw Error("Enter rejection reason (at least 3 characters).");
      }
      if (docPassword.length < 8) {
        throw Error("Enter current Foundation password (at least 8 characters).");
      }
      await request(
        token,
        `/api/v1/volunteers/reviews/${detail.caseRef}/files/${docReviewModal.fileRef}/review`,
        {
          requestKey: Crypto.randomUUID(),
          expectedRevision: detail.revision,
          verdict: docReviewModal.verdict,
          remarks: docRemarks.trim(),
          currentPassword: docPassword
        }
      );
      setDocReviewModal(null);
      setDocRemarks("");
      setDocPassword("");
      const updated = await request<CG04VolunteerReviewCase>(
        token,
        "/api/v1/volunteers/reviews/" + detail.caseRef
      );
      setDetail(updated);
      setMessage("Document review recorded.");
    });

  const handleAddNote = () =>
    void run(async () => {
      if (!detail || !noteInput.trim()) return;
      await request(token, `/api/v1/volunteers/reviews/${detail.caseRef}/notes`, {
        requestKey: Crypto.randomUUID(),
        note: noteInput.trim()
      });
      setNoteInput("");
      const updated = await request<CG04VolunteerReviewCase>(
        token,
        "/api/v1/volunteers/reviews/" + detail.caseRef
      );
      setDetail(updated);
    });

  const fileAction = (path: string, mimeHint?: string, exporting = false) =>
    void run(async () => {
      const at = seq.current;
      const current = () => active.current && seq.current === at;
      const r = await identityRequest(path, { headers: { Authorization: "Bearer " + token } });
      if (!current()) return;
      if (!r.ok) {
        if (r.status === 401) onExpired();
        throw Error("This protected Foundation file could not be verified.");
      }
      const mime = (r.headers.get("content-type") ?? "").split(";")[0].trim();
      if (exporting) {
        if (mime !== "application/json") throw Error("Audited original export response is unavailable.");
        const v: CG04VolunteerRosterExport = await r.json();
        if (!current()) return;
        if (typeof v.csv !== "string" || !Number.isSafeInteger(v.rows) || v.rows > 500 || v.rows < 0) {
          throw Error("Volunteer export failed its original scope check.");
        }
        const filename = "CareGanga-approved-volunteers.csv";
        if (Platform.OS === "web" && typeof document !== "undefined") {
          const blob = new Blob([v.csv], { type: "text/csv;charset=utf-8;" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = filename;
          link.click();
          URL.revokeObjectURL(url);
        } else {
          const dest = new File(
            Paths.cache,
            "careganga-approved-volunteers-" + Crypto.randomUUID() + ".csv"
          );
          try {
            if (!current()) return;
            await dest.write(v.csv);
            tempFiles.current.push(dest);
            if (!current()) return;
            const available = await Sharing.isAvailableAsync();
            if (!current()) return;
            if (!available) throw Error("Sharing permitted original volunteers is unavailable.");
            await Sharing.shareAsync(dest.uri, {
              mimeType: "text/csv",
              dialogTitle: "Approved Foundation volunteers"
            });
          } finally {
            try {
              dest.delete();
            } catch {}
            tempFiles.current = tempFiles.current.filter(x => x.uri !== dest.uri);
          }
        }
        if (current()) setMessage(`${v.rows} permitted approved volunteers exported.`);
      } else {
        if (
          !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(mime) ||
          (mimeHint && mimeHint !== mime)
        ) {
          throw Error("Original identity document type could not be confirmed.");
        }
        const bytes = await r.arrayBuffer();
        if (!current()) return;
        if (bytes.byteLength < 1 || bytes.byteLength > 10485760) {
          throw Error("Protected proof is invalid.");
        }
        const suffix =
          mime === "application/pdf"
            ? ".pdf"
            : mime === "image/png"
            ? ".png"
            : mime === "image/webp"
            ? ".webp"
            : ".jpg";
        const dest = new File(
          Paths.cache,
          "careganga-review-proof-" + Crypto.randomUUID() + suffix
        );
        try {
          if (!current()) return;
          await dest.write(new Uint8Array(bytes));
          tempFiles.current.push(dest);
          if (!current()) return;
          const available = await Sharing.isAvailableAsync();
          if (!current()) return;
          if (!available) throw Error("Private file viewing is not available on this device.");
          await Sharing.shareAsync(dest.uri, {
            mimeType: mime,
            dialogTitle: "Private volunteer identity proof"
          });
        } finally {
          try {
            dest.delete();
          } catch {}
          tempFiles.current = tempFiles.current.filter(x => x.uri !== dest.uri);
        }
      }
    });

  const switchTo = (v: "REVIEW" | "ROSTER") => {
    seq.current++;
    details.current++;
    setTab(v);
    setReviews(null);
    setRoster(null);
    setDetail(null);
    setStatus("ALL");
    setQ("");
    setApplied("");
    setAvailability("ALL");
    setStateRef("");
    setAppliedFrom("");
    setAppliedTo("");
    setOffset(0);
    setPassword("");
    setRemarks("");
    setReimbursementRef(null);
    setCheckedRefs(new Set());
    pending.current = null;
  };

  const resetFilters = () => {
    setQ("");
    setApplied("");
    setStatus("ALL");
    setAvailability("ALL");
    setStateRef("");
    setAppliedFrom("");
    setAppliedTo("");
    setOffset(0);
  };

  const ov = reviews?.overview;
  const ovTotal = ov?.total ?? 0;
  const ovActive = ov?.active ?? 0;
  const ovPending = ov?.pending ?? 0;
  const ovRejected = ov?.rejected ?? 0;
  const pctOf = (n: number) => (ovTotal > 0 ? Math.round((100 * n) / ovTotal) : 0);

  const reviewKpis = [
    {
      key: "ALL",
      label: "Total Volunteers",
      value: ov ? String(ovTotal) : "—",
      sub: "Submitted applications",
      bg: "#DCFCE7",
      color: "#10B981",
      symbol: "👥"
    },
    {
      key: "ACTIVE",
      label: "Active Volunteers",
      value: ov ? String(ovActive) : "—",
      sub: `${pctOf(ovActive)}% of applicants`,
      bg: "#DBEAFE",
      color: "#2563EB",
      symbol: "👤"
    },
    {
      key: "REJECTED",
      label: "Rejected Applications",
      value: ov ? String(ovRejected) : "—",
      sub: `${pctOf(ovRejected)}% of applicants`,
      bg: "#FEE2E2",
      color: "#DC2626",
      symbol: "✕"
    },
    {
      key: "NEW",
      label: "New This Month",
      value: ov?.newThisMonth !== undefined ? String(ov.newThisMonth) : "—",
      sub: "Applications submitted",
      bg: "#FCE7F3",
      color: "#DB2777",
      symbol: "★",
      clickable: false
    },
    {
      key: "RATE",
      label: "Approval Rate",
      value:
        ov?.approvalRate === null || ov?.approvalRate === undefined
          ? "—"
          : `${ov.approvalRate}%`,
      sub: "Of applications reviewed",
      bg: "#DCFCE7",
      color: "#16A34A",
      symbol: "🛡",
      clickable: false
    },
    {
      key: "PENDING",
      label: "Pending Verification",
      value: ov ? String(ovPending) : "—",
      sub: `${pctOf(ovPending)}% of applicants`,
      bg: "#FEF3C7",
      color: "#D97706",
      symbol: "◷"
    }
  ];

  const statusPills = [
    { key: "ALL", label: `All Volunteers (${ovTotal})` },
    { key: "ACTIVE", label: `Active (${ovActive})` },
    { key: "PENDING", label: `Pending (${ovPending})` },
    { key: "PENDING_OWNER", label: "Awaiting activation" },
    { key: "REJECTED", label: `Rejected (${ovRejected})` },
    { key: "RETURNED", label: "Returned" }
  ];

  const decidableOnPage = useMemo(
    () => (reviews?.items ?? []).filter(v => v.canDecide),
    [reviews?.items]
  );
  const allDecidableChecked =
    decidableOnPage.length > 0 && decidableOnPage.every(v => checkedRefs.has(v.caseRef));

  const toggleAllChecked = () => {
    if (allDecidableChecked) setCheckedRefs(new Set());
    else setCheckedRefs(new Set(decidableOnPage.map(v => v.caseRef)));
  };

  const toggleOneChecked = (ref: string) => {
    setCheckedRefs(prev => {
      const next = new Set(prev);
      if (next.has(ref)) next.delete(ref);
      else next.add(ref);
      return next;
    });
  };

  const currentStatusOptions = tab === "REVIEW" ? REVIEW_STATUSES : ROSTER_STATUSES;
  const stateOptions = reviews?.stateOptions ?? [];
  const stateCounts = reviews?.stateCounts ?? [];
  const otherCount = Math.max(0, ovTotal - (ovActive + ovPending + ovRejected));

  return (
    <View style={s.root}>
      {/* Command Center Header */}
      <View style={s.commandBar}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={s.titleRow}>
            <Text accessibilityRole="header" style={s.pageTitle} numberOfLines={1}>
              Volunteers
            </Text>
            <View style={s.verifiedBadge}>
              <Text style={s.verifiedCheck}>✓</Text>
            </View>
          </View>
          <Text style={s.pageSubtitle} numberOfLines={1}>
            Complete Command Center &amp; Control Panel
          </Text>
        </View>

        <View style={s.commandActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volunteers Help"
            onPress={() => setHelpOpen(true)}
            style={s.helpBtn}
          >
            <Text style={s.helpBtnText}>?</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh volunteers"
            onPress={() => void refresh()}
            disabled={busy}
            style={s.refreshHeaderBtn}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#10B981" />
            ) : (
              <Text style={s.refreshHeaderText}>Refresh</Text>
            )}
          </Pressable>
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void refresh();
            }}
            colors={["#10B981"]}
            tintColor="#10B981"
          />
        }
      >
        {!!message && (
          <View style={s.noticeBanner}>
            <Text accessibilityRole="alert" style={s.noticeText}>
              {message}
            </Text>
          </View>
        )}

        {/* 6 KPI Summary Cards (REVIEW mode) or 4 KPI Cards (ROSTER mode) */}
        {tab === "REVIEW" && canReview && (
          <View style={s.kpiGrid}>
            {reviewKpis.map(card => {
              const isSel = card.clickable !== false && status === card.key && card.key !== "ALL";
              return (
                <Pressable
                  key={card.label}
                  disabled={card.clickable === false}
                  onPress={() => {
                    if (card.clickable !== false) {
                      setStatus(status === card.key ? "ALL" : card.key);
                      setOffset(0);
                    }
                  }}
                  style={[
                    s.kpiCard,
                    isTablet ? s.kpiCardTablet : s.kpiCardPhone,
                    isSel && s.kpiCardSelected
                  ]}
                >
                  <View style={[s.kpiIconCircle, { backgroundColor: card.bg }]}>
                    <Text style={{ fontSize: 15, fontWeight: "800", color: card.color }}>
                      {card.symbol}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.kpiLabel} numberOfLines={2}>
                      {card.label}
                    </Text>
                    <Text style={s.kpiValue} numberOfLines={1}>
                      {card.value}
                    </Text>
                    <Text style={s.kpiSub} numberOfLines={1}>
                      {card.sub}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        {tab === "ROSTER" && canRoster && roster && (
          <View style={s.kpiGrid}>
            {[
              { label: "Approved Volunteers", val: roster.overview.total, bg: "#DCFCE7" },
              { label: "Active Volunteers", val: roster.overview.active, bg: "#DBEAFE" },
              { label: "Inactive Volunteers", val: roster.overview.inactive, bg: "#FEF3C7" },
              { label: "Suspended Volunteers", val: roster.overview.suspended, bg: "#FEE2E2" }
            ].map(k => (
              <View key={k.label} style={[s.kpiCard, s.kpiCardPhone]}>
                <View style={[s.kpiIconCircle, { backgroundColor: k.bg }]}>
                  <Text style={{ fontSize: 14, fontWeight: "800", color: "#0F172A" }}>●</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.kpiLabel} numberOfLines={2}>
                    {k.label}
                  </Text>
                  <Text style={s.kpiValue}>{k.val}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Mode Switcher Tabs (Application review | Approved volunteer directory) */}
        <View style={s.modeTabsRow}>
          {canReview && (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === "REVIEW" }}
              onPress={() => switchTo("REVIEW")}
              style={[s.modeTab, tab === "REVIEW" && s.modeTabActive]}
            >
              <Text style={[s.modeTabText, tab === "REVIEW" && s.modeTabTextActive]}>
                Application review
              </Text>
            </Pressable>
          )}
          {canRoster && (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === "ROSTER" }}
              onPress={() => switchTo("ROSTER")}
              style={[s.modeTab, tab === "ROSTER" && s.modeTabActive]}
            >
              <Text style={[s.modeTabText, tab === "ROSTER" && s.modeTabTextActive]}>
                Approved volunteer directory
              </Text>
            </Pressable>
          )}
        </View>

        {/* Policy Configuration Banner */}
        {tab === "REVIEW" && canReview && policy && !policy.configured && (
          <View style={s.card}>
            <Text style={s.h2}>
              Original independent volunteer review must be configured before applicant submission.
            </Text>
            {canConfigure && (
              <>
                <TextInput
                  accessibilityLabel="Foundation current password"
                  placeholder="Enter current password"
                  placeholderTextColor="#94A3B8"
                  secureTextEntry
                  style={s.input}
                  value={configPassword}
                  onChangeText={setConfigPassword}
                />
                <Pressable
                  disabled={!configPassword || busy}
                  onPress={configure}
                  style={[s.emeraldBtn, (!configPassword || busy) && { opacity: 0.5 }]}
                >
                  <Text style={s.emeraldBtnText}>Configure original approval</Text>
                </Pressable>
              </>
            )}
          </View>
        )}

        {/* Collapsible Advanced Filters Card */}
        <View style={s.card}>
          <View style={s.cardHeaderRow}>
            <Text style={s.h2}>Advanced Filters</Text>
            <Pressable onPress={() => setShowFilters(v => !v)} style={s.toggleFiltersBtn}>
              <Text style={s.toggleFiltersText}>
                {showFilters ? "Hide Filters" : "Show Filters"}
              </Text>
            </Pressable>
          </View>

          {showFilters && (
            <View style={{ gap: 10 }}>
              <Text style={s.fieldLabel}>SEARCH KEYWORD</Text>
              <TextInput
                accessibilityLabel="Search volunteer"
                value={q}
                onChangeText={setQ}
                onSubmitEditing={() => {
                  setOffset(0);
                  setApplied(q.trim());
                }}
                style={s.input}
                placeholder="Name, Mobile, Email"
                placeholderTextColor="#94A3B8"
              />

              <View style={s.twoColRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={s.fieldLabel}>STATUS</Text>
                  <Pressable onPress={() => setPickerKind("status")} style={s.dropdownBtn}>
                    <Text style={s.dropdownText} numberOfLines={1}>
                      {currentStatusOptions.find(o => o.value === status)?.label ?? "All Status"}
                    </Text>
                    <Text style={s.chevronText}>▾</Text>
                  </Pressable>
                </View>

                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={s.fieldLabel}>AVAILABILITY</Text>
                  <Pressable onPress={() => setPickerKind("availability")} style={s.dropdownBtn}>
                    <Text style={s.dropdownText} numberOfLines={1}>
                      {AVAILABILITIES.find(a => a.value === availability)?.label ?? "All"}
                    </Text>
                    <Text style={s.chevronText}>▾</Text>
                  </Pressable>
                </View>
              </View>

              {tab === "REVIEW" && (
                <>
                  <View style={{ gap: 4 }}>
                    <Text style={s.fieldLabel}>STATE</Text>
                    <Pressable onPress={() => setPickerKind("state")} style={s.dropdownBtn}>
                      <Text style={s.dropdownText} numberOfLines={1}>
                        {stateRef
                          ? stateOptions.find(st => st.value === stateRef)?.label ?? stateRef
                          : "All States"}
                      </Text>
                      <Text style={s.chevronText}>▾</Text>
                    </Pressable>
                  </View>

                  <View style={s.twoColRow}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.fieldLabel}>APPLIED FROM (YYYY-MM-DD)</Text>
                      <TextInput
                        value={appliedFrom}
                        onChangeText={setAppliedFrom}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor="#94A3B8"
                        style={s.input}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.fieldLabel}>APPLIED TO (YYYY-MM-DD)</Text>
                      <TextInput
                        value={appliedTo}
                        onChangeText={setAppliedTo}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor="#94A3B8"
                        style={s.input}
                      />
                    </View>
                  </View>
                </>
              )}

              <View style={s.filterFooterBtns}>
                <Pressable onPress={resetFilters} style={s.resetBtn}>
                  <Text style={s.resetBtnText}>Reset</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setOffset(0);
                    setApplied(q.trim());
                  }}
                  style={s.emeraldBtn}
                >
                  <Text style={s.emeraldBtnText}>Apply Filters</Text>
                </Pressable>
                <Pressable onPress={() => void refresh()} style={s.resetBtn}>
                  <Text style={s.resetBtnText}>Refresh</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        {/* REVIEW TAB: Status Pills, Bulk Approve, List, Overview, State Breakdown, Quick Actions */}
        {tab === "REVIEW" && canReview && (
          <>
            <View style={s.card}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={s.statusPillsRow}
              >
                {statusPills.map(pill => {
                  const isSel = status === pill.key;
                  return (
                    <Pressable
                      key={pill.key}
                      onPress={() => {
                        setStatus(pill.key);
                        setOffset(0);
                      }}
                      style={[s.statusTabPill, isSel && s.statusTabPillActive]}
                    >
                      <Text style={[s.statusTabText, isSel && s.statusTabTextActive]}>
                        {pill.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Toolbar: Select All, Approve Selected, Export directory, + Add Volunteer */}
              <View style={s.listToolbar}>
                <Pressable onPress={toggleAllChecked} style={s.selectAllBtn}>
                  <View style={[s.checkboxBox, allDecidableChecked && s.checkboxBoxChecked]}>
                    {allDecidableChecked && <Text style={s.checkMark}>✓</Text>}
                  </View>
                  <Text style={s.muted}>Select</Text>
                </Pressable>

                <View style={s.toolbarRightBtns}>
                  <Pressable
                    disabled={checkedRefs.size === 0 || busy || loading}
                    onPress={() => {
                      setBulkPassword("");
                      setBulkApproveOpen(true);
                    }}
                    style={[
                      s.outlineSmallBtn,
                      (checkedRefs.size === 0 || busy || loading) && { opacity: 0.45 }
                    ]}
                  >
                    <Text style={s.outlineSmallText}>
                      Approve Selected{checkedRefs.size > 0 ? ` (${checkedRefs.size})` : ""}
                    </Text>
                  </Pressable>

                  {canExport && (
                    <Pressable onPress={() => switchTo("ROSTER")} style={s.outlineSmallBtn}>
                      <Text style={s.outlineSmallText}>Export directory</Text>
                    </Pressable>
                  )}

                  {canImport && (
                    <Pressable onPress={() => setIntakeMode("SINGLE")} style={s.addVolunteerBtn}>
                      <Text style={s.addVolunteerText}>+ Add Volunteer</Text>
                    </Pressable>
                  )}
                </View>
              </View>

              {loading && (
                <ActivityIndicator
                  accessibilityLabel="Loading volunteer applications"
                  style={{ marginVertical: 14 }}
                  color="#10B981"
                />
              )}

              {!loading && reviews && !reviews.items.length && (
                <Text style={s.emptyText}>No volunteer applications match these filters.</Text>
              )}

              {!loading &&
                reviews?.items.map(v => {
                  const isChecked = checkedRefs.has(v.caseRef);
                  const pill = statusPillTheme(v.volunteerStatus ?? v.status);
                  return (
                    <View key={v.caseRef} style={[s.volCard, isChecked && s.volCardChecked]}>
                      <View style={s.volTopRow}>
                        <Pressable
                          disabled={!v.canDecide}
                          onPress={() => toggleOneChecked(v.caseRef)}
                          style={[s.checkboxHit, !v.canDecide && { opacity: 0.35 }]}
                        >
                          <View style={[s.checkboxBox, isChecked && s.checkboxBoxChecked]}>
                            {isChecked && <Text style={s.checkMark}>✓</Text>}
                          </View>
                        </Pressable>

                        <View style={s.idPill}>
                          <Text style={s.idPillText}>
                            {v.volunteerNumber ?? v.applicationNumber}
                          </Text>
                        </View>

                        <View style={[s.statusPill, { backgroundColor: pill.bg }]}>
                          <View style={[s.statusDot, { backgroundColor: pill.dot }]} />
                          <Text style={[s.statusPillText, { color: pill.text }]}>
                            {label(v.volunteerStatus ?? v.status)}
                          </Text>
                        </View>
                      </View>

                      <View style={s.volIdentityRow}>
                        <View style={s.avatar}>
                          <Text style={s.avatarText}>{getInitials(v.name)}</Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={s.volName} numberOfLines={1}>
                            {v.name}
                          </Text>
                          <Text style={s.muted} numberOfLines={1}>
                            {v.mobile || v.department}
                          </Text>
                        </View>
                        <View style={s.loginBadge}>
                          <View
                            style={[
                              s.loginDot,
                              {
                                backgroundColor: v.loginConfigured ? "#10B981" : "#94A3B8"
                              }
                            ]}
                          />
                          <Text style={s.loginText}>
                            {v.loginConfigured ? "Login active" : "No login"}
                          </Text>
                        </View>
                      </View>

                      <View style={s.metaGrid}>
                        <View style={s.metaCell}>
                          <Text style={s.metaLabel}>LOCATION</Text>
                          <Text style={s.metaValue} numberOfLines={1}>
                            {v.district ?? "—"}
                            {v.state ? `, ${v.state}` : ""}
                          </Text>
                        </View>
                        <View style={s.metaCell}>
                          <Text style={s.metaLabel}>AVAILABILITY</Text>
                          <Text style={s.metaValue} numberOfLines={1}>
                            {label(v.availability)}
                          </Text>
                        </View>
                        <View style={s.metaCell}>
                          <Text style={s.metaLabel}>APPLIED ON</Text>
                          <Text style={s.metaValue} numberOfLines={1}>
                            {formatDate(v.submittedAt)}
                          </Text>
                        </View>
                        <View style={s.metaCell}>
                          <Text style={s.metaLabel}>REVIEWED ON</Text>
                          <Text style={s.metaValue} numberOfLines={1}>
                            {formatDate(v.reviewedAt)}
                          </Text>
                        </View>
                      </View>

                      <View style={s.volActionsRow}>
                        <Pressable
                          onPress={() => void openCase(v.caseRef, "OVERVIEW")}
                          style={s.viewReviewBtn}
                        >
                          <Text style={s.viewReviewText}>View / Review</Text>
                        </Pressable>

                        {v.canDecide && v.status === "SUBMITTED" && (
                          <View style={s.quickDecisionRow}>
                            <Pressable
                              onPress={() => void openCase(v.caseRef, "WORKFLOW", "APPROVE")}
                              style={s.quickApproveBtn}
                            >
                              <Text style={s.quickApproveText}>Approve</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => void openCase(v.caseRef, "WORKFLOW", "REJECT")}
                              style={s.quickRejectBtn}
                            >
                              <Text style={s.quickRejectText}>Reject</Text>
                            </Pressable>
                          </View>
                        )}
                      </View>
                    </View>
                  );
                })}

              {/* Pagination Footer */}
              <View style={s.paginationFooter}>
                <Text style={s.muted}>
                  {reviews && reviews.items.length > 0
                    ? `Showing ${offset + 1} to ${offset + reviews.items.length} entries`
                    : "No entries"}
                </Text>
                <View style={s.paginationControls}>
                  <Pressable
                    disabled={offset === 0 || loading || busy}
                    onPress={() => setOffset(x => Math.max(0, x - 25))}
                    style={[s.pageBtn, (offset === 0 || loading || busy) && { opacity: 0.45 }]}
                  >
                    <Text style={s.pageBtnText}>‹</Text>
                  </Pressable>
                  <View style={s.activePagePill}>
                    <Text style={s.activePageText}>{Math.floor(offset / 25) + 1}</Text>
                  </View>
                  <Pressable
                    disabled={!reviews?.hasMore || loading || busy}
                    onPress={() => setOffset(x => x + 25)}
                    style={[
                      s.pageBtn,
                      (!reviews?.hasMore || loading || busy) && { opacity: 0.45 }
                    ]}
                  >
                    <Text style={s.pageBtnText}>›</Text>
                  </Pressable>
                  <Text style={s.muted}>25 / page</Text>
                </View>
              </View>
            </View>

            {/* Volunteer Overview Donut Card */}
            <View style={s.card}>
              <Text style={s.h2}>Volunteer Overview</Text>
              <View style={s.donutWrap}>
                <View style={s.donutOuter}>
                  <Text style={s.donutTotal}>{ovTotal}</Text>
                  <Text style={s.donutSub}>Total Volunteers</Text>
                </View>
              </View>
              <View style={{ gap: 6 }}>
                {[
                  { label: "Active", count: ovActive, dot: "#10B981" },
                  { label: "Pending Verification", count: ovPending, dot: "#F59E0B" },
                  { label: "Rejected", count: ovRejected, dot: "#EF4444" },
                  ...(otherCount > 0 ? [{ label: "Other", count: otherCount, dot: "#94A3B8" }] : [])
                ].map(row => (
                  <View key={row.label} style={s.legendRow}>
                    <View style={s.legendLeft}>
                      <View style={[s.legendDot, { backgroundColor: row.dot }]} />
                      <Text style={s.legendLabel}>{row.label}</Text>
                    </View>
                    <Text style={s.legendVal}>{row.count}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Applications by State Card */}
            <View style={s.card}>
              <Text style={s.h2}>Applications by State</Text>
              {stateCounts.length === 0 ? (
                <Text style={s.muted}>No submitted applications.</Text>
              ) : (
                <View style={{ gap: 8 }}>
                  {stateCounts.map(st => {
                    const pct = pctOf(st.count);
                    return (
                      <View key={st.state} style={{ gap: 4 }}>
                        <View style={s.legendRow}>
                          <Text style={s.legendLabel}>{st.state}</Text>
                          <Text style={s.muted}>
                            {pct}% · {st.count} applicant(s)
                          </Text>
                        </View>
                        <View style={s.progressTrack}>
                          <View style={[s.progressFill, { width: `${pct}%` }]} />
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Quick Actions 2x2 Tile Grid */}
            <View style={s.card}>
              <Text style={s.h2}>Quick Actions</Text>
              <View style={s.quickGrid}>
                {canImport && (
                  <Pressable onPress={() => setIntakeMode("SINGLE")} style={s.quickTile}>
                    <Text style={s.quickTileIcon}>👤+</Text>
                    <Text style={s.quickTileText}>Add Volunteer</Text>
                  </Pressable>
                )}
                {canImport && (
                  <Pressable onPress={() => setIntakeMode("CSV")} style={s.quickTile}>
                    <Text style={s.quickTileIcon}>⤴</Text>
                    <Text style={s.quickTileText}>Import Volunteers</Text>
                  </Pressable>
                )}
                {canExport && (
                  <Pressable onPress={() => switchTo("ROSTER")} style={s.quickTile}>
                    <Text style={s.quickTileIcon}>⤵</Text>
                    <Text style={s.quickTileText}>Download Report</Text>
                  </Pressable>
                )}
                {canRoster && (
                  <Pressable onPress={() => switchTo("ROSTER")} style={s.quickTile}>
                    <Text style={s.quickTileIcon}>👥</Text>
                    <Text style={s.quickTileText}>Approved Directory</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </>
        )}

        {/* ROSTER TAB: Approved Volunteer Directory */}
        {tab === "ROSTER" && canRoster && (
          <>
            {canImport && <NativeVolunteerStaffIntake token={token} onExpired={onExpired} />}
            {roster && (
              <View style={s.card}>
                <View style={s.cardHeaderRow}>
                  <Text style={s.h2}>Approved volunteers ({roster.overview.total})</Text>
                  {canExport && (
                    <Pressable
                      onPress={() =>
                        fileAction(
                          "/api/v1/volunteers/roster/export?" +
                            new URLSearchParams({ q: applied, status, availability }).toString(),
                          undefined,
                          true
                        )
                      }
                      style={s.outlineSmallBtn}
                    >
                      <Text style={s.outlineSmallText}>Export directory</Text>
                    </Pressable>
                  )}
                </View>

                {!roster.items.length && (
                  <Text style={s.emptyText}>No approved volunteers match these filters.</Text>
                )}

                {roster.items.map(row => (
                  <View key={row.ref} style={s.volCard}>
                    <View style={s.volTopRow}>
                      <View style={s.idPill}>
                        <Text style={s.idPillText}>{row.volunteerNumber}</Text>
                      </View>
                      <View style={[s.statusPill, { backgroundColor: "#DCFCE7" }]}>
                        <Text style={[s.statusPillText, { color: "#166534" }]}>
                          {label(row.status)}
                        </Text>
                      </View>
                    </View>
                    <Text style={s.volName}>{row.name}</Text>
                    <Text style={s.muted}>
                      {row.department}
                      {row.branch ? ` · ${row.branch}` : ""} · {label(row.availability)}
                    </Text>
                    <Text style={s.muted}>
                      {row.city}, {row.district} · Joined {row.joinedOn}
                    </Text>
                    <Text style={s.muted}>
                      {row.mobile}
                      {row.email ? ` · ${row.email}` : ""}
                    </Text>
                    <Text style={s.muted}>Skills: {row.skills.join(", ") || "None recorded"}</Text>

                    {canIssueCards && (
                      <NativeVolunteerCardIssuer
                        key={row.ref}
                        token={token}
                        volunteerRef={row.ref}
                        onExpired={onExpired}
                      />
                    )}
                    {canReimburse && (
                      <Pressable
                        onPress={() =>
                          setReimbursementRef(v => (v === row.ref ? null : row.ref))
                        }
                        style={s.outlineSmallBtn}
                      >
                        <Text style={s.outlineSmallText}>
                          {reimbursementRef === row.ref
                            ? "Close reimbursement"
                            : "New reimbursement (U42)"}
                        </Text>
                      </Pressable>
                    )}
                    {canReimburse && reimbursementRef === row.ref && (
                      <NativeVolunteerReimbursement
                        token={token}
                        volunteerRef={row.ref}
                        onExpired={onExpired}
                        onClose={() => setReimbursementRef(null)}
                      />
                    )}
                  </View>
                ))}

                <View style={s.paginationControls}>
                  {offset > 0 && (
                    <Pressable
                      onPress={() => setOffset(x => Math.max(0, x - 25))}
                      style={s.pageBtn}
                    >
                      <Text style={s.pageBtnText}>‹ Previous</Text>
                    </Pressable>
                  )}
                  {roster.hasMore && (
                    <Pressable onPress={() => setOffset(x => x + 25)} style={s.pageBtn}>
                      <Text style={s.pageBtnText}>Next ›</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* 9-Tab Volunteer Detail / Review Modal */}
      <Modal
        visible={Boolean(detail)}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setDetail(null)}
      >
        {detail && (
          <View style={s.root}>
            <View style={s.commandBar}>
              <Pressable onPress={() => setDetail(null)} style={s.outlineSmallBtn}>
                <Text style={s.outlineSmallText}>← Back</Text>
              </Pressable>
              <Text style={s.pageTitle} numberOfLines={1}>
                {detail.applicationNumber}
              </Text>
              <Pressable onPress={() => setDetail(null)} style={s.outlineSmallBtn}>
                <Text style={s.outlineSmallText}>Close</Text>
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={s.detailTabsBar}
              contentContainerStyle={{ gap: 6, paddingHorizontal: 14, alignItems: "center" }}
            >
              {(
                [
                  { id: "OVERVIEW", label: "Overview" },
                  { id: "PERSONAL", label: "Personal Info" },
                  { id: "VOLUNTEER", label: "Volunteer Details" },
                  { id: "DOCUMENTS", label: "Documents" },
                  ...(canIssueCards && detail.volunteerRef
                    ? [{ id: "GENERATED", label: "Generated Docs" } as const]
                    : []),
                  ...(canReimburse && detail.volunteerRef
                    ? [{ id: "EXPENSES", label: "Expenses" } as const]
                    : []),
                  { id: "COMMUNICATION", label: "Communication" },
                  { id: "WORKFLOW", label: "Approval Workflow" },
                  { id: "ACTIVITY", label: "Activity Log" }
                ] as const
              ).map(t => (
                <Pressable
                  key={t.id}
                  onPress={() => setDetailTab(t.id)}
                  style={[s.statusTabPill, detailTab === t.id && s.statusTabPillActive]}
                >
                  <Text style={[s.statusTabText, detailTab === t.id && s.statusTabTextActive]}>
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
              {(detailTab === "OVERVIEW" || detailTab === "PERSONAL" || detailTab === "VOLUNTEER") && (
                <View style={s.card}>
                  <Text style={s.h2}>
                    {detail.applicationNumber} · {detail.reference}
                  </Text>
                  <Text style={s.muted}>
                    {label(detail.status)} · {detail.department}
                    {detail.branch ? ` · ${detail.branch}` : ""}
                  </Text>
                  {[
                    "first_name",
                    "last_name",
                    "date_of_birth",
                    "gender",
                    "blood_group",
                    "contact_mobile",
                    "contact_email",
                    "address_text",
                    "city",
                    "pin_code",
                    "availability",
                    "skills",
                    "experience",
                    "referral_input"
                  ].map(key => {
                    const value = detail.source[key];
                    return (
                      <View key={key} style={s.kvRow}>
                        <Text style={s.kvKey}>{label(key)}</Text>
                        <Text style={s.kvVal}>
                          {typeof value === "string"
                            ? value
                            : Array.isArray(value)
                            ? value.join(", ")
                            : "Not supplied"}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}

              {(detailTab === "OVERVIEW" || detailTab === "DOCUMENTS") && (
                <View style={s.card}>
                  <Text style={s.h2}>Uploaded Documents ({detail.files.length})</Text>
                  {detail.files.map(f => (
                    <View key={f.fileRef} style={s.docCard}>
                      <Text style={s.volName}>{label(f.classification)}</Text>
                      <Text style={s.muted}>
                        {f.verified ? "Verified upload" : "Unverified"} · Review:{" "}
                        {f.reviewStatus ?? "Pending"}
                      </Text>
                      <View style={s.volActionsRow}>
                        {f.verified && ["SUBMITTED", "PENDING_OWNER"].includes(detail.status) && (
                          <Pressable
                            onPress={() =>
                              fileAction(
                                `/api/v1/volunteers/reviews/${detail.caseRef}/files/${f.fileRef}/download`
                              )
                            }
                            style={s.viewReviewBtn}
                          >
                            <Text style={s.viewReviewText}>Download Proof</Text>
                          </Pressable>
                        )}
                        {detail.canDecide && f.verified && (
                          <>
                            <Pressable
                              onPress={() => {
                                setDocRemarks("");
                                setDocPassword("");
                                setDocReviewModal({ fileRef: f.fileRef, verdict: "VERIFIED" });
                              }}
                              style={s.quickApproveBtn}
                            >
                              <Text style={s.quickApproveText}>Verify</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                setDocRemarks("");
                                setDocPassword("");
                                setDocReviewModal({ fileRef: f.fileRef, verdict: "REJECTED" });
                              }}
                              style={s.quickRejectBtn}
                            >
                              <Text style={s.quickRejectText}>Reject</Text>
                            </Pressable>
                          </>
                        )}
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {detailTab === "GENERATED" && canIssueCards && detail.volunteerRef && (
                <NativeVolunteerCardIssuer
                  token={token}
                  volunteerRef={detail.volunteerRef}
                  onExpired={onExpired}
                />
              )}

              {detailTab === "EXPENSES" && canReimburse && detail.volunteerRef && (
                <NativeVolunteerReimbursement
                  token={token}
                  volunteerRef={detail.volunteerRef}
                  onExpired={onExpired}
                  onClose={() => setDetailTab("OVERVIEW")}
                />
              )}

              {detailTab === "COMMUNICATION" && (
                <View style={s.card}>
                  <Text style={s.h2}>Direct Contact</Text>
                  {typeof detail.source.contact_email === "string" && (
                    <Pressable
                      onPress={() =>
                        void Linking.openURL(`mailto:${detail.source.contact_email}`)
                      }
                      style={s.outlineSmallBtn}
                    >
                      <Text style={s.outlineSmallText}>
                        Email: {detail.source.contact_email}
                      </Text>
                    </Pressable>
                  )}
                  {typeof detail.source.contact_mobile === "string" && (
                    <Pressable
                      onPress={() =>
                        void Linking.openURL(`tel:${detail.source.contact_mobile}`)
                      }
                      style={s.outlineSmallBtn}
                    >
                      <Text style={s.outlineSmallText}>
                        Call: {detail.source.contact_mobile}
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}

              {(detailTab === "OVERVIEW" || detailTab === "WORKFLOW") && (
                <>
                  {detail.canDecide && detail.status === "SUBMITTED" && (
                    <View style={s.card}>
                      <Text style={s.h2}>Independent Decision</Text>
                      <View style={s.twoColRow}>
                        {(["APPROVE", "RETURN", "REJECT"] as const).map(v => (
                          <Pressable
                            key={v}
                            onPress={() => {
                              setAction(v);
                              pending.current = null;
                            }}
                            style={[
                              s.statusTabPill,
                              { flex: 1 },
                              action === v && s.statusTabPillActive
                            ]}
                          >
                            <Text
                              style={[
                                s.statusTabText,
                                action === v && s.statusTabTextActive
                              ]}
                            >
                              {label(v)}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                      <TextInput
                        multiline
                        style={[s.input, { minHeight: 80 }]}
                        value={remarks}
                        onChangeText={v => {
                          setRemarks(v);
                          pending.current = null;
                        }}
                        placeholder="Reason for return or rejection"
                        placeholderTextColor="#94A3B8"
                      />
                      <TextInput
                        secureTextEntry
                        style={s.input}
                        value={password}
                        onChangeText={setPassword}
                        placeholder="Current Foundation password (min 8 chars)"
                        placeholderTextColor="#94A3B8"
                      />
                      <Text style={s.muted}>
                        Approval is independent; volunteer activation remains with the verified
                        applicant.
                      </Text>
                      <Pressable
                        disabled={password.length < 8 || busy}
                        onPress={decide}
                        style={[s.emeraldBtn, (password.length < 8 || busy) && { opacity: 0.5 }]}
                      >
                        <Text style={s.emeraldBtnText}>Record Decision</Text>
                      </Pressable>
                    </View>
                  )}

                  <View style={s.card}>
                    <Text style={s.h2}>Internal Notes</Text>
                    {(detail.notes ?? []).map((n, idx) => (
                      <View key={idx} style={s.docCard}>
                        <Text style={s.volName}>{n.note}</Text>
                        <Text style={s.muted}>
                          {n.author} · {formatDate(n.occurredAt)}
                        </Text>
                      </View>
                    ))}
                    <TextInput
                      value={noteInput}
                      onChangeText={setNoteInput}
                      placeholder="Add internal review note..."
                      placeholderTextColor="#94A3B8"
                      style={s.input}
                    />
                    <Pressable
                      disabled={!noteInput.trim() || busy}
                      onPress={handleAddNote}
                      style={[s.emeraldBtn, (!noteInput.trim() || busy) && { opacity: 0.5 }]}
                    >
                      <Text style={s.emeraldBtnText}>Add Note</Text>
                    </Pressable>
                  </View>
                </>
              )}

              {(detailTab === "OVERVIEW" || detailTab === "ACTIVITY") && (
                <View style={s.card}>
                  <Text style={s.h2}>Approval History</Text>
                  {detail.timeline.map((v, i) => (
                    <Text key={i} style={s.muted}>
                      {label(v.action)} · {v.reviewer} ·{" "}
                      {new Date(v.occurredAt).toLocaleString("en-IN")}
                    </Text>
                  ))}
                </View>
              )}
            </ScrollView>
          </View>
        )}
      </Modal>

      {/* Add / Import Volunteer Modal */}
      <Modal
        visible={Boolean(intakeMode)}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setIntakeMode(null)}
      >
        <View style={s.root}>
          <View style={s.commandBar}>
            <Pressable onPress={() => setIntakeMode(null)} style={s.outlineSmallBtn}>
              <Text style={s.outlineSmallText}>← Back to Volunteers</Text>
            </Pressable>
            <Text style={s.pageTitle}>
              {intakeMode === "SINGLE" ? "Add Volunteer" : "Import Volunteers"}
            </Text>
          </View>
          {intakeMode === "SINGLE" ? (
            <NativeVolunteerStaffRegistration
              token={token}
              onCancel={() => setIntakeMode(null)}
              onSaved={appNum => {
                setIntakeMode(null);
                setMessage(`Volunteer application ${appNum} submitted for review.`);
                void refresh();
              }}
              onExpired={onExpired}
            />
          ) : (
            <ScrollView contentContainerStyle={s.content}>
              <NativeVolunteerStaffIntake token={token} onExpired={onExpired} />
            </ScrollView>
          )}
        </View>
      </Modal>

      {/* Bulk Approve Password Modal */}
      <Modal
        visible={bulkApproveOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setBulkApproveOpen(false)}
      >
        <View style={s.centerBackdrop}>
          <View style={s.confirmCard}>
            <Text style={s.h2}>Approve {checkedRefs.size} Application(s)</Text>
            <Text style={s.muted}>Enter your current Foundation password to confirm.</Text>
            <TextInput
              value={bulkPassword}
              onChangeText={setBulkPassword}
              secureTextEntry
              placeholder="Minimum 8 characters"
              placeholderTextColor="#94A3B8"
              style={s.input}
            />
            <View style={s.twoColRow}>
              <Pressable onPress={() => setBulkApproveOpen(false)} style={s.resetBtn}>
                <Text style={s.resetBtnText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleBulkApprove} style={s.emeraldBtn}>
                <Text style={s.emeraldBtnText}>Confirm Approve</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Document Verify / Reject Modal */}
      <Modal
        visible={Boolean(docReviewModal)}
        transparent
        animationType="fade"
        onRequestClose={() => setDocReviewModal(null)}
      >
        <View style={s.centerBackdrop}>
          <View style={s.confirmCard}>
            <Text style={s.h2}>
              {docReviewModal?.verdict === "VERIFIED" ? "Verify Document" : "Reject Document"}
            </Text>
            <TextInput
              value={docRemarks}
              onChangeText={setDocRemarks}
              placeholder="Remarks (required for rejection)"
              placeholderTextColor="#94A3B8"
              style={s.input}
            />
            <TextInput
              value={docPassword}
              onChangeText={setDocPassword}
              secureTextEntry
              placeholder="Current Foundation password (min 8 chars)"
              placeholderTextColor="#94A3B8"
              style={s.input}
            />
            <View style={s.twoColRow}>
              <Pressable onPress={() => setDocReviewModal(null)} style={s.resetBtn}>
                <Text style={s.resetBtnText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleDocReview} style={s.emeraldBtn}>
                <Text style={s.emeraldBtnText}>Confirm</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Dropdown Picker Modal */}
      <Modal
        visible={Boolean(pickerKind)}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerKind(null)}
      >
        <View style={s.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPickerKind(null)} />
          <View style={s.modalSheet}>
            <View style={s.cardHeaderRow}>
              <Text style={s.h2}>
                {pickerKind === "status"
                  ? "Status"
                  : pickerKind === "state"
                  ? "State"
                  : "Availability"}
              </Text>
              <Pressable onPress={() => setPickerKind(null)} style={s.outlineSmallBtn}>
                <Text style={s.outlineSmallText}>Close</Text>
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {pickerKind === "status" &&
                currentStatusOptions.map(o => (
                  <Pressable
                    key={o.value}
                    onPress={() => {
                      setStatus(o.value);
                      setOffset(0);
                      setPickerKind(null);
                    }}
                    style={[s.pickerRow, status === o.value && s.pickerRowSelected]}
                  >
                    <Text style={s.pickerText}>{o.label}</Text>
                  </Pressable>
                ))}
              {pickerKind === "availability" &&
                AVAILABILITIES.map(o => (
                  <Pressable
                    key={o.value}
                    onPress={() => {
                      setAvailability(o.value);
                      setOffset(0);
                      setPickerKind(null);
                    }}
                    style={[s.pickerRow, availability === o.value && s.pickerRowSelected]}
                  >
                    <Text style={s.pickerText}>{o.label}</Text>
                  </Pressable>
                ))}
              {pickerKind === "state" &&
                [{ value: "", label: "All States" }, ...stateOptions].map(o => (
                  <Pressable
                    key={o.value || "all-states"}
                    onPress={() => {
                      setStateRef(o.value);
                      setOffset(0);
                      setPickerKind(null);
                    }}
                    style={[s.pickerRow, stateRef === o.value && s.pickerRowSelected]}
                  >
                    <Text style={s.pickerText}>{o.label}</Text>
                  </Pressable>
                ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Help Modal */}
      <Modal
        visible={helpOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHelpOpen(false)}
      >
        <View style={s.centerBackdrop}>
          <View style={s.confirmCard}>
            <View style={s.cardHeaderRow}>
              <Text style={s.h2}>Volunteers Guide</Text>
              <Pressable onPress={() => setHelpOpen(false)} style={s.outlineSmallBtn}>
                <Text style={s.outlineSmallText}>Close</Text>
              </Pressable>
            </View>
            <Text style={s.helpBody}>
              • Switch between Application review and Approved volunteer directory tabs.{"\n"}
              • Tap any KPI card or Status pill to filter volunteer records.{"\n"}
              • Tap View / Review on any card to inspect documents, add notes, or record a
              decision.
            </Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F8FAFC" },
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
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  pageTitle: { fontSize: 17, fontWeight: "800", color: "#0F172A" },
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
  verifiedCheck: { fontSize: 10, fontWeight: "800", color: "#2563EB" },
  pageSubtitle: { fontSize: 11.5, color: "#64748B", marginTop: 1 },
  commandActions: { flexDirection: "row", alignItems: "center", gap: 6 },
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
  helpBtnText: { fontSize: 14, fontWeight: "800", color: "#475569" },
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
  refreshHeaderText: { fontSize: 12, fontWeight: "700", color: "#334155" },
  content: { padding: 14, gap: 12, paddingBottom: 96 },
  noticeBanner: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 10,
    padding: 12
  },
  noticeText: { fontSize: 12.5, fontWeight: "600", color: "#059669" },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpiCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    gap: 10,
    minHeight: 78,
    minWidth: 0
  },
  kpiCardPhone: { width: "48.3%" },
  kpiCardTablet: { width: "32%" },
  kpiCardSelected: { borderColor: "#10B981", borderWidth: 1.5, backgroundColor: "#F0FDF4" },
  kpiIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0
  },
  kpiLabel: { fontSize: 11.5, fontWeight: "600", color: "#64748B" },
  kpiValue: { fontSize: 20, fontWeight: "800", color: "#0F172A" },
  kpiSub: { fontSize: 10, color: "#94A3B8", fontWeight: "500" },
  modeTabsRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    gap: 16
  },
  modeTab: { paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: "transparent" },
  modeTabActive: { borderBottomColor: "#10B981" },
  modeTabText: { fontSize: 13.5, fontWeight: "600", color: "#64748B" },
  modeTabTextActive: { color: "#059669", fontWeight: "800" },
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
  h2: { fontSize: 15, fontWeight: "800", color: "#0F172A" },
  muted: { fontSize: 12, color: "#64748B" },
  toggleFiltersBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  toggleFiltersText: { fontSize: 12, fontWeight: "600", color: "#334155" },
  fieldLabel: { fontSize: 10.5, fontWeight: "700", color: "#64748B", letterSpacing: 0.4 },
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
  twoColRow: { flexDirection: "row", gap: 8 },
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
  dropdownText: { flex: 1, fontSize: 12.5, fontWeight: "600", color: "#0F172A" },
  chevronText: { fontSize: 12, color: "#64748B" },
  filterFooterBtns: { flexDirection: "row", gap: 8, marginTop: 4 },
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
  resetBtnText: { fontSize: 13, fontWeight: "700", color: "#475569" },
  emeraldBtn: {
    flex: 1.5,
    minHeight: 46,
    borderRadius: 10,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12
  },
  emeraldBtnText: { fontSize: 13.5, fontWeight: "700", color: "#FFFFFF" },
  statusPillsRow: { gap: 6, paddingBottom: 4 },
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
  statusTabPillActive: { backgroundColor: "#ECFDF5", borderColor: "#10B981" },
  statusTabText: { fontSize: 12, fontWeight: "600", color: "#475569" },
  statusTabTextActive: { color: "#059669", fontWeight: "700" },
  listToolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8
  },
  selectAllBtn: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36 },
  toolbarRightBtns: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  outlineSmallBtn: {
    paddingHorizontal: 10,
    minHeight: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  outlineSmallText: { fontSize: 12, fontWeight: "700", color: "#334155" },
  addVolunteerBtn: {
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: 8,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center"
  },
  addVolunteerText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
  checkboxHit: { width: 32, height: 34, alignItems: "center", justifyContent: "center" },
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
  checkboxBoxChecked: { backgroundColor: "#10B981", borderColor: "#10B981" },
  checkMark: { fontSize: 11, fontWeight: "800", color: "#FFFFFF" },
  emptyText: { fontSize: 13, color: "#64748B", paddingVertical: 14, textAlign: "center" },
  volCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 12,
    gap: 10,
    backgroundColor: "#FFFFFF"
  },
  volCardChecked: { borderColor: "#10B981", backgroundColor: "#F0FDF4" },
  volTopRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  idPill: { backgroundColor: "#F1F5F9", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  idPillText: { fontSize: 11.5, fontWeight: "700", color: "#334155" },
  statusPill: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusPillText: { fontSize: 11, fontWeight: "700" },
  volIdentityRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#DCFCE7",
    alignItems: "center",
    justifyContent: "center"
  },
  avatarText: { fontSize: 13.5, fontWeight: "800", color: "#059669" },
  volName: { fontSize: 14.5, fontWeight: "700", color: "#0F172A" },
  loginBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8
  },
  loginDot: { width: 6, height: 6, borderRadius: 3 },
  loginText: { fontSize: 10.5, fontWeight: "600", color: "#475569" },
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
  metaCell: { width: "47%", minWidth: 0, gap: 2 },
  metaLabel: { fontSize: 9.5, fontWeight: "700", color: "#94A3B8", letterSpacing: 0.4 },
  metaValue: { fontSize: 12, fontWeight: "600", color: "#334155" },
  volActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  viewReviewBtn: {
    paddingHorizontal: 14,
    minHeight: 38,
    borderRadius: 8,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center"
  },
  viewReviewText: { fontSize: 12.5, fontWeight: "700", color: "#059669" },
  quickDecisionRow: { flexDirection: "row", gap: 6 },
  quickApproveBtn: {
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: 8,
    backgroundColor: "#DCFCE7",
    alignItems: "center",
    justifyContent: "center"
  },
  quickApproveText: { fontSize: 12, fontWeight: "700", color: "#166534" },
  quickRejectBtn: {
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: 8,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center"
  },
  quickRejectText: { fontSize: 12, fontWeight: "700", color: "#991B1B" },
  paginationFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9"
  },
  paginationControls: { flexDirection: "row", alignItems: "center", gap: 6 },
  pageBtn: {
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  pageBtnText: { fontSize: 14, fontWeight: "700", color: "#334155" },
  activePagePill: {
    width: 32,
    height: 36,
    borderRadius: 8,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center"
  },
  activePageText: { fontSize: 13, fontWeight: "800", color: "#FFFFFF" },
  donutWrap: { alignItems: "center", paddingVertical: 8 },
  donutOuter: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 14,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  donutTotal: { fontSize: 22, fontWeight: "800", color: "#0F172A" },
  donutSub: { fontSize: 10, color: "#64748B", fontWeight: "600", textAlign: "center" },
  legendRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  legendLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendLabel: { fontSize: 13, fontWeight: "600", color: "#334155" },
  legendVal: { fontSize: 13, fontWeight: "700", color: "#0F172A" },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: "#F1F5F9", overflow: "hidden" },
  progressFill: { height: 8, borderRadius: 4, backgroundColor: "#10B981" },
  quickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  quickTile: {
    width: "48.5%",
    minHeight: 74,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    padding: 10
  },
  quickTileIcon: { fontSize: 18, color: "#059669" },
  quickTileText: { fontSize: 12.5, fontWeight: "700", color: "#0F172A", textAlign: "center" },
  detailTabsBar: {
    maxHeight: 52,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0"
  },
  kvRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9"
  },
  kvKey: { fontSize: 12, fontWeight: "600", color: "#64748B" },
  kvVal: { fontSize: 12.5, fontWeight: "600", color: "#0F172A", flexShrink: 1, textAlign: "right" },
  docCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 10,
    gap: 6,
    backgroundColor: "#F8FAFC"
  },
  centerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    padding: 20
  },
  confirmCard: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 18, gap: 12 },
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
  pickerRow: {
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
    minHeight: 46,
    justifyContent: "center"
  },
  pickerRowSelected: { backgroundColor: "#ECFDF5" },
  pickerText: { fontSize: 14, fontWeight: "600", color: "#0F172A" },
  helpBody: { fontSize: 13.5, color: "#334155", lineHeight: 22 }
});
