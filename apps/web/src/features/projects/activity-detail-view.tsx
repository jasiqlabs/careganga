"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  FolderKanban,
  History,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  Pencil,
  Play,
  Tag,
  User,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import type {
  CG05ActivityDetail,
  CG05ActivityStatus,
} from "@careganga/api-contracts";
import { ProjectCoverPanel } from "./project-cover-panel";
import { ProjectEligibilityPanel } from "./project-eligibility-panel";
import {
  ACTIVITY_KIND_META,
  ACTIVITY_STATUS_META,
  formatActivityStamp,
  niceActivityLabel,
  type ActivityFormMode,
} from "./activities-types";

type Props = {
  detail: CG05ActivityDetail;
  locked: boolean;
  busy?: boolean;
  canReadEvidence: boolean;
  canUploadEvidence: boolean;
  onBack: () => void;
  onBegin: (mode: ActivityFormMode, targetStatus?: CG05ActivityStatus) => void;
};

export function ActivityDetailView({
  detail,
  locked,
  busy = false,
  canReadEvidence,
  canUploadEvidence,
  onBack,
  onBegin,
}: Props) {
  const reduceMotion = useReducedMotion();

  const statusMeta =
    ACTIVITY_STATUS_META[detail.status] ?? ACTIVITY_STATUS_META.DRAFT;
  const kindMeta =
    ACTIVITY_KIND_META[detail.kind] ?? ACTIVITY_KIND_META.ACTIVITY;

  const geographyText = [detail.state, detail.district, detail.block]
    .filter(Boolean)
    .join(" · ");

  const responsibleText = `${detail.owner}${
    detail.ownerKind ? ` (${niceActivityLabel(detail.ownerKind)})` : ""
  }`;

  const infoItems = [
    {
      label: "Project",
      value: detail.project ?? "Standalone",
      muted: !detail.project,
      icon: FolderKanban,
    },
    {
      label: "Program",
      value: detail.program || "Not set",
      muted: !detail.program,
      icon: Layers,
    },
    {
      label: "Category",
      value: detail.category,
      muted: false,
      icon: Tag,
    },
    {
      label: "Activity Type",
      value: detail.activityType,
      muted: false,
      icon: Activity,
    },
    {
      label: "Responsible Person",
      value: responsibleText,
      muted: detail.ownerKind === "UNASSIGNED",
      icon: User,
    },
    {
      label: "Branch",
      value: detail.branch ?? "Foundation-wide",
      muted: !detail.branch,
      icon: Building2,
    },
    {
      label: "Geography",
      value: geographyText || "Not set",
      muted: !geographyText,
      icon: Navigation,
    },
    {
      label: "Venue / Landmark",
      value: detail.venue,
      muted: false,
      icon: MapPin,
    },
    {
      label: "Scheduled Start (IST)",
      value: formatActivityStamp(detail.scheduledStart),
      muted: false,
      icon: Calendar,
    },
    {
      label: "Scheduled End (IST)",
      value: formatActivityStamp(detail.scheduledEnd),
      muted: false,
      icon: CalendarClock,
    },
    {
      label: "Actual Start",
      value: detail.actualStart
        ? formatActivityStamp(detail.actualStart)
        : "Not started",
      muted: !detail.actualStart,
      icon: Clock,
    },
    {
      label: "Actual End",
      value: detail.actualEnd
        ? formatActivityStamp(detail.actualEnd)
        : "Not completed",
      muted: !detail.actualEnd,
      icon: CheckCircle2,
    },
    {
      label: "Beneficiary Target",
      value:
        detail.beneficiaryTarget == null
          ? "Not set"
          : detail.beneficiaryTarget.toLocaleString("en-IN"),
      muted: detail.beneficiaryTarget == null,
      icon: Users,
    },
    {
      label: "Beneficiaries Reached",
      value:
        detail.beneficiariesReached == null
          ? "Not recorded"
          : detail.beneficiariesReached.toLocaleString("en-IN"),
      muted: detail.beneficiariesReached == null,
      icon: Users,
    },
  ];

  const hasActions =
    detail.canManage ||
    (detail.canProgress &&
      (detail.status === "SCHEDULED" || detail.status === "ONGOING"));

  return (
    <section
      className="cg-act-detail-page"
      aria-label="Activity details"
    >
      {/* A. Page Header */}
      <motion.header
        className="cg-act-detail-topbar"
        initial={reduceMotion ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="cg-act-detail-title-wrap">
          <nav className="cg-act-detail-crumb" aria-label="Breadcrumb">
            <a href="/admin/activities">Activities</a>
            <span aria-hidden="true">/</span>
            <span>Details</span>
          </nav>
          <h1>Activity Details</h1>
        </div>

        <button
          type="button"
          className="cg-act-btn cg-act-btn-secondary"
          disabled={locked}
          onClick={onBack}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to Activities</span>
        </button>
      </motion.header>

      {/* B. Activity Overview Card */}
      <motion.section
        className="cg-act-card cg-act-detail-hero"
        aria-label="Activity overview"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: reduceMotion ? 0 : 0.24,
          delay: reduceMotion ? 0 : 0.03,
          ease: [0.22, 1, 0.36, 1],
        }}
      >
        <div className="cg-act-detail-hero-top">
          <div className="cg-act-detail-badges">
            <span className="cg-act-code-link">{detail.code}</span>
            <span
              className="cg-act-kind-chip"
              style={{
                color: kindMeta.color,
                backgroundColor: kindMeta.bg,
                borderColor: kindMeta.border,
              }}
            >
              {kindMeta.label}
            </span>
            <span
              className="cg-act-status-badge"
              style={{
                color: statusMeta.color,
                backgroundColor: statusMeta.bg,
                borderColor: statusMeta.border,
              }}
            >
              <span
                className="cg-act-status-dot"
                style={{ backgroundColor: statusMeta.dot }}
                aria-hidden="true"
              />
              <span>{niceActivityLabel(detail.status)}</span>
            </span>
            <span className="cg-act-cat-pill">{detail.category}</span>
          </div>

          <span className="cg-act-detail-updated">
            <Clock size={12} aria-hidden="true" />
            <span>Updated {formatActivityStamp(detail.updatedAt)}</span>
          </span>
        </div>

        <h2>{detail.title}</h2>

        <div className="cg-act-hero-highlights">
          <div className="cg-act-hero-highlight">
            <Calendar size={14} aria-hidden="true" />
            <div>
              <small>Schedule (IST)</small>
              <span>
                {formatActivityStamp(detail.scheduledStart)} —{" "}
                {formatActivityStamp(detail.scheduledEnd)}
              </span>
            </div>
          </div>

          <div className="cg-act-hero-highlight">
            <MapPin size={14} aria-hidden="true" />
            <div>
              <small>Location</small>
              <span>
                {detail.venue} · {detail.branch ?? "Foundation-wide"}
              </span>
            </div>
          </div>

          <div className="cg-act-hero-highlight">
            <User size={14} aria-hidden="true" />
            <div>
              <small>Responsible Person</small>
              <span>{responsibleText}</span>
            </div>
          </div>
        </div>
      </motion.section>

      {/* C & D. Activity Information + Activity Actions */}
      <div className="cg-act-detail-grid">
        <motion.section
          className="cg-act-card cg-act-detail-card"
          aria-label="Activity information"
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: reduceMotion ? 0 : 0.24,
            delay: reduceMotion ? 0 : 0.06,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          <div className="cg-act-detail-card-head">
            <span className="cg-act-title-icon" aria-hidden="true">
              <FileText size={15} />
            </span>
            <div>
              <h3>Activity Information</h3>
              <p>Operational metadata, assignment, schedule, and location details.</p>
            </div>
          </div>

          <dl className="cg-act-info-grid">
            {infoItems.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="cg-act-info-tile">
                  <dt className="cg-act-info-label">
                    <Icon size={12} aria-hidden="true" />
                    <span>{item.label}</span>
                  </dt>
                  <dd
                    className={`cg-act-info-value ${
                      item.muted ? "is-muted" : ""
                    }`}
                  >
                    {item.value}
                  </dd>
                </div>
              );
            })}
          </dl>

          <div className="cg-act-detail-prose-box">
            <div className="cg-act-detail-prose-head">
              <FileText size={13} aria-hidden="true" />
              <strong>Description &amp; Instructions</strong>
            </div>
            <p
              className={`cg-act-detail-desc ${
                !detail.description ? "is-muted" : ""
              }`}
            >
              {detail.description || "No description recorded."}
            </p>
          </div>

          {detail.outcome && (
            <div className="cg-act-detail-prose-box is-outcome">
              <div className="cg-act-detail-prose-head">
                <CheckCircle2 size={13} aria-hidden="true" />
                <strong>Recorded Outcome</strong>
              </div>
              <p className="cg-act-detail-desc">{detail.outcome}</p>
            </div>
          )}

          {detail.scopeChanged && (
            <div className="cg-act-alert-box is-error" role="alert">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>Project branch changed. Review the current assignment.</span>
            </div>
          )}

          {!detail.ownerCurrent && detail.ownerKind !== "UNASSIGNED" && (
            <div className="cg-act-alert-box is-warning" role="status">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>
                Current owner assignment is no longer active in this branch.
              </span>
            </div>
          )}
        </motion.section>

        <motion.section
          className="cg-act-card cg-act-detail-card cg-act-actions-card"
          aria-label="Activity actions"
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: reduceMotion ? 0 : 0.24,
            delay: reduceMotion ? 0 : 0.09,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          <div className="cg-act-detail-card-head">
            <span className="cg-act-title-icon" aria-hidden="true">
              <Zap size={15} />
            </span>
            <div>
              <h3>Activity Actions</h3>
              <p>Available operations based on status and role permissions.</p>
            </div>
          </div>

          {locked && (
            <div className="cg-act-inline-info" role="status">
              <Loader2
                size={14}
                className={busy ? "cg-act-spin" : ""}
                aria-hidden="true"
              />
              <span>
                {busy
                  ? "Processing activity action…"
                  : "Confirming pending activity request…"}
              </span>
            </div>
          )}

          {hasActions ? (
            <div className="cg-act-detail-actions-stack">
              {detail.canManage && (
                <button
                  type="button"
                  className="cg-act-btn cg-act-btn-secondary"
                  disabled={locked}
                  onClick={() => onBegin("edit")}
                >
                  <Pencil size={14} aria-hidden="true" />
                  <span>Edit Activity</span>
                </button>
              )}

              {detail.canManage && detail.status === "DRAFT" && (
                <button
                  type="button"
                  className="cg-act-btn cg-act-btn-indigo"
                  disabled={locked}
                  onClick={() => onBegin("status", "SCHEDULED")}
                >
                  <CalendarClock size={14} aria-hidden="true" />
                  <span>Schedule</span>
                </button>
              )}

              {detail.canProgress && detail.status === "SCHEDULED" && (
                <button
                  type="button"
                  className="cg-act-btn cg-act-btn-indigo"
                  disabled={locked}
                  onClick={() => onBegin("status", "ONGOING")}
                >
                  <Play size={14} aria-hidden="true" />
                  <span>Start Activity</span>
                </button>
              )}

              {detail.canProgress && detail.status === "ONGOING" && (
                <button
                  type="button"
                  className="cg-act-btn cg-act-btn-success"
                  disabled={locked}
                  onClick={() => onBegin("status", "COMPLETED")}
                >
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>Complete Activity</span>
                </button>
              )}

              {detail.canManage && (
                <button
                  type="button"
                  className="cg-act-btn cg-act-btn-danger"
                  disabled={locked}
                  onClick={() => onBegin("status", "CANCELLED")}
                >
                  <XCircle size={14} aria-hidden="true" />
                  <span>Cancel Activity</span>
                </button>
              )}
            </div>
          ) : (
            <p className="cg-act-detail-empty-note">
              No status transitions available for the current record or role.
            </p>
          )}
        </motion.section>
      </div>

      {/* E. Activity History */}
      <motion.section
        className="cg-act-card cg-act-detail-card"
        aria-label="Activity history"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: reduceMotion ? 0 : 0.24,
          delay: reduceMotion ? 0 : 0.12,
          ease: [0.22, 1, 0.36, 1],
        }}
      >
        <div className="cg-act-card-header">
          <div className="cg-act-detail-card-head">
            <span className="cg-act-title-icon" aria-hidden="true">
              <History size={15} />
            </span>
            <div>
              <h3>Activity History</h3>
              <p>Chronological audit trail of creation, edits, and status updates.</p>
            </div>
          </div>
          <span className="cg-act-aside-pill">
            {detail.history.length}{" "}
            {detail.history.length === 1 ? "event" : "events"}
          </span>
        </div>

        {detail.history.length > 0 ? (
          <ol className="cg-act-timeline">
            {detail.history.map((x, i) => {
              const meta =
                ACTIVITY_STATUS_META[x.status] ?? ACTIVITY_STATUS_META.DRAFT;
              const showTransition =
                x.priorStatus && x.priorStatus !== x.status;

              return (
                <li key={`${x.at}:${i}`} className="cg-act-timeline-item">
                  <span
                    className="cg-act-timeline-dot"
                    style={{ backgroundColor: meta.dot }}
                    aria-hidden="true"
                  />
                  <div className="cg-act-timeline-card">
                    <div className="cg-act-timeline-top">
                      <div className="cg-act-timeline-actor-row">
                        <strong className="cg-act-timeline-actor">
                          {x.actor}
                        </strong>
                        <span className="cg-act-timeline-action-chip">
                          {niceActivityLabel(x.action)}
                        </span>
                        <span
                          className="cg-act-status-badge"
                          style={{
                            color: meta.color,
                            backgroundColor: meta.bg,
                            borderColor: meta.border,
                          }}
                        >
                          {showTransition
                            ? `${niceActivityLabel(
                                x.priorStatus!
                              )} → ${niceActivityLabel(x.status)}`
                            : niceActivityLabel(x.status)}
                        </span>
                      </div>

                      <time
                        className="cg-act-timeline-time"
                        dateTime={x.at}
                      >
                        <Clock size={12} aria-hidden="true" />
                        <span>{formatActivityStamp(x.at)}</span>
                      </time>
                    </div>

                    {(x.owner || x.reason) && (
                      <div className="cg-act-timeline-meta">
                        {x.owner && (
                          <span className="cg-act-timeline-meta-chip">
                            <User size={11} aria-hidden="true" />
                            <span>Assignee: {x.owner}</span>
                          </span>
                        )}
                        {x.reason && (
                          <span className="cg-act-timeline-reason">
                            Remarks: {x.reason}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="cg-act-timeline-empty">
            <History size={18} aria-hidden="true" />
            <span>No recorded activity events yet.</span>
          </div>
        )}
      </motion.section>

      {/* F. Activity Evidence (rendered directly as single CG-19 card, no double border) */}
      {canReadEvidence && !detail.scopeChanged && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: reduceMotion ? 0 : 0.24,
            delay: reduceMotion ? 0 : 0.15,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          <ProjectCoverPanel
            key={`${detail.ref}:${detail.version}`}
            sourceKind="activity"
            projectRef={detail.ref}
            version={detail.version}
            canUpload={canUploadEvidence && detail.canAttachEvidence}
          />
        </motion.div>
      )}

      {/* G. Foundation Event Review */}
      {detail.kind === "EVENT" &&
        !detail.scopeChanged &&
        detail.status !== "CANCELLED" && (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: reduceMotion ? 0 : 0.24,
              delay: reduceMotion ? 0 : 0.18,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <ProjectEligibilityPanel
              key={`review:${detail.ref}:${detail.version}`}
              sourceKind="event"
              project={{
                ...detail,
                plannedStart: formatActivityStamp(detail.scheduledStart),
              }}
              canManage={detail.canReleaseEvent}
              canReadCover={canReadEvidence}
            />
          </motion.div>
        )}

      <p className="cg-act-privacy-note">
        Saved operational records are private; saving does not publish an event.
      </p>
    </section>
  );
}
