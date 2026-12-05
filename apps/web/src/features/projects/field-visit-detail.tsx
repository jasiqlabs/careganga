"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MessageSquare,
  Navigation,
  Pencil,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { CG05VisitDetail, CG05VisitReview } from "@careganga/api-contracts";
import { ProjectCoverPanel } from "./project-cover-panel";
import { VisitMapContent } from "./field-visits-panels";
import {
  decisionActionLabel,
  formatVisitStamp,
  niceLabel,
  reviewStatusLabel,
  VISIT_DETAIL_TABS,
  VISIT_STATUS_META,
  type VisitCommand,
  type VisitDetailTab,
} from "./field-visits-types";

export function FieldVisitDetailSkeleton() {
  return (
    <section
      className="cg-fv-detail-page"
      role="status"
      aria-busy="true"
      aria-label="Loading field visit details"
    >
      <span className="cg-fv-sr-only">Loading field visit details…</span>

      {/* Topbar: Breadcrumb + Title + Back Button */}
      <div className="cg-fv-detail-topbar" aria-hidden="true">
        <div className="cg-fv-detail-skel-head">
          <div className="cg-fv-skeleton cg-fv-detail-skel-crumb" />
          <div className="cg-fv-skeleton cg-fv-detail-skel-h1" />
        </div>
        <div className="cg-fv-skeleton cg-fv-detail-skel-back" />
      </div>

      <div className="cg-fv-detail-grid" aria-hidden="true">
        {/* Main Column */}
        <div className="cg-fv-detail-main">
          {/* Hero Visit Card */}
          <section className="cg-fv-card cg-fv-detail-hero">
            <div className="cg-fv-detail-hero-top">
              <div className="cg-fv-detail-skel-stack" style={{ flex: 1, minWidth: 0 }}>
                <div className="cg-fv-detail-skel-row">
                  <div className="cg-fv-skeleton" style={{ width: 62, height: 22, borderRadius: 6 }} />
                  <div className="cg-fv-skeleton" style={{ width: 78, height: 22, borderRadius: 999 }} />
                </div>
                <div className="cg-fv-skeleton" style={{ width: "62%", height: 22, marginTop: 6 }} />
                <div className="cg-fv-skeleton" style={{ width: "80%", height: 14, marginTop: 2 }} />
              </div>
            </div>

            <div className="cg-fv-detail-meta-grid">
              {[96, 118, 86, 98, 98, 128].map((valWidth, idx) => (
                <div key={idx} className="cg-fv-detail-skel-meta-cell">
                  <div className="cg-fv-skeleton" style={{ width: 76, height: 11 }} />
                  <div className="cg-fv-skeleton" style={{ width: `${Math.min(100, valWidth)}%`, maxWidth: valWidth, height: 15 }} />
                </div>
              ))}
            </div>
          </section>

          {/* Tab Navigation Skeleton */}
          <div className="cg-fv-card cg-fv-detail-tabs-card">
            <div className="cg-fv-detail-tabs-shell">
              <div className="cg-fv-tabs-scroller">
                <div className="cg-fv-tabs cg-fv-detail-skel-tabs">
                  {[74, 82, 58, 106, 82, 94, 88, 96].map((w, idx) => (
                    <div key={idx} className="cg-fv-detail-skel-tab">
                      <div
                        className="cg-fv-skeleton"
                        style={{ width: w, height: 15, borderRadius: 6 }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Main Tab Content Cards */}
          <section className="cg-fv-card cg-fv-panel-card">
            <div className="cg-fv-detail-cards">
              <section className="cg-fv-subcard">
                <div className="cg-fv-skeleton" style={{ width: "48%", height: 16 }} />
                <div className="cg-fv-skeleton" style={{ width: "68%", height: 12 }} />
                <div className="cg-fv-skeleton" style={{ width: "100%", height: 120, borderRadius: 10 }} />
                <div className="cg-fv-skeleton" style={{ width: "54%", height: 12 }} />
              </section>

              <section className="cg-fv-subcard">
                <div className="cg-fv-skeleton" style={{ width: "52%", height: 16 }} />
                <div className="cg-fv-skeleton" style={{ width: "92%", height: 13 }} />
                <div className="cg-fv-skeleton" style={{ width: "74%", height: 13 }} />
                <div className="cg-fv-skeleton" style={{ width: 102, height: 31, borderRadius: 8, marginTop: 4 }} />
              </section>

              <section className="cg-fv-subcard">
                <div className="cg-fv-skeleton" style={{ width: "44%", height: 16 }} />
                <div className="cg-fv-skeleton" style={{ width: "86%", height: 12 }} />
                <div className="cg-fv-skeleton" style={{ width: 112, height: 31, borderRadius: 8, marginTop: 4 }} />
              </section>

              <section className="cg-fv-subcard">
                <div className="cg-fv-skeleton" style={{ width: "38%", height: 16 }} />
                <div className="cg-fv-skeleton" style={{ width: "84%", height: 12 }} />
                <div className="cg-fv-skeleton" style={{ width: 118, height: 31, borderRadius: 8, marginTop: 4 }} />
              </section>
            </div>
          </section>
        </div>

        {/* Right Detail Sidebar */}
        <aside className="cg-fv-detail-aside">
          <section className="cg-fv-card cg-fv-panel-card">
            <div className="cg-fv-skeleton" style={{ width: 132, height: 16 }} />
            <div className="cg-fv-skeleton" style={{ width: 76, height: 22, borderRadius: 999 }} />
            <div className="cg-fv-kv-list">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="cg-fv-kv-row">
                  <div className="cg-fv-skeleton" style={{ width: 88, height: 12 }} />
                  <div className="cg-fv-skeleton" style={{ width: 92, height: 12 }} />
                </div>
              ))}
            </div>
          </section>

          <section className="cg-fv-card cg-fv-panel-card">
            <div className="cg-fv-skeleton" style={{ width: 104, height: 16 }} />
            <div className="cg-fv-quick-grid">
              {[1, 2, 3, 4].map((btn) => (
                <div
                  key={btn}
                  className="cg-fv-skeleton"
                  style={{ width: "100%", height: 31, borderRadius: 8 }}
                />
              ))}
            </div>
          </section>

          <section className="cg-fv-card cg-fv-panel-card">
            <div className="cg-fv-skeleton" style={{ width: 128, height: 16 }} />
            <div className="cg-fv-skeleton" style={{ width: "74%", height: 13, margin: "8px auto" }} />
            <div className="cg-fv-skeleton" style={{ width: "100%", height: 31, borderRadius: 8 }} />
          </section>
        </aside>
      </div>
    </section>
  );
}

