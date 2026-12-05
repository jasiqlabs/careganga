"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { animate, AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderKanban,
  GitBranch,
  HeartHandshake,
  History,
  ImagePlus,
  Layers,
  Loader2,
  MapPin,
  MessageSquarePlus,
  Pencil,
  QrCode,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Send,
  ShieldCheck,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import type { CG05ProjectDetail } from "@careganga/api-contracts";
import { ProjectCommentsPanel } from "./project-comments-panel";
import { ProjectCoverPanel, type CoverFileItem } from "./project-cover-panel";
import {
  ProjectCommentModal,
  ProjectImagePreviewModal,
  ProjectQrModal,
} from "./project-detail-modals";
import {
  computeBudgetMath,
  financeStatusText,
  OverviewDocumentsSummaryCard,
  ProjectActivityLogTab,
  ProjectBudgetFinanceTab,
} from "./project-detail-tabs";
import { ProjectEligibilityPanel } from "./project-eligibility-panel";
import {
  ProjectInternalReviewPanel,
  type InternalReviewState,
} from "./project-internal-review-panel";
import {
  fetchRelatedJson,
  isValidBeneficiariesResponse,
  ProjectRelatedRecords,
  RelatedFetchError,
  type BeneficiariesFetchState,
  type RelatedKind,
} from "./project-related-records";
import {
  ProjectAssignRosterModal,
  ProjectRosterPanel,
  type RosterKind,
  type RosterPage,
} from "./project-roster-panel";
import {
  formatMoney,
  formatRelativeTime,
  getInitials,
  niceLabel,
  PRIORITY_META,
  STATUS_META,
  STATUS_TRANSITIONS,
  type ProjectFormMode,
  type ProjectToastItem,
} from "./projects-types";

export type DetailTabKey =
  | "overview"
  | "team"
  | "volunteers"
  | "beneficiaries"
  | "finance"
  | "documents"
  | "approvals"
  | "visits"
  | "tasks"
  | "activities"
  | "activity";

const COVER_MIMES = ["image/jpeg", "image/png", "image/webp"];

function AnimatedMoneyOrCount({
  value,
  isMoney = false,
}: {
  value: number;
  isMoney?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    if (reduceMotion || !Number.isFinite(value)) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }
    const startVal = prevRef.current;
    prevRef.current = value;
    const controls = animate(startVal, value, {
      duration: 0.45,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value, reduceMotion]);

  if (isMoney) {
    return <>{"₹" + display.toLocaleString("en-IN")}</>;
  }
  return <>{display.toLocaleString("en-IN")}</>;
}

function computeInclusiveDuration(
  startIso: string | null | undefined,
  endIso: string | null | undefined
): string {
  if (!startIso || !endIso) return "—";
  const s = Date.parse(startIso + "T00:00:00Z");
  const e = Date.parse(endIso + "T00:00:00Z");
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return "—";
  const days = Math.round((e - s) / 86400000) + 1;
  if (days >= 60) {
    const months = Math.round(days / 30);
    return `${days} days (~${months} mo)`;
  }
  return `${days} ${days === 1 ? "day" : "days"}`;
}

export function ProjectDetailView({
  detail,
  initialRef,
  relatedActions,
  canManage,
  canExport,
  canReadCover,
  canUploadCover,
  pendingCover,
  reportBusy,
  onClose,
  onBeginDrawer,
  onExportReport,
  onPushToast,
  onQrLookupResolved,
}: {
  detail: CG05ProjectDetail;
  initialRef?: string;
  relatedActions: string[];
  canManage: boolean;
  canExport: boolean;
  canReadCover: boolean;
  canUploadCover: boolean;
  pendingCover: { ref: string; version: number; file: File } | null;
  reportBusy: boolean;
  onClose: () => void;
  onBeginDrawer: (
    mode: ProjectFormMode,
    focusSection?: "identity" | "objectives" | "location"
  ) => void;
  onExportReport: (ref: string, code: string) => void;
  onPushToast: (item: Omit<ProjectToastItem, "id">) => void;
  onQrLookupResolved: (resolved: CG05ProjectDetail) => void;
}) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  const [activeTab, setActiveTab] = useState<DetailTabKey>("overview");
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);

  // Modals
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [imgPreviewOpen, setImgPreviewOpen] = useState(false);
  const [commentModalOpen, setCommentModalOpen] = useState(false);
  const [assignModalKind, setAssignModalKind] = useState<RosterKind | null>(
    null
  );
  const [commentsRefreshKey, setCommentsRefreshKey] = useState(0);

  // Shared Cover & Documents state (CG-19) — fetched once per detail ref+version
  const [files, setFiles] = useState<CoverFileItem[] | null>(null);
  const [filesError, setFilesError] = useState("");
  const [filesEpoch, setFilesEpoch] = useState(0);
  const [headerImgBroken, setHeaderImgBroken] = useState(false);

  // Shared Roster state (Team & Volunteers) — fetched once when permitted
  const canViewTasks = relatedActions.includes("projects.tasks.view");
  const canManageTasks = relatedActions.includes("projects.tasks.manage");
  const canViewVisits = relatedActions.includes("projects.visits.view");
  const canViewActivities = relatedActions.includes("projects.activities.view");
  const canViewBeneficiaries = relatedActions.includes("beneficiaries.view");

  const [rosterPage, setRosterPage] = useState<RosterPage | null>(null);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState("");
  const [rosterOffset, setRosterOffset] = useState(0);
  const [rosterEpoch, setRosterEpoch] = useState(0);

  // Shared Internal Review state — fetched once per detail ref+version
  const [reviewState, setReviewState] = useState<InternalReviewState | null>(
    null
  );
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewEpoch, setReviewEpoch] = useState(0);
  const [forwardBusy, setForwardBusy] = useState(false);

  // Shared Beneficiaries state (powers KPI #6 + Beneficiaries tab with 0 duplicate calls)
  const [beneficiariesState, setBeneficiariesState] =
    useState<BeneficiariesFetchState>({
      loading: false,
      error: "",
      errorStatus: null,
      errorKind: null,
      data: null,
    });
  const [benEpoch, setBenEpoch] = useState(0);

  const canEditDetail =
    canManage &&
    detail.canManage &&
    !["COMPLETED", "CANCELLED"].includes(detail.status);

  const statusMeta = STATUS_META[detail.status] ?? STATUS_META.DRAFT;
  const priorityMeta = PRIORITY_META[detail.priority] ?? PRIORITY_META.NORMAL;

  // Reset tab when switching projects or open Documents when a pending cover needs verification
  useEffect(() => {
    const jumpToDocs = Boolean(
      pendingCover &&
        pendingCover.ref === detail.ref &&
        pendingCover.version === detail.version
    );
    setActiveTab(jumpToDocs ? "documents" : "overview");
    setMoreActionsOpen(false);
    setRosterOffset(0);
    setHeaderImgBroken(false);
  }, [detail.ref, detail.version, pendingCover]);

  // 1. Fetch CG-19 files once at detail level when canReadCover
  useEffect(() => {
    if (!canReadCover) {
      setFiles([]);
      setFilesError("");
      return;
    }
    let live = true;
    setHeaderImgBroken(false);
    setFilesError("");
    void fetch(`/api/project-covers/projects/${detail.ref}`, {
      cache: "no-store",
    })
      .then(async (r) => {
        const v = await r.json().catch(() => null);
        if (!r.ok || !v) {
          throw Error(v?.message ?? "Private cover service unavailable.");
        }
        return v as { files: CoverFileItem[]; projectVersion?: number };
      })
      .then((v) => {
        if (!live) return;
        if (v.projectVersion !== detail.version) {
          setFilesError("Record changed; close and refresh the details.");
          return;
        }
        setFiles(v.files ?? []);
      })
      .catch((e) => {
        if (live) {
          setFilesError(
            e instanceof Error ? e.message : "Could not load project media."
          );
        }
      });
    return () => {
      live = false;
    };
  }, [canReadCover, detail.ref, detail.version, filesEpoch]);

  // 2. Fetch Roster once when projects.tasks.view is permitted
  useEffect(() => {
    if (!canViewTasks) {
      setRosterPage(null);
      return;
    }
    let live = true;
    setRosterLoading(true);
    setRosterError("");
    void fetch(`/api/projects/${detail.ref}/roster?offset=${rosterOffset}`, {
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return (await r.json()) as RosterPage;
      })
      .then((v) => {
        if (live) setRosterPage(v);
      })
      .catch(() => {
        if (live) setRosterError("Project roster unavailable.");
      })
      .finally(() => {
        if (live) setRosterLoading(false);
      });
    return () => {
      live = false;
    };
  }, [canViewTasks, detail.ref, detail.version, rosterOffset, rosterEpoch]);

  // 3. Fetch Internal Review once
  useEffect(() => {
    let live = true;
    setReviewLoading(true);
    setReviewError("");
    void fetch(`/api/project-internal-review/projects/${detail.ref}`, {
      cache: "no-store",
    })
      .then(async (r) => {
        const v = await r.json().catch(() => null);
        if (!r.ok || !v) {
          throw Error(v?.message ?? "Project review unavailable.");
        }
        return v as InternalReviewState;
      })
      .then((v) => {
        if (live) setReviewState(v);
      })
      .catch((e) => {
        if (live) {
          setReviewError(
            e instanceof Error ? e.message : "Project review unavailable."
          );
        }
      })
      .finally(() => {
        if (live) setReviewLoading(false);
      });
    return () => {
      live = false;
    };
  }, [detail.ref, detail.version, reviewEpoch]);

  // 4. Fetch Beneficiaries once when permitted (for KPI #6 + Beneficiaries tab)
  useEffect(() => {
    if (!canViewBeneficiaries) {
      setBeneficiariesState({
        loading: false,
        error: "",
        errorStatus: null,
        errorKind: null,
        data: null,
      });
      return;
    }
    const ac = new AbortController();
    setBeneficiariesState((prev) => ({
      loading: true,
      error: "",
      errorStatus: null,
      errorKind: null,
      data: prev.data,
    }));
    void fetchRelatedJson(
      `/api/beneficiaries?${new URLSearchParams({ projectRef: detail.ref })}`,
      ac.signal,
      "Current beneficiaries unavailable.",
      isValidBeneficiariesResponse
    )
      .then((v) => {
        if (!ac.signal.aborted) {
          setBeneficiariesState({
            loading: false,
            error: "",
            errorStatus: null,
            errorKind: null,
            data: v,
          });
        }
      })
      .catch((e) => {
        if (!ac.signal.aborted) {
          const errStatus =
            e instanceof RelatedFetchError ? e.status : null;
          const errKind =
            e instanceof RelatedFetchError ? e.kind : "network";
          setBeneficiariesState({
            loading: false,
            error:
              e instanceof Error
                ? e.message
                : "Current beneficiaries unavailable.",
            errorStatus: errStatus,
            errorKind: errKind,
            data: null,
          });
        }
      });
    return () => ac.abort();
  }, [canViewBeneficiaries, detail.ref, detail.version, benEpoch]);

  const coverFiles = useMemo(
    () => (files ?? []).filter((f) => f.classification !== "PROJECT_DOCUMENT"),
    [files]
  );
  const docFiles = useMemo(
    () => (files ?? []).filter((f) => f.classification === "PROJECT_DOCUMENT"),
    [files]
  );
  const latestCover = useMemo(
    () => coverFiles.find((f) => COVER_MIMES.includes(f.mime)) ?? null,
    [coverFiles]
  );

  const teamMembers = useMemo(
    () => (rosterPage?.items ?? []).filter((r) => r.kind !== "VOLUNTEER"),
    [rosterPage]
  );
  const volunteers = useMemo(
    () => (rosterPage?.items ?? []).filter((r) => r.kind === "VOLUNTEER"),
    [rosterPage]
  );

  const budgetMath = useMemo(
    () => computeBudgetMath(detail.finance),
    [detail.finance]
  );

  const handleCopyQr = useCallback(
    (token: string) => {
      void navigator.clipboard?.writeText(token).then(
        () =>
          onPushToast({
            type: "INFO",
            title: "QR copied",
            message: "Project QR reference copied.",
          }),
        () =>
          onPushToast({
            type: "INFO",
            title: "Project QR",
            message: "Project QR: " + token,
          })
      );
    },
    [onPushToast]
  );

  const handleQuickForward = async () => {
    if (forwardBusy || !reviewState?.canSubmit) return;
    setForwardBusy(true);
    try {
      const r = await fetch(
        `/api/project-internal-review/projects/${detail.ref}/submit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requestKey: crypto.randomUUID(),
            expectedVersion: detail.version,
          }),
        }
      );
      const v = await r.json().catch(() => null);
      if (!r.ok || !v) {
        throw Error(v?.message ?? "Could not forward for approval.");
      }
      onPushToast({
        type: "SUCCESS",
        title: "Forwarded for Approval",
        message: "Internal project review has been submitted.",
      });
      setReviewEpoch((n) => n + 1);
    } catch (e) {
      onPushToast({
        type: "ERROR",
        title: "Forward failed",
        message:
          e instanceof Error ? e.message : "Could not forward for approval.",
      });
    } finally {
      setForwardBusy(false);
    }
  };

  const tabs: Array<{
    key: DetailTabKey;
    label: string;
    icon: typeof FolderKanban;
    count?: number | null;
    visible: boolean;
  }> = [
    { key: "overview", label: "Overview", icon: FolderKanban, visible: true },
    {
      key: "team",
      label: "Team & Roles",
      icon: Users,
      count: rosterPage ? teamMembers.length : null,
      visible: canViewTasks,
    },
    {
      key: "volunteers",
      label: "Volunteers",
      icon: HeartHandshake,
      count: rosterPage ? volunteers.length : null,
      visible: canViewTasks,
    },
    {
      key: "beneficiaries",
      label: "Beneficiaries",
      icon: UserCheck,
      count: beneficiariesState.data ? beneficiariesState.data.summary.total : null,
      visible: canViewBeneficiaries,
    },
    {
      key: "finance",
      label: "Budget & Finance",
      icon: Wallet,
      visible: true,
    },
    {
      key: "documents",
      label: "Documents",
      icon: FileText,
      count: files ? docFiles.length + coverFiles.length : null,
      visible: true,
    },
    {
      key: "approvals",
      label: "Approvals",
      icon: ShieldCheck,
      count: reviewState ? reviewState.history.length : null,
      visible: true,
    },
    {
      key: "visits",
      label: "Field Visits",
      icon: MapPin,
      visible: canViewVisits,
    },
    {
      key: "tasks",
      label: "Tasks",
      icon: Target,
      visible: canViewTasks,
    },
    {
      key: "activities",
      label: "Activities",
      icon: Activity,
      visible: canViewActivities,
    },
    {
      key: "activity",
      label: "Activity Log",
      icon: History,
      count: detail.history.length,
      visible: true,
    },
  ];

  const visibleTabs = tabs.filter((t) => t.visible);

  const locationDisplay =
    detail.location ||
    [detail.district, detail.state].filter(Boolean).join(", ") ||
    "Location not set";

  const hasPendingCoverForThisRev = Boolean(
    pendingCover &&
      pendingCover.ref === detail.ref &&
      pendingCover.version === detail.version
  );

  const kpiCards = [
    {
      key: "planned",
      label: "Total Planned Budget",
      valueText: formatMoney(detail.plannedBudgetMinor),
      sub: "Planning estimate · non-accounting",
      color: "#5035EF",
      icon: Wallet,
    },
    {
      key: "ceiling",
      label: "Approved Ceiling",
      valueText: budgetMath.linkedApproved
        ? formatMoney(budgetMath.ceilingMinor)
        : "—",
      sub: budgetMath.linkedApproved
        ? `Allocated: ${formatMoney(budgetMath.allocatedMinor)}`
        : financeStatusText(detail.finance),
      color: "#16A34A",
      icon: ShieldCheck,
    },
    {
      key: "utilized",
      label: "Amount Utilised",
      valueText: budgetMath.linkedApproved
        ? formatMoney(budgetMath.utilizedMinor)
        : "—",
      sub: budgetMath.linkedApproved
        ? `${budgetMath.utilizedPct}% of approved ceiling`
        : financeStatusText(detail.finance),
      color: "#D97706",
      icon: TrendingUp,
    },
    {
      key: "remaining",
      label: "Remaining Budget",
      valueText: budgetMath.linkedApproved
        ? formatMoney(budgetMath.remainingMinor)
        : "—",
      sub: budgetMath.linkedApproved
        ? `${budgetMath.remainingPct}% remaining`
        : financeStatusText(detail.finance),
      color: "#1E53DC",
      icon: Wallet,
    },
    {
      key: "progress",
      label: "Project Progress",
      valueText:
        detail.progressPercent != null
          ? `${detail.progressPercent}%`
          : "Not measured",
      sub: "Measured task progress",
      color: "#0D9488",
      icon: CheckCircle2,
    },
    {
      key: "beneficiaries",
      label: "Beneficiaries",
      valueNode: !canViewBeneficiaries ? (
        "Restricted"
      ) : beneficiariesState.loading && !beneficiariesState.data ? (
        "…"
      ) : beneficiariesState.errorKind === "auth" ? (
        "Sign in"
      ) : beneficiariesState.errorKind === "forbidden" ? (
        "Restricted"
      ) : beneficiariesState.error ? (
        "Unavailable"
      ) : (
        <AnimatedMoneyOrCount
          value={beneficiariesState.data?.summary.total ?? 0}
        />
      ),
      sub: !canViewBeneficiaries
        ? "Permission required"
        : beneficiariesState.loading && !beneficiariesState.data
        ? "Checking linked count…"
        : beneficiariesState.errorKind === "auth"
        ? "Session expired"
        : beneficiariesState.errorKind === "forbidden"
        ? "Scope or role restricted"
        : beneficiariesState.error
        ? "Could not confirm count"
        : "Linked beneficiaries",
      color: "#4338CA",
      icon: Users,
    },
  ];

  return (
    <section
      className="cg-pd-root"
      aria-label={`Project details for ${detail.title}`}
    >
      {/* 1. Breadcrumb & Back / Close Navigation Bar */}
      <div className="cg-pd-topbar">
        <nav className="cg-pd-breadcrumb" aria-label="Breadcrumb">
          <a href="/admin/dashboard">Dashboard</a>
          <span aria-hidden="true">/</span>
          <a href="/admin/projects">Projects</a>
          <span aria-hidden="true">/</span>
          <span className="cg-pd-crumb-current">{detail.code}</span>
        </nav>

        <div className="cg-pd-topbar-actions">
          {!initialRef && (
            <a
              href={`/admin/projects/${detail.ref}`}
              className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
              style={{ textDecoration: "none" }}
            >
              <span>Open Separate Page</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
            onClick={onClose}
          >
            <ArrowLeft size={13} aria-hidden="true" />
            <span>Back to Projects</span>
          </button>
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-danger cg-proj-btn-sm"
            onClick={onClose}
            aria-label="Close project details"
          >
            <X size={13} aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Pending Cover Reminder after Save */}
      {hasPendingCoverForThisRev && canReadCover && canUploadCover && (
        <div className="cg-proj-alert-box is-warning" role="status">
          <ImagePlus size={16} aria-hidden="true" />
          <span style={{ flex: 1 }}>
            Cover image <strong>{pendingCover?.file.name}</strong> was selected.
            Complete CG-19 scanner verification in Documents to attach it to
            revision v{detail.version}.
          </span>
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-indigo cg-proj-btn-sm"
            onClick={() => setActiveTab("documents")}
          >
            Verify Cover Now
          </button>
        </div>
      )}

      {/* 2. Project Header Summary Row (3 Cards) */}
      <motion.div
        className="cg-pd-header-grid"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24 }}
      >
        {/* Header Card 1: Project Identity & Cover Preview */}
        <section className="cg-proj-card cg-pd-identity-card">
          <div className="cg-pd-cover-slot">
            {canReadCover && files === null ? (
              <div
                className="cg-proj-skeleton"
                style={{ width: "100%", height: "100%", borderRadius: 12 }}
                aria-label="Loading project cover"
              />
            ) : canReadCover && latestCover && !headerImgBroken ? (
              <button
                type="button"
                className="cg-pd-cover-btn"
                onClick={() => setImgPreviewOpen(true)}
                title="Preview verified project cover"
              >
                <img
                  src={`/api/project-covers/files/${latestCover.fileRef}`}
                  alt={`Verified cover for ${detail.title}`}
                  onError={() => setHeaderImgBroken(true)}
                />
                <span className="cg-pd-cover-zoom-hint">Preview</span>
              </button>
            ) : (
              <div className="cg-pd-cover-empty">
                <Layers size={28} strokeWidth={1.7} aria-hidden="true" />
                {headerImgBroken ? (
                  <>
                    <small>Preview unavailable</small>
                    <button
                      type="button"
                      className="cg-pd-cover-upload-cta"
                      onClick={() => setHeaderImgBroken(false)}
                    >
                      <RefreshCw size={11} aria-hidden="true" />
                      <span>Retry</span>
                    </button>
                  </>
                ) : canEditDetail && canUploadCover && canReadCover ? (
                  <button
                    type="button"
                    className="cg-pd-cover-upload-cta"
                    onClick={() => setActiveTab("documents")}
                  >
                    <ImagePlus size={12} aria-hidden="true" />
                    <span>Upload Cover</span>
                  </button>
                ) : (
                  <small>No cover</small>
                )}
              </div>
            )}
          </div>

          <div className="cg-pd-identity-meta">
            <div className="cg-pd-badge-row">
              <span
                className="cg-proj-status-badge"
                style={{
                  color: statusMeta.color,
                  backgroundColor: statusMeta.bg,
                  borderColor: statusMeta.border,
                }}
              >
                {statusMeta.label}
              </span>
              <span className="cg-proj-code-chip">{detail.code}</span>
              <span className="cg-pd-rev-chip">Rev v{detail.version}</span>
            </div>

            <h2 className="cg-pd-project-title">{detail.title}</h2>

            <div className="cg-pd-meta-lines">
              <span className="cg-pd-meta-item">
                <MapPin size={13} aria-hidden="true" />
                <span>{locationDisplay}</span>
              </span>
              <span className="cg-pd-meta-item">
                <Calendar size={13} aria-hidden="true" />
                <span>
                  {detail.plannedStart ?? "—"} – {detail.plannedEnd ?? "—"}
                </span>
              </span>
            </div>
          </div>
        </section>

        {/* Header Card 2: Project Manager */}
        <section className="cg-proj-card cg-pd-manager-card">
          <span className="cg-pd-micro-label">PROJECT MANAGER</span>
          <div className="cg-pd-manager-body">
            <span className="cg-pd-manager-avatar" aria-hidden="true">
              {getInitials(detail.owner)}
            </span>
            <div className="cg-pd-manager-info">
              <strong>{detail.owner}</strong>
              <span>{detail.branch ?? "Foundation"}</span>
              {detail.department && (
                <small className="cg-pd-dept-chip">{detail.department}</small>
              )}
            </div>
          </div>
        </section>

        {/* Header Card 3: Project Code & QR Code */}
        <section className="cg-proj-card cg-pd-qr-card">
          <div className="cg-pd-qr-left">
            <span className="cg-pd-micro-label">PROJECT CODE</span>
            <strong className="cg-pd-qr-code-value">{detail.code}</strong>
            <div className="cg-pd-qr-actions">
              <button
                type="button"
                className="cg-pd-link-btn"
                onClick={() => setQrModalOpen(true)}
              >
                <ScanLine size={13} aria-hidden="true" />
                <span>View / Scan QR</span>
              </button>
              {detail.qr && (
                <button
                  type="button"
                  className="cg-pd-link-btn"
                  onClick={() => handleCopyQr(detail.qr!.token)}
                >
                  <Copy size={12} aria-hidden="true" />
                  <span>Copy QR Ref</span>
                </button>
              )}
              {canExport && (
                <button
                  type="button"
                  className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                  disabled={reportBusy}
                  onClick={() => onExportReport(detail.ref, detail.code)}
                >
                  {reportBusy ? (
                    <>
                      <Loader2
                        size={12}
                        className="cg-proj-spin"
                        aria-hidden="true"
                      />
                      <span>Generating…</span>
                    </>
                  ) : (
                    <>
                      <Download size={12} aria-hidden="true" />
                      <span>Generate Report</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="cg-pd-qr-right">
            {detail.qr ? (
              <button
                type="button"
                className="cg-pd-qr-thumb-btn"
                onClick={() => setQrModalOpen(true)}
                title="Open enlarged QR preview and lookup"
                aria-label="Open project QR code preview and scanner"
              >
                <svg
                  width={76}
                  height={76}
                  viewBox="0 0 37 37"
                  role="img"
                  aria-label="Project reference QR code"
                  shapeRendering="crispEdges"
                >
                  <rect width={37} height={37} fill="#fff" />
                  {detail.qr.matrix.map((row, y) =>
                    row.map((black, x) =>
                      black ? (
                        <rect
                          key={`${x}:${y}`}
                          x={x + 4}
                          y={y + 4}
                          width={1}
                          height={1}
                          fill="#0f172a"
                        />
                      ) : null
                    )
                  )}
                </svg>
                <span>Scan QR</span>
              </button>
            ) : (
              <div className="cg-pd-qr-missing">
                <QrCode size={24} aria-hidden="true" />
                <small>QR unavailable</small>
              </div>
            )}
          </div>
        </section>
      </motion.div>

      {/* 3. KPI Summary Row (6 Cards) */}
      <div className="cg-pd-kpi-grid" role="region" aria-label="Project summary KPIs">
        {kpiCards.map((k, idx) => {
          const Icon = k.icon;
          return (
            <motion.article
              key={k.key}
              className="cg-proj-kpi-card cg-pd-kpi-card"
              style={{ "--kpi-accent": k.color } as React.CSSProperties}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={reduceMotion ? undefined : { y: -2 }}
              transition={{
                duration: 0.22,
                delay: reduceMotion ? 0 : idx * 0.03,
              }}
            >
              <div
                className="cg-proj-kpi-icon"
                style={{ backgroundColor: k.color, width: 36, height: 36 }}
                aria-hidden="true"
              >
                <Icon size={17} />
              </div>
              <div className="cg-proj-kpi-meta">
                <span className="cg-proj-kpi-label">{k.label}</span>
                <strong className="cg-pd-kpi-val">
                  {"valueNode" in k ? k.valueNode : k.valueText}
                </strong>
                <span className="cg-pd-kpi-sub" title={k.sub}>
                  {k.sub}
                </span>
              </div>
            </motion.article>
          );
        })}
      </div>

      {/* 4. Horizontal Tab Bar */}
      <div className="cg-proj-card cg-pd-tabs-bar">
        <div
          className="cg-pd-tabs-scroller"
          role="tablist"
          aria-label="Project detail sections"
        >
          {visibleTabs.map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`cg-pd-tab-btn ${isActive ? "is-active" : ""}`}
                onClick={() => setActiveTab(t.key)}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{t.label}</span>
                {typeof t.count === "number" && (
                  <span className="cg-pd-tab-count">{t.count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Active Tab Content */}
      <div role="tabpanel" className="cg-pd-tabpanel">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
          >
            {activeTab === "overview" && (
          <div className="cg-pd-overview-stack">
            {/* Overview Row 1: Project Information | Objectives & Outcomes | Location Map */}
            <div className="cg-pd-row-3">
              <section id="cg05-information" className="cg-proj-card cg-pd-card">
                <div className="cg-pd-card-head">
                  <div className="cg-pd-card-title-group">
                    <span className="cg-pd-card-icon" aria-hidden="true">
                      <FolderKanban size={16} />
                    </span>
                    <h3>Project Information</h3>
                  </div>
                  {canEditDetail && (
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                      onClick={() => onBeginDrawer("edit", "identity")}
                    >
                      <Pencil size={12} aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>

                <dl className="cg-pd-facts">
                  <div>
                    <dt>Project Code</dt>
                    <dd>{detail.code}</dd>
                  </div>
                  <div>
                    <dt>Project Name</dt>
                    <dd>{detail.title}</dd>
                  </div>
                  <div>
                    <dt>Category</dt>
                    <dd>{detail.category || "—"}</dd>
                  </div>
                  <div>
                    <dt>Priority</dt>
                    <dd>
                      <span
                        className="cg-proj-status-badge"
                        style={{
                          color: priorityMeta.color,
                          backgroundColor: priorityMeta.bg,
                        }}
                      >
                        {priorityMeta.label}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt>Start Date</dt>
                    <dd>{detail.plannedStart ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>End Date</dt>
                    <dd>{detail.plannedEnd ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Duration</dt>
                    <dd>
                      {computeInclusiveDuration(
                        detail.plannedStart,
                        detail.plannedEnd
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Location</dt>
                    <dd>{detail.location || "Not set"}</dd>
                  </div>
                  <div>
                    <dt>Implementing Area</dt>
                    <dd>
                      {[detail.state, detail.district, detail.block]
                        .filter(Boolean)
                        .join(" / ") || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt>Funding Source</dt>
                    <dd>{detail.fundingSource || "Not set"}</dd>
                  </div>
                  <div>
                    <dt>Department</dt>
                    <dd>{detail.department ?? "General"}</dd>
                  </div>
                  <div>
                    <dt>Project Manager</dt>
                    <dd style={{ color: "#1E53DC", fontWeight: 700 }}>
                      {detail.owner}
                    </dd>
                  </div>
                </dl>

                <div className="cg-pd-desc-block">
                  <h4>Description</h4>
                  {detail.summary && (
                    <p className="cg-pd-summary-text">{detail.summary}</p>
                  )}
                  <p className="cg-pd-body-text">
                    {detail.description || "No description provided."}
                  </p>
                </div>
              </section>

              <section className="cg-proj-card cg-pd-card">
                <div className="cg-pd-card-head">
                  <div className="cg-pd-card-title-group">
                    <span className="cg-pd-card-icon" aria-hidden="true">
                      <Target size={16} />
                    </span>
                    <h3>Objectives &amp; Outcomes</h3>
                  </div>
                  {canEditDetail && (
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                      onClick={() => onBeginDrawer("edit", "objectives")}
                    >
                      <Pencil size={12} aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>

                <div className="cg-pd-obj-block">
                  <div className="cg-pd-obj-item">
                    <h4>Objectives</h4>
                    <p>
                      {detail.objectives || "No objectives added yet."}
                    </p>
                  </div>
                  <div className="cg-pd-obj-item">
                    <h4>Expected Outcomes</h4>
                    <p>
                      {detail.expectedOutcomes ||
                        "No expected outcomes added yet."}
                    </p>
                  </div>
                </div>
              </section>

              <section className="cg-proj-card cg-pd-card">
                <div className="cg-pd-card-head">
                  <div className="cg-pd-card-title-group">
                    <span className="cg-pd-card-icon" aria-hidden="true">
                      <MapPin size={16} />
                    </span>
                    <h3>Location Map</h3>
                  </div>
                  {canEditDetail && (
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                      onClick={() => onBeginDrawer("edit", "location")}
                    >
                      <MapPin size={12} aria-hidden="true" />
                      <span>Set Location</span>
                    </button>
                  )}
                </div>

                {detail.latitude != null && detail.longitude != null ? (
                  <div className="cg-pd-map-wrap">
                    <iframe
                      title="Project location map"
                      loading="lazy"
                      className="cg-pd-map-iframe"
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${
                        detail.longitude - 0.015
                      }%2C${detail.latitude - 0.015}%2C${
                        detail.longitude + 0.015
                      }%2C${detail.latitude + 0.015}&layer=mapnik&marker=${
                        detail.latitude
                      }%2C${detail.longitude}`}
                    />
                    <div className="cg-pd-map-foot">
                      <small className="cg-pd-muted-sm">
                        Coordinates: {detail.latitude}, {detail.longitude}
                      </small>
                      <a
                        target="_blank"
                        rel="noopener noreferrer"
                        className="cg-proj-inline-link"
                        href={`https://www.openstreetmap.org/?mlat=${detail.latitude}&mlon=${detail.longitude}#map=15/${detail.latitude}/${detail.longitude}`}
                      >
                        <span>Open map (external)</span>
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="cg-pd-map-empty">
                    <MapPin size={26} aria-hidden="true" />
                    <span>
                      Add the project&apos;s coordinates to show it on the map.
                    </span>
                  </div>
                )}

                {/* Truthful Geographic Summary Strip */}
                <div className="cg-pd-geo-strip">
                  <div>
                    <small>State</small>
                    <strong>{detail.state || "—"}</strong>
                  </div>
                  <div>
                    <small>District</small>
                    <strong>{detail.district || "—"}</strong>
                  </div>
                  <div>
                    <small>Block</small>
                    <strong>{detail.block || "—"}</strong>
                  </div>
                  <div>
                    <small>Beneficiaries</small>
                    <strong>
                      {!canViewBeneficiaries ||
                      beneficiariesState.errorKind === "forbidden"
                        ? "Restricted"
                        : beneficiariesState.error
                        ? "Unavailable"
                        : beneficiariesState.data
                        ? beneficiariesState.data.summary.total.toLocaleString(
                            "en-IN"
                          )
                        : "—"}
                    </strong>
                  </div>
                </div>
              </section>
            </div>

            {/* Overview Row 2: Team & Roles | Volunteers Assigned | Quick Actions */}
            <div className="cg-pd-row-roster-quick">
              {canViewTasks ? (
                <div className="cg-pd-roster-pair">
                  <ProjectRosterPanel
                    projectRef={detail.ref}
                    projectCode={detail.code}
                    projectTitle={detail.title}
                    canEdit={Boolean(canEditDetail && canManageTasks)}
                    mode="team"
                    viewVariant="overview"
                    externalPage={rosterPage}
                    externalError={rosterError}
                    externalLoading={rosterLoading}
                    onRefreshExternal={() => setRosterEpoch((n) => n + 1)}
                    onViewAll={(t) => setActiveTab(t)}
                    onRequestAssign={(k) => setAssignModalKind(k)}
                  />
                  <ProjectRosterPanel
                    projectRef={detail.ref}
                    projectCode={detail.code}
                    projectTitle={detail.title}
                    canEdit={Boolean(canEditDetail && canManageTasks)}
                    mode="volunteers"
                    viewVariant="overview"
                    externalPage={rosterPage}
                    externalError={rosterError}
                    externalLoading={rosterLoading}
                    onRefreshExternal={() => setRosterEpoch((n) => n + 1)}
                    onViewAll={(t) => setActiveTab(t)}
                    onRequestAssign={(k) => setAssignModalKind(k)}
                  />
                </div>
              ) : (
                <section className="cg-proj-card cg-pd-card">
                  <div className="cg-pd-empty-inline">
                    <Users size={20} aria-hidden="true" />
                    <span>
                      Team and volunteer roster requires project tasks view
                      permission.
                    </span>
                  </div>
                </section>
              )}

              {/* Quick Actions Card */}
              <section
                className="cg-proj-card cg-pd-card cg-pd-quick-card"
                aria-label="Quick Actions"
              >
                <div className="cg-pd-card-head">
                  <div className="cg-pd-card-title-group">
                    <span className="cg-pd-card-icon" aria-hidden="true">
                      <Layers size={16} />
                    </span>
                    <h3>Quick Actions</h3>
                  </div>
                </div>

                <div className="cg-pd-quick-grid">
                  {reviewState?.canReview && (
                    <>
                      <button
                        type="button"
                        className="cg-proj-btn cg-proj-btn-success cg-proj-btn-sm"
                        onClick={() => setActiveTab("approvals")}
                      >
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        className="cg-proj-btn cg-proj-btn-danger cg-proj-btn-sm"
                        onClick={() => setActiveTab("approvals")}
                      >
                        <XCircle size={14} aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                      <button
                        type="button"
                        className="cg-proj-btn cg-proj-btn-warning cg-proj-btn-sm"
                        onClick={() => setActiveTab("approvals")}
                      >
                        <RotateCcw size={14} aria-hidden="true" />
                        <span>Send Back</span>
                      </button>
                    </>
                  )}

                  {reviewState?.canSubmit && (
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-primary cg-proj-btn-sm"
                      disabled={forwardBusy}
                      onClick={() => void handleQuickForward()}
                    >
                      {forwardBusy ? (
                        <Loader2
                          size={14}
                          className="cg-cov-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Send size={14} aria-hidden="true" />
                      )}
                      <span>Forward</span>
                    </button>
                  )}

                  {canManage && detail.canManage && (
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-indigo cg-proj-btn-sm"
                      onClick={() => setCommentModalOpen(true)}
                    >
                      <MessageSquarePlus size={14} aria-hidden="true" />
                      <span>Add Comment</span>
                    </button>
                  )}

                  {canEditDetail && canManageTasks && (
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                      onClick={() => setAssignModalKind("EMPLOYEE")}
                    >
                      <Users size={14} aria-hidden="true" />
                      <span>Assign / Reassign</span>
                    </button>
                  )}

                  {canViewVisits && (
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                      onClick={() => setActiveTab("visits")}
                    >
                      <MapPin size={14} aria-hidden="true" />
                      <span>Field Visits</span>
                    </button>
                  )}

                  {canViewTasks && (
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                      onClick={() => setActiveTab("tasks")}
                    >
                      <Target size={14} aria-hidden="true" />
                      <span>Tasks</span>
                    </button>
                  )}

                  {canExport && (
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                      disabled={reportBusy}
                      onClick={() => onExportReport(detail.ref, detail.code)}
                    >
                      {reportBusy ? (
                        <Loader2 size={14} className="cg-cov-spin" aria-hidden="true" />
                      ) : (
                        <Download size={14} aria-hidden="true" />
                      )}
                      <span>{reportBusy ? "Generating…" : "Generate Report"}</span>
                    </button>
                  )}
                </div>

                <div className="cg-pd-more-actions-wrap">
                  <button
                    type="button"
                    className="cg-pd-more-toggle"
                    aria-expanded={moreActionsOpen}
                    onClick={() => setMoreActionsOpen((v) => !v)}
                  >
                    <span>More Actions</span>
                    {moreActionsOpen ? (
                      <ChevronUp size={14} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={14} aria-hidden="true" />
                    )}
                  </button>

                  {moreActionsOpen && (
                    <div className="cg-pd-more-list">
                      <button
                        type="button"
                        className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                        onClick={() => setActiveTab("documents")}
                      >
                        <FileText size={13} aria-hidden="true" />
                        <span>Documents &amp; Media</span>
                      </button>
                      <button
                        type="button"
                        className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                        onClick={() => setActiveTab("approvals")}
                      >
                        <ShieldCheck size={13} aria-hidden="true" />
                        <span>Approval Workflow</span>
                      </button>
                      {detail.qr && (
                        <button
                          type="button"
                          className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                          onClick={() => handleCopyQr(detail.qr!.token)}
                        >
                          <Copy size={13} aria-hidden="true" />
                          <span>Copy QR Reference</span>
                        </button>
                      )}
                      {canEditDetail &&
                        (STATUS_TRANSITIONS[detail.status]?.length ?? 0) > 0 && (
                          <button
                            type="button"
                            className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                            onClick={() => onBeginDrawer("status")}
                          >
                            <span>Change Status</span>
                          </button>
                        )}
                      {canEditDetail && (
                        <button
                          type="button"
                          className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                          onClick={() => onBeginDrawer("move")}
                        >
                          <GitBranch size={13} aria-hidden="true" />
                          <span>Change Branch</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Overview Row 3: Budget & Financial Report | Documents | Approval Workflow */}
            <div className="cg-pd-row-3">
              <section id="cg05-finance" className="cg-proj-card cg-pd-card">
                <div className="cg-pd-card-head">
                  <div className="cg-pd-card-title-group">
                    <span className="cg-pd-card-icon" aria-hidden="true">
                      <Wallet size={16} />
                    </span>
                    <h3>Budget &amp; Financial Report</h3>
                  </div>
                  <button
                    type="button"
                    className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                    onClick={() => setActiveTab("finance")}
                  >
                    + View Details
                  </button>
                </div>

                <div className="cg-pd-mini-budget-grid">
                  <div className="cg-pd-mini-pill is-blue">
                    <strong>{formatMoney(detail.plannedBudgetMinor)}</strong>
                    <small>Planned</small>
                  </div>
                  <div className="cg-pd-mini-pill is-green">
                    <strong>
                      {budgetMath.linkedApproved
                        ? formatMoney(budgetMath.ceilingMinor)
                        : "—"}
                    </strong>
                    <small>Approved Ceiling</small>
                  </div>
                  <div className="cg-pd-mini-pill is-amber">
                    <strong>
                      {budgetMath.linkedApproved
                        ? formatMoney(budgetMath.utilizedMinor)
                        : "—"}
                    </strong>
                    <small>
                      {budgetMath.linkedApproved
                        ? `Spent (${budgetMath.utilizedPct}%)`
                        : "Spent"}
                    </small>
                  </div>
                  <div className="cg-pd-mini-pill is-rose">
                    <strong>
                      {budgetMath.linkedApproved
                        ? formatMoney(budgetMath.remainingMinor)
                        : "—"}
                    </strong>
                    <small>
                      {budgetMath.linkedApproved
                        ? `Remaining (${budgetMath.remainingPct}%)`
                        : "Remaining"}
                    </small>
                  </div>
                </div>

                <div className="cg-pd-recent-tx">
                  <strong style={{ fontSize: 12, color: "#0f172a" }}>
                    Recent Transactions
                  </strong>
                  {detail.finance?.status !== "LINKED" ? (
                    <p className="cg-pd-empty-text">
                      {financeStatusText(detail.finance)}.{" "}
                      {detail.finance?.status === "NOT_LINKED" && (
                        <a
                          href="/admin/finance/budgets"
                          className="cg-proj-inline-link"
                        >
                          Link in Finance Budgets
                        </a>
                      )}
                    </p>
                  ) : detail.finance.vouchers === null ? (
                    <p className="cg-pd-empty-text">
                      Voucher transactions require voucher view permission.
                    </p>
                  ) : !detail.finance.vouchers?.length ? (
                    <p className="cg-pd-empty-text">
                      No transactions recorded yet.
                    </p>
                  ) : (
                    <>
                      <div className="cg-proj-table-wrap cg-pd-desktop-table">
                        <table className="cg-proj-table">
                          <thead>
                            <tr>
                              <th>Date</th>
                              <th>Description</th>
                              <th>Amount (₹)</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detail.finance.vouchers.slice(0, 4).map((v) => (
                              <tr key={v.ref}>
                                <td className="cg-proj-date-val">
                                  {v.postingDate}
                                </td>
                                <td>{v.purpose || v.payeeName}</td>
                                <td className="cg-proj-budget-val">
                                  {formatMoney(v.amountMinor)}
                                </td>
                                <td>{niceLabel(v.status)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="cg-pd-mobile-cards">
                        {detail.finance.vouchers.slice(0, 4).map((v) => (
                          <article key={v.ref} className="cg-pd-mobile-entity-card">
                            <div className="cg-pd-mobile-entity-top">
                              <strong className="cg-proj-budget-val">
                                {formatMoney(v.amountMinor)}
                              </strong>
                              <span className="cg-proj-status-badge cg-pd-badge-blue">
                                {niceLabel(v.status)}
                              </span>
                            </div>
                            <div className="cg-pd-mobile-kv">
                              <span>
                                <small>Date</small>
                                {v.postingDate}
                              </span>
                              <span>
                                <small>Description</small>
                                {v.purpose || v.payeeName}
                              </span>
                            </div>
                          </article>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </section>

              <OverviewDocumentsSummaryCard
                docFiles={docFiles}
                coverCount={coverFiles.length}
                loading={canReadCover && files === null}
                error={filesError}
                canReadCover={canReadCover}
                canUpload={Boolean(canEditDetail && canUploadCover)}
                version={detail.version}
                onUploadClick={() => setActiveTab("documents")}
                onViewAll={() => setActiveTab("documents")}
              />

              <ProjectInternalReviewPanel
                project={{ ref: detail.ref, version: detail.version }}
                variant="summary"
                externalState={reviewState}
                externalError={reviewError}
                externalLoading={reviewLoading}
                onRefreshExternal={() => setReviewEpoch((n) => n + 1)}
                onViewFullHistory={() => setActiveTab("approvals")}
              />
            </div>

            {/* Overview Row 4: Internal Comments & Notes | Recent Activities */}
            <div className="cg-pd-row-2">
              {canManage && detail.canManage ? (
                <ProjectCommentsPanel
                  projectRef={detail.ref}
                  refreshTrigger={commentsRefreshKey}
                  onOpenModal={() => setCommentModalOpen(true)}
                />
              ) : (
                <section className="cg-proj-card cg-pd-card">
                  <div className="cg-pd-card-head">
                    <h3>Internal Comments &amp; Notes</h3>
                  </div>
                  <div className="cg-pd-empty-inline">
                    <AlertCircle size={18} aria-hidden="true" />
                    <span>
                      Internal comments require project management permission in
                      this branch.
                    </span>
                  </div>
                </section>
              )}

              <section id="cg05-activity" className="cg-proj-card cg-pd-card">
                <div className="cg-pd-card-head">
                  <div className="cg-pd-card-title-group">
                    <span className="cg-pd-card-icon" aria-hidden="true">
                      <History size={16} />
                    </span>
                    <div>
                      <h3>Recent Activities</h3>
                      <p className="cg-pd-card-sub">
                        Latest project audit &amp; status events
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                    onClick={() => setActiveTab("activity")}
                  >
                    View Full Log
                  </button>
                </div>

                {detail.history.length === 0 ? (
                  <div className="cg-pd-empty-inline">
                    <History size={20} aria-hidden="true" />
                    <span>No project activities recorded yet.</span>
                  </div>
                ) : (
                  <ol className="cg-proj-activity-timeline">
                    {detail.history.slice(0, 6).map((h, i) => {
                      const m = STATUS_META[h.status] ?? STATUS_META.DRAFT;
                      return (
                        <li
                          key={`${h.at}:${i}`}
                          className="cg-proj-activity-item"
                        >
                          <span
                            className="cg-proj-activity-dot"
                            style={{ backgroundColor: m.dot }}
                            aria-hidden="true"
                          />
                          <div className="cg-proj-activity-body">
                            <div className="cg-proj-activity-top">
                              <strong className="cg-proj-activity-title">
                                {niceLabel(h.action)} · {m.label}
                              </strong>
                              <time
                                className="cg-proj-activity-time"
                                dateTime={h.at}
                                title={new Date(h.at).toLocaleString("en-IN")}
                              >
                                {formatRelativeTime(h.at)}
                              </time>
                            </div>
                            <div className="cg-proj-activity-meta">
                              <span>{h.actor}</span>
                              {h.reason && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{h.reason}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>
            </div>
          </div>
        )}

        {activeTab === "team" && canViewTasks && (
          <ProjectRosterPanel
            projectRef={detail.ref}
            projectCode={detail.code}
            projectTitle={detail.title}
            canEdit={Boolean(canEditDetail && canManageTasks)}
            mode="team"
            viewVariant="full"
            externalPage={rosterPage}
            externalError={rosterError}
            externalLoading={rosterLoading}
            offset={rosterOffset}
            onOffsetChange={setRosterOffset}
            onRefreshExternal={() => setRosterEpoch((n) => n + 1)}
            onRequestAssign={(k) => setAssignModalKind(k)}
          />
        )}

        {activeTab === "volunteers" && canViewTasks && (
          <ProjectRosterPanel
            projectRef={detail.ref}
            projectCode={detail.code}
            projectTitle={detail.title}
            canEdit={Boolean(canEditDetail && canManageTasks)}
            mode="volunteers"
            viewVariant="full"
            externalPage={rosterPage}
            externalError={rosterError}
            externalLoading={rosterLoading}
            offset={rosterOffset}
            onOffsetChange={setRosterOffset}
            onRefreshExternal={() => setRosterEpoch((n) => n + 1)}
            onRequestAssign={(k) => setAssignModalKind(k)}
          />
        )}

        {(activeTab === "beneficiaries" ||
          activeTab === "visits" ||
          activeTab === "tasks" ||
          activeTab === "activities") && (
          <ProjectRelatedRecords
            projectRef={detail.ref}
            projectStatus={detail.status}
            actions={relatedActions}
            activeKind={
              (
                {
                  beneficiaries: "Beneficiaries",
                  visits: "Field Visits",
                  tasks: "Tasks",
                  activities: "Activities",
                } as Record<string, RelatedKind>
              )[activeTab]
            }
            beneficiariesState={beneficiariesState}
            onRefreshBeneficiaries={() => {
              if (!beneficiariesState.loading) setBenEpoch((n) => n + 1);
            }}
          />
        )}

        {activeTab === "finance" && (
          <ProjectBudgetFinanceTab
            plannedBudgetMinor={detail.plannedBudgetMinor}
            finance={detail.finance}
          />
        )}

        {activeTab === "documents" && (
          <div id="cg05-project-cover" className="cg-pd-stack">
            {!canReadCover ? (
              <section className="cg-proj-card cg-pd-card">
                <div className="cg-pd-empty-inline">
                  <AlertCircle size={20} aria-hidden="true" />
                  <span>
                    Private project cover and documents require document view
                    permission.
                  </span>
                </div>
              </section>
            ) : (
              <div className="cg-pd-docs-grid">
                <ProjectCoverPanel
                  projectRef={detail.ref}
                  version={detail.version}
                  canUpload={Boolean(canEditDetail && canUploadCover)}
                  initialFile={
                    hasPendingCoverForThisRev ? pendingCover!.file : undefined
                  }
                  externalFiles={files}
                  externalError={filesError}
                  onRefreshExternal={() => setFilesEpoch((n) => n + 1)}
                />
                <ProjectCoverPanel
                  projectRef={detail.ref}
                  version={detail.version}
                  canUpload={Boolean(canEditDetail && canUploadCover)}
                  mediaKind="documents"
                  externalFiles={files}
                  externalError={filesError}
                  onRefreshExternal={() => setFilesEpoch((n) => n + 1)}
                />
              </div>
            )}

            <ProjectEligibilityPanel
              key={`eligibility:${detail.ref}:${detail.version}`}
              project={detail}
              canManage={Boolean(canEditDetail)}
              canReadCover={canReadCover}
            />
          </div>
        )}

        {activeTab === "approvals" && (
          <ProjectInternalReviewPanel
            project={{ ref: detail.ref, version: detail.version }}
            variant="full"
            externalState={reviewState}
            externalError={reviewError}
            externalLoading={reviewLoading}
            onRefreshExternal={() => setReviewEpoch((n) => n + 1)}
          />
        )}

        {activeTab === "activity" && <ProjectActivityLogTab detail={detail} />}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* 6. Sticky Bottom Action Bar (strictly gated on canEditDetail) */}
      {canEditDetail && (
        <div className="cg-proj-card cg-pd-sticky-footer">
          <div className="cg-pd-footer-left">
            <span className="cg-pd-perm-pill">
              <ShieldCheck size={13} aria-hidden="true" />
              <span>Project edit &amp; branch scope authorized</span>
            </span>
          </div>
          <div className="cg-pd-footer-actions">
            <button
              type="button"
              className="cg-proj-btn cg-proj-btn-primary"
              onClick={() => onBeginDrawer("edit", "identity")}
            >
              <Pencil size={14} aria-hidden="true" />
              <span>Edit Project</span>
            </button>
            {(STATUS_TRANSITIONS[detail.status]?.length ?? 0) > 0 && (
              <button
                type="button"
                className="cg-proj-btn cg-proj-btn-secondary"
                onClick={() => onBeginDrawer("status")}
              >
                <span>Change Status</span>
              </button>
            )}
            <button
              type="button"
              className="cg-proj-btn cg-proj-btn-secondary"
              onClick={() => onBeginDrawer("move")}
            >
              <GitBranch size={14} aria-hidden="true" />
              <span>Change Branch</span>
            </button>
            {reviewState?.canSubmit ? (
              <button
                type="button"
                className="cg-proj-btn cg-proj-btn-indigo"
                disabled={forwardBusy}
                onClick={() => void handleQuickForward()}
              >
                {forwardBusy ? (
                  <Loader2 size={14} className="cg-cov-spin" aria-hidden="true" />
                ) : (
                  <Send size={14} aria-hidden="true" />
                )}
                <span>{forwardBusy ? "Forwarding…" : "Forward for Approval"}</span>
              </button>
            ) : (
              <button
                type="button"
                className="cg-proj-btn cg-proj-btn-indigo"
                onClick={() => setActiveTab("approvals")}
              >
                <ShieldCheck size={14} aria-hidden="true" />
                <span>Approval Workflow</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Portaled Modals */}
      <ProjectQrModal
        open={qrModalOpen}
        projectCode={detail.code}
        projectTitle={detail.title}
        projectRef={detail.ref}
        qr={detail.qr}
        onClose={() => setQrModalOpen(false)}
        onCopyToken={handleCopyQr}
        onLookupResolved={(resolved) => {
          onQrLookupResolved(resolved);
          if (resolved.ref !== detail.ref) {
            setQrModalOpen(false);
            if (initialRef) {
              router.push(`/admin/projects/${resolved.ref}`);
            }
          }
        }}
      />

      <ProjectImagePreviewModal
        open={imgPreviewOpen}
        src={
          latestCover
            ? `/api/project-covers/files/${latestCover.fileRef}`
            : null
        }
        projectTitle={detail.title}
        projectCode={detail.code}
        canManageDocuments={canReadCover && Boolean(canEditDetail && canUploadCover)}
        onClose={() => setImgPreviewOpen(false)}
        onOpenDocuments={() => setActiveTab("documents")}
      />

      <ProjectCommentModal
        open={commentModalOpen}
        projectRef={detail.ref}
        projectCode={detail.code}
        onClose={() => setCommentModalOpen(false)}
        onSaved={() => {
          setCommentsRefreshKey((k) => k + 1);
          onPushToast({
            type: "SUCCESS",
            title: "Comment posted",
            message: "Internal note saved to this project.",
          });
        }}
      />

      <ProjectAssignRosterModal
        open={assignModalKind !== null}
        projectRef={detail.ref}
        projectCode={detail.code}
        projectTitle={detail.title}
        initialFilter={assignModalKind ?? "ALL"}
        onClose={() => setAssignModalKind(null)}
        onAssigned={() => {
          setRosterOffset(0);
          setRosterEpoch((n) => n + 1);
          onPushToast({
            type: "SUCCESS",
            title: "Roster updated",
            message: "Project role assignment confirmed.",
          });
        }}
      />
    </section>
  );
}