type Props = {
  detail: CG05VisitDetail;
  review: CG05VisitReview | null;
  tab: VisitDetailTab;
  dialogRef: RefObject<HTMLElement | null>;
  locked: boolean;
  busy: boolean;
  canEdit: boolean;
  canSubmit: boolean;
  canReadEvidence: boolean;
  canUploadEvidence: boolean;
  error: string;
  notice: string;
  pending: VisitCommand | null;
  remarks: string;
  password: string;
  comment: string;
  onTabChange: (t: VisitDetailTab) => void;
  onBackToList: () => void;
  onEditClick: () => void;
  onStartCapture: (kind: "check-in" | "check-out") => void;
  onOpenCancel: () => void;
  onSubmitForReview: () => void;
  onDecision: (action: "APPROVE" | "FORWARD" | "RETURN" | "REJECT") => void;
  onAddComment: () => void;
  onRemarksChange: (v: string) => void;
  onPasswordChange: (v: string) => void;
  onCommentChange: (v: string) => void;
  onRetryPending: (cmd: VisitCommand) => void;
};

export function FieldVisitDetailView({
  detail,
  review,
  tab,
  dialogRef,
  locked,
  busy,
  canEdit,
  canSubmit,
  canReadEvidence,
  canUploadEvidence,
  error,
  notice,
  pending,
  remarks,
  password,
  comment,
  onTabChange,
  onBackToList,
  onEditClick,
  onStartCapture,
  onOpenCancel,
  onSubmitForReview,
  onDecision,
  onAddComment,
  onRemarksChange,
  onPasswordChange,
  onCommentChange,
  onRetryPending,
}: Props) {
  const statusMeta =
    VISIT_STATUS_META[detail.status] ?? VISIT_STATUS_META.DRAFT;

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Partial<Record<VisitDetailTab, HTMLButtonElement | null>>>(
    {}
  );
  const [scrollEdges, setScrollEdges] = useState({
    canScrollLeft: false,
    canScrollRight: false,
  });

  const updateScrollEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const canScrollLeft = el.scrollLeft > 2;
    const canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setScrollEdges((prev) =>
      prev.canScrollLeft === canScrollLeft &&
      prev.canScrollRight === canScrollRight
        ? prev
        : { canScrollLeft, canScrollRight }
    );
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    updateScrollEdges();
    const raf = requestAnimationFrame(updateScrollEdges);

    const onScroll = () => updateScrollEdges();
    el.addEventListener("scroll", onScroll, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => updateScrollEdges());
      ro.observe(el);
    }
    window.addEventListener("resize", updateScrollEdges);

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      if (el.scrollWidth <= el.clientWidth + 2) return;
      const delta =
        e.deltaMode === 1
          ? e.deltaY * 24
          : e.deltaMode === 2
          ? e.deltaY * el.clientWidth
          : e.deltaY;
      if (delta === 0) return;
      const canAdvanceLeft = delta < 0 && el.scrollLeft > 1;
      const canAdvanceRight =
        delta > 0 && el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      if (!canAdvanceLeft && !canAdvanceRight) return;
      e.preventDefault();
      el.scrollLeft += delta;
    };
    el.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", updateScrollEdges);
      ro?.disconnect();
    };
  }, [updateScrollEdges, detail.ref]);

  useEffect(() => {
    const el = scrollerRef.current;
    const activeBtn = tabRefs.current[tab];
    if (!el || !activeBtn) return;

    const elRect = el.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    const relLeft = btnRect.left - elRect.left + el.scrollLeft;
    const relRight = relLeft + btnRect.width;
    const edgeBuffer = 40;
    const visibleStart = el.scrollLeft + (el.scrollLeft > 2 ? edgeBuffer : 0);
    const maxScrollLeft = el.scrollWidth - el.clientWidth;
    const visibleEnd =
      el.scrollLeft +
      el.clientWidth -
      (el.scrollLeft < maxScrollLeft - 2 ? edgeBuffer : 0);

    let nextScrollLeft: number | null = null;
    if (relLeft < visibleStart) {
      nextScrollLeft = Math.max(0, relLeft - edgeBuffer);
    } else if (relRight > visibleEnd) {
      nextScrollLeft = Math.min(
        maxScrollLeft,
        relRight - el.clientWidth + edgeBuffer
      );
    }

    if (nextScrollLeft !== null && Math.abs(nextScrollLeft - el.scrollLeft) > 1) {
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      el.scrollTo({
        left: nextScrollLeft,
        behavior: reduced ? "auto" : "smooth",
      });
    }
  }, [tab]);

  const scrollTabsBy = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(180, Math.round(el.clientWidth * 0.6));
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({
      left: direction * step,
      behavior: reduced ? "auto" : "smooth",
    });
  };

  const handleTabListKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (locked) return;
    const currentIndex = VISIT_DETAIL_TABS.indexOf(tab);
    if (currentIndex === -1) return;

    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % VISIT_DETAIL_TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex =
        (currentIndex - 1 + VISIT_DETAIL_TABS.length) % VISIT_DETAIL_TABS.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = VISIT_DETAIL_TABS.length - 1;
    }
    if (nextIndex === null) return;

    e.preventDefault();
    const nextTab = VISIT_DETAIL_TABS[nextIndex];
    onTabChange(nextTab);
    tabRefs.current[nextTab]?.focus({ preventScroll: true });
  };

  return (
    <section
      ref={dialogRef}
      tabIndex={-1}
      aria-label="Field visit details"
      className="cg-fv-detail-page"
    >
      <div className="cg-fv-detail-topbar">
        <div>
          <span className="cg-fv-detail-breadcrumb">
            Field Visits / {detail.code}
          </span>
          <h1>Field Visit Details</h1>
        </div>
        <button
          type="button"
          className="cg-fv-btn cg-fv-btn-secondary"
          disabled={locked}
          onClick={onBackToList}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to Field Visits</span>
        </button>
      </div>

      {error && (
        <div className="cg-fv-banner is-error" role="alert">
          <div className="cg-fv-banner-inner">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{error}</span>
          </div>
        </div>
      )}

      {notice && (
        <div className="cg-fv-banner is-notice" role="status">
          <div className="cg-fv-banner-inner">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{notice}</span>
          </div>
        </div>
      )}

      <div className="cg-fv-detail-grid">
        <div className="cg-fv-detail-main">
          {/* Hero Card */}
          <section className="cg-fv-card cg-fv-detail-hero">
            <div className="cg-fv-detail-hero-top">
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span className="cg-fv-code-link">{detail.code}</span>
                  <span
                    className="cg-fv-status-badge"
                    style={{
                      color: statusMeta.color,
                      backgroundColor: statusMeta.bg,
                      borderColor: statusMeta.border,
                    }}
                  >
                    {niceLabel(detail.status)}
                  </span>
                </div>
                <h2 style={{ margin: "8px 0 3px", fontSize: 18 }}>
                  {detail.project}
                </h2>
                <p style={{ margin: 0, fontSize: 12.5, color: "#64748b" }}>
                  {detail.visitType} · {detail.location} ·{" "}
                  {detail.branch ?? "Foundation-wide"}
                  {detail.state ? ` · ${detail.state}` : ""}
                  {detail.district ? `, ${detail.district}` : ""}
                </p>
              </div>
            </div>

            <div className="cg-fv-detail-meta-grid">
              <div>
                <small>Assigned Person</small>
                <strong>
                  {detail.actor}
                  {detail.volunteerRef ? " (Approved Volunteer)" : ""}
                  {!detail.assignmentCurrent
                    ? " — Assignment no longer current"
                    : ""}
                </strong>
              </div>
              <div>
                <small>Planned Date &amp; Time (IST)</small>
                <strong>{formatVisitStamp(detail.plannedAt)}</strong>
              </div>
              <div>
                <small>Linked Task</small>
                <strong>{detail.task ?? "No linked task"}</strong>
              </div>
              <div>
                <small>Check-in Time</small>
                <strong>{formatVisitStamp(detail.startedAt)}</strong>
              </div>
              <div>
                <small>Check-out Time</small>
                <strong>{formatVisitStamp(detail.completedAt)}</strong>
              </div>
              <div>
                <small>Purpose</small>
                <strong>{detail.purpose}</strong>
              </div>
            </div>
          </section>

          {/* Tabs Navigation */}
          <div className="cg-fv-card cg-fv-detail-tabs-card">
            <div
              className={`cg-fv-detail-tabs-shell${
                scrollEdges.canScrollLeft ? " has-left" : ""
              }${scrollEdges.canScrollRight ? " has-right" : ""}`}
            >
              {scrollEdges.canScrollLeft && (
                <button
                  type="button"
                  tabIndex={-1}
                  className="cg-fv-tabs-arrow is-left"
                  aria-label="Scroll visit tabs left"
                  onClick={() => scrollTabsBy(-1)}
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                </button>
              )}

              <div ref={scrollerRef} className="cg-fv-tabs-scroller">
                <div
                  className="cg-fv-tabs"
                  role="tablist"
                  aria-label="Field visit detail sections"
                  onKeyDown={handleTabListKeyDown}
                >
                  {VISIT_DETAIL_TABS.map((t, idx) => (
                    <button
                      key={t}
                      id={`cg-fv-detail-tab-${idx}`}
                      ref={(node) => {
                        tabRefs.current[t] = node;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={tab === t}
                      aria-controls="cg-fv-detail-tabpanel"
                      disabled={locked}
                      className={`cg-fv-tab ${tab === t ? "is-active" : ""}`}
                      onClick={() => onTabChange(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {scrollEdges.canScrollRight && (
                <button
                  type="button"
                  tabIndex={-1}
                  className="cg-fv-tabs-arrow is-right"
                  aria-label="Scroll visit tabs right"
                  onClick={() => scrollTabsBy(1)}
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Active Tab Panel */}
          <section
            id="cg-fv-detail-tabpanel"
            className="cg-fv-card cg-fv-panel-card"
            role="tabpanel"
            aria-label={tab}
          >
            {tab === "Overview" && (
              <div className="cg-fv-detail-cards">
                <section className="cg-fv-subcard">
                  <h3>Route &amp; GPS Tracking</h3>
                  <VisitMapContent detail={detail} />
                </section>

                <section className="cg-fv-subcard">
                  <h3>Visit Report &amp; Comments</h3>
                  <p
                    style={{
                      margin: 0,
                      whiteSpace: "pre-wrap",
                      fontSize: 12.5,
                      color: "#334155",
                    }}
                  >
                    {detail.report || "No report saved yet."}
                  </p>
                  <div>
                    <button
                      type="button"
                      className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
                      onClick={() => onTabChange("Report")}
                    >
                      Open report
                    </button>
                  </div>
                </section>

                <section className="cg-fv-subcard">
                  <h3>Photos &amp; Videos</h3>
                  <p style={{ margin: 0, fontSize: 12, color: "#64748b" }}>
                    Inspect or upload scanner-verified private visit media.
                  </p>
                  <div>
                    <button
                      type="button"
                      className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
                      onClick={() => onTabChange("Photos & Videos")}
                    >
                      View evidence
                    </button>
                  </div>
                </section>

                <section className="cg-fv-subcard">
                  <h3>Documents</h3>
                  <p style={{ margin: 0, fontSize: 12, color: "#64748b" }}>
                    Inspect or upload scanner-verified PDF visit documents.
                  </p>
                  <div>
                    <button
                      type="button"
                      className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
                      onClick={() => onTabChange("Documents")}
                    >
                      View documents
                    </button>
                  </div>
                </section>

                <section className="cg-fv-subcard">
                  <h3>Team &amp; Roles</h3>
                  <p style={{ margin: 0, fontSize: 12.5, color: "#334155" }}>
                    {detail.actor} · {detail.task ?? "No linked task"}
                  </p>
                  <div>
                    <button
                      type="button"
                      className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
                      onClick={() => onTabChange("Team & Roles")}
                    >
                      View team
                    </button>
                  </div>
                </section>

                <section className="cg-fv-subcard">
                  <h3>Beneficiaries</h3>
                  <p style={{ margin: 0, fontSize: 12.5, color: "#334155" }}>
                    {detail.beneficiarySummary?.status === "AVAILABLE"
                      ? `${detail.beneficiarySummary.count} linked beneficiaries`
                      : "Beneficiary summary unavailable to your current role or assignment."}
                  </p>
                  {detail.beneficiarySummary?.status === "AVAILABLE" && (
                    <div>
                      <button
                        type="button"
                        className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
                        onClick={() => onTabChange("Beneficiaries")}
                      >
                        View beneficiary summary
                      </button>
                    </div>
                  )}
                </section>
              </div>
            )}

            {tab === "Route/Map" && <VisitMapContent detail={detail} />}

            {tab === "Report" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <p
                  style={{
                    margin: 0,
                    whiteSpace: "pre-wrap",
                    fontSize: 13,
                    lineHeight: 1.55,
                  }}
                >
                  {detail.report || "No report saved."}
                </p>
                {canEdit && (
                  <div>
                    <button
                      type="button"
                      className="cg-fv-btn cg-fv-btn-indigo"
                      disabled={locked}
                      onClick={onEditClick}
                    >
                      <Pencil size={14} aria-hidden="true" />
                      <span>Save Changes / Edit Report</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {(tab === "Photos & Videos" || tab === "Documents") &&
              (canReadEvidence && detail.assignmentCurrent ? (
                <ProjectCoverPanel
                  key={detail.ref + ":" + detail.version + ":" + tab}
                  projectRef={detail.ref}
                  version={detail.version}
                  sourceKind="visit"
                  mediaKind={tab === "Documents" ? "documents" : "media"}
                  canUpload={canUploadEvidence && canEdit}
                />
              ) : (
                <p className="cg-fv-panel-empty">
                  Private evidence unavailable to your current assignment or role.
                </p>
              ))}

            {tab === "Team & Roles" && (
              <dl className="cg-fv-kv-list" style={{ maxWidth: 480 }}>
                <div className="cg-fv-kv-row">
                  <dt>Assigned field staff</dt>
                  <dd>
                    {detail.actor}
                    {detail.volunteerRef ? " (Approved Volunteer)" : ""}
                  </dd>
                </div>
                <div className="cg-fv-kv-row">
                  <dt>Project</dt>
                  <dd>{detail.project}</dd>
                </div>
                <div className="cg-fv-kv-row">
                  <dt>Task</dt>
                  <dd>{detail.task ?? "No linked task"}</dd>
                </div>
                <div className="cg-fv-kv-row">
                  <dt>Current assignment</dt>
                  <dd>
                    {detail.assignmentCurrent ? "Current" : "Not current"}
                  </dd>
                </div>
              </dl>
            )}

            {tab === "Beneficiaries" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>Linked beneficiaries</h3>
                <p style={{ margin: 0, fontSize: 13 }}>
                  {detail.beneficiarySummary?.status === "AVAILABLE"
                    ? `${detail.beneficiarySummary.count} distinct beneficiaries linked to this visit`
                    : "Beneficiary summary unavailable to your current role or assignment."}
                </p>
                <p style={{ margin: 0, fontSize: 12, color: "#64748b" }}>
                  Private profiles are accessible only through the authorized
                  beneficiary register.
                </p>
              </div>
            )}

            {tab === "Approval Docs" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="cg-fv-selected-summary">
                  <div className="cg-fv-kv-row" style={{ fontSize: 12.5 }}>
                    <dt>Case</dt>
                    <dd>{review?.caseNumber ?? "Not submitted / unavailable"}</dd>
                  </div>
                  <div className="cg-fv-kv-row" style={{ fontSize: 12.5 }}>
                    <dt>Status</dt>
                    <dd>
                      {review
                        ? reviewStatusLabel(review.status)
                        : "No confirmed review"}
                    </dd>
                  </div>
                </div>

                {review?.report && (
                  <div className="cg-fv-subcard">
                    <h4>Frozen report</h4>
                    <p
                      style={{
                        margin: 0,
                        whiteSpace: "pre-wrap",
                        fontSize: 12.5,
                      }}
                    >
                      {review.report}
                    </p>
                    <p style={{ margin: 0, fontSize: 12, color: "#64748b" }}>
                      Location:{" "}
                      {review.locationState === "DEVICE_REPORTED"
                        ? "Device-reported; not independently GPS verified"
                        : "Unverified location"}{" "}
                      · Included verified files: {review.verifiedFileCount ?? 0}
                    </p>
                  </div>
                )}

                {review?.decisions && review.decisions.length > 0 && (
                  <div className="cg-fv-decision-list">
                    {review.decisions.map((d, i) => (
                      <div key={i} className="cg-fv-decision-item">
                        <strong>
                          {decisionActionLabel(
                            d.action,
                            d.step,
                            d.caseNumber === review.caseNumber
                              ? review.totalSteps
                              : undefined
                          )}{" "}
                          · {d.reviewer}
                        </strong>
                        <span style={{ fontSize: 11.5, color: "#64748b" }}>
                          {formatVisitStamp(d.at)}
                          {d.caseNumber && d.caseNumber !== review.caseNumber
                            ? ` · Earlier review ${d.caseNumber}`
                            : ""}
                        </span>
                        {d.remarks && (
                          <span style={{ fontSize: 12 }}>{d.remarks}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {canSubmit && (
                  <div>
                    <button
                      type="button"
                      className="cg-fv-btn cg-fv-btn-indigo"
                      disabled={locked}
                      onClick={onSubmitForReview}
                    >
                      {busy ? (
                        <>
                          <Loader2
                            size={14}
                            className="cg-fv-spin"
                            aria-hidden="true"
                          />
                          <span>Submitting…</span>
                        </>
                      ) : (
                        <span>Submit for Review</span>
                      )}
                    </button>
                  </div>
                )}

                {review?.canReview && (
                  <div className="cg-fv-subcard">
                    <p style={{ margin: 0, fontSize: 12, color: "#475569" }}>
                      Review approves the report, not independent GPS
                      verification. Check the original evidence first.
                    </p>

                    <label className="cg-fv-field">
                      <span className="cg-fv-field-label">Review remark</span>
                      <textarea
                        className="cg-fv-textarea"
                        rows={3}
                        maxLength={500}
                        value={remarks}
                        disabled={locked}
                        onChange={(e) => onRemarksChange(e.target.value)}
                      />
                      <small className="cg-fv-field-hint">
                        Optional for approval/forwarding; 3–500 characters
                        required for Send Back or Reject.
                      </small>
                    </label>

                    <span style={{ fontSize: 12, fontWeight: 600 }}>
                      Review step {review.currentStep ?? 1} of{" "}
                      {review.totalSteps ?? 1}
                    </span>

                    {review.requiresCurrentPassword && (
                      <label className="cg-fv-field" style={{ maxWidth: 360 }}>
                        <span className="cg-fv-field-label">
                          Current Foundation password{" "}
                          <span className="cg-fv-req-star">*</span>
                        </span>
                        <input
                          type="password"
                          className="cg-fv-input"
                          autoComplete="current-password"
                          value={password}
                          disabled={locked}
                          onChange={(e) => onPasswordChange(e.target.value)}
                        />
                      </label>
                    )}

                    <div className="cg-fv-panel-actions">
                      <button
                        type="button"
                        className="cg-fv-btn cg-fv-btn-success"
                        disabled={
                          locked ||
                          (!!review.requiresCurrentPassword &&
                            password.length < 8) ||
                          remarks.trim().length > 500
                        }
                        onClick={() => onDecision("APPROVE")}
                      >
                        {review.requiresCurrentPassword
                          ? "Approve"
                          : "Approve & Forward"}
                      </button>

                      <button
                        type="button"
                        className="cg-fv-btn cg-fv-btn-warning"
                        disabled={
                          locked ||
                          (!!review.requiresCurrentPassword &&
                            password.length < 8) ||
                          remarks.trim().length < 3 ||
                          remarks.trim().length > 500
                        }
                        onClick={() => onDecision("RETURN")}
                      >
                        Send Back
                      </button>

                      <button
                        type="button"
                        className="cg-fv-btn cg-fv-btn-danger"
                        disabled={
                          locked ||
                          (!!review.requiresCurrentPassword &&
                            password.length < 8) ||
                          remarks.trim().length < 3 ||
                          remarks.trim().length > 500
                        }
                        onClick={() => onDecision("REJECT")}
                      >
                        Reject
                      </button>

                      {review.allowedDecisions?.includes("FORWARD") && (
                        <button
                          type="button"
                          className="cg-fv-btn cg-fv-btn-secondary"
                          disabled={locked}
                          onClick={() => onDecision("FORWARD")}
                        >
                          Forward for Approval
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === "Comments & Log" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {detail.comments.length > 0 && (
                  <div className="cg-fv-decision-list">
                    {detail.comments.map((c, i) => (
                      <div key={i} className="cg-fv-decision-item">
                        <strong>
                          {c.actor} · {formatVisitStamp(c.at)}
                        </strong>
                        <span style={{ whiteSpace: "pre-wrap" }}>{c.body}</span>
                      </div>
                    ))}
                  </div>
                )}

                {detail.assignmentCurrent &&
                  (detail.canManage || detail.canCapture) && (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                      }}
                    >
                      <label className="cg-fv-field">
                        <span className="cg-fv-field-label">
                          Private comment
                        </span>
                        <textarea
                          className="cg-fv-textarea"
                          rows={3}
                          maxLength={2000}
                          value={comment}
                          disabled={locked}
                          onChange={(e) => onCommentChange(e.target.value)}
                        />
                      </label>
                      <div>
                        <button
                          type="button"
                          className="cg-fv-btn cg-fv-btn-indigo"
                          disabled={
                            locked ||
                            !comment.trim() ||
                            comment.trim().length > 2000
                          }
                          onClick={onAddComment}
                        >
                          {busy ? (
                            <>
                              <Loader2
                                size={14}
                                className="cg-fv-spin"
                                aria-hidden="true"
                              />
                              <span>Saving…</span>
                            </>
                          ) : (
                            <>
                              <MessageSquare size={14} aria-hidden="true" />
                              <span>Add Comment</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                {detail.history.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <h4 style={{ margin: 0, fontSize: 13 }}>Activity History</h4>
                    <div className="cg-fv-decision-list">
                      {detail.history.map((h, i) => (
                        <div key={i} className="cg-fv-decision-item">
                          <strong>
                            {niceLabel(h.kind)} · {niceLabel(h.status)}
                          </strong>
                          <span style={{ fontSize: 11.5, color: "#64748b" }}>
                            {h.actor} · {formatVisitStamp(h.at)}
                          </span>
                          {h.reason && (
                            <span style={{ fontSize: 12 }}>{h.reason}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === "Notifications" && (
              <p className="cg-fv-panel-empty">
                No confirmed visit notification delivery. No notification is
                marked sent merely by a visit action.
              </p>
            )}
          </section>
        </div>

        {/* Right Detail Sidebar */}
        <aside className="cg-fv-detail-aside">
          <section className="cg-fv-card cg-fv-panel-card">
            <h3 style={{ margin: 0, fontSize: 14 }}>Visit Status &amp; Info</h3>
            <div>
              <span
                className="cg-fv-status-badge"
                style={{
                  color: statusMeta.color,
                  backgroundColor: statusMeta.bg,
                  borderColor: statusMeta.border,
                }}
              >
                {niceLabel(detail.status)}
              </span>
            </div>
            <dl className="cg-fv-kv-list">
              <div className="cg-fv-kv-row">
                <dt>Current approval</dt>
                <dd>
                  {review
                    ? reviewStatusLabel(review.status)
                    : "Not submitted / unavailable"}
                </dd>
              </div>
              <div className="cg-fv-kv-row">
                <dt>Last action</dt>
                <dd>
                  {detail.history[0]
                    ? niceLabel(detail.history[0].kind)
                    : "No recorded action"}
                </dd>
              </div>
              <div className="cg-fv-kv-row">
                <dt>Check-in</dt>
                <dd>{formatVisitStamp(detail.startedAt)}</dd>
              </div>
              <div className="cg-fv-kv-row">
                <dt>Check-out</dt>
                <dd>{formatVisitStamp(detail.completedAt)}</dd>
              </div>
            </dl>
          </section>

          <section className="cg-fv-card cg-fv-panel-card">
            <h3 style={{ margin: 0, fontSize: 14 }}>Quick Actions</h3>
            <div className="cg-fv-quick-grid">
              {(canSubmit || review?.canReview) && (
                <button
                  type="button"
                  className="cg-fv-btn cg-fv-btn-indigo cg-fv-btn-sm"
                  disabled={locked}
                  onClick={() => onTabChange("Approval Docs")}
                >
                  <ShieldCheck size={13} aria-hidden="true" />
                  <span>Review Visit</span>
                </button>
              )}
              <button
                type="button"
                className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
                disabled={locked}
                onClick={() => onTabChange("Comments & Log")}
              >
                <MessageSquare size={13} aria-hidden="true" />
                <span>Comments &amp; Log</span>
              </button>
              {canEdit && (
                <button
                  type="button"
                  className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
                  disabled={locked}
                  onClick={onEditClick}
                >
                  <Pencil size={13} aria-hidden="true" />
                  <span>Edit / Save</span>
                </button>
              )}
              {detail.canCapture &&
                ["DRAFT", "PLANNED", "IN_PROGRESS"].includes(detail.status) && (
                  <button
                    type="button"
                    className="cg-fv-btn cg-fv-btn-success cg-fv-btn-sm"
                    disabled={locked}
                    onClick={() =>
                      onStartCapture(
                        detail.status === "IN_PROGRESS"
                          ? "check-out"
                          : "check-in"
                      )
                    }
                  >
                    <Navigation size={13} aria-hidden="true" />
                    <span>
                      {detail.status === "IN_PROGRESS"
                        ? "Check-out"
                        : "Check-in"}
                    </span>
                  </button>
                )}
              {detail.canManage &&
                [
                  "DRAFT",
                  "PLANNED",
                  "IN_PROGRESS",
                  "PENDING_PROOF",
                  "RETURNED",
                ].includes(detail.status) && (
                  <button
                    type="button"
                    className="cg-fv-btn cg-fv-btn-danger cg-fv-btn-sm"
                    disabled={locked}
                    onClick={onOpenCancel}
                  >
                    <XCircle size={13} aria-hidden="true" />
                    <span>Cancel Visit</span>
                  </button>
                )}
            </div>
          </section>

          <section className="cg-fv-card cg-fv-panel-card">
            <h3 style={{ margin: 0, fontSize: 14 }}>Approval Workflow</h3>
            {review?.decisions?.length ? (
              <div className="cg-fv-decision-list">
                {review.decisions.map((d, i) => (
                  <div key={i} className="cg-fv-decision-item">
                    <strong>
                      {decisionActionLabel(
                        d.action,
                        d.step,
                        d.caseNumber === review.caseNumber
                          ? review.totalSteps
                          : undefined
                      )}{" "}
                      · {d.reviewer}
                    </strong>
                    <span style={{ fontSize: 11, color: "#64748b" }}>
                      {formatVisitStamp(d.at)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="cg-fv-panel-empty">No recorded decision.</p>
            )}
            <button
              type="button"
              className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
              onClick={() => onTabChange("Approval Docs")}
            >
              View full history
            </button>
          </section>
        </aside>
      </div>

      {pending && (
        <div className="cg-fv-banner is-warning" role="alert">
          <div className="cg-fv-banner-inner">
            <AlertCircle size={16} aria-hidden="true" />
            <span>Original result unconfirmed. Check before retrying.</span>
          </div>
          {pending.password && (
            <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 12 }}>Re-enter password</span>
              <input
                type="password"
                className="cg-fv-input"
                style={{ width: 180 }}
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
              />
            </label>
          )}
          <button
            type="button"
            className="cg-fv-btn cg-fv-btn-indigo cg-fv-btn-sm"
            disabled={busy || (!!pending.password && password.length < 8)}
            onClick={() => onRetryPending(pending)}
          >
            Check &amp; Retry
          </button>
        </div>
      )}
    </section>
  );
}
