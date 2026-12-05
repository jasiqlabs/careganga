"use client";

import {
  CheckSquare,
  ExternalLink,
  FileCheck2,
  FileText,
  Image as ImageIcon,
  MapPin,
  Navigation,
  Pencil,
  ShieldCheck,
} from "lucide-react";
import type {
  CG05VisitDetail,
  CG05VisitList,
  CG05VisitReview,
} from "@careganga/api-contracts";
import {
  decisionActionLabel,
  formatVisitStamp,
  niceLabel,
  reviewStatusLabel,
  VISIT_STATUS_META,
  type VisitDetailTab,
} from "./field-visits-types";

export function VisitMapContent({ detail }: { detail: CG05VisitDetail }) {
  const pts = detail.captures.filter(
    (c) => c.latitude !== null && c.longitude !== null
  );
  const focus = pts[pts.length - 1];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <strong style={{ fontSize: 12.5, color: "#0f172a" }}>
          Recorded positions (private)
        </strong>
        <p className="cg-fv-disclaimer">
          This is a point-only view, not a navigation route or live tracking.
        </p>
      </div>

      {focus ? (
        <div>
          <iframe
            title="Field visit captured position map"
            loading="lazy"
            className="cg-fv-map-frame"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${
              focus.longitude! - 0.015
            }%2C${focus.latitude! - 0.015}%2C${focus.longitude! + 0.015}%2C${
              focus.latitude! + 0.015
            }&layer=mapnik&marker=${focus.latitude!}%2C${focus.longitude!}`}
          />
          <a
            target="_blank"
            rel="noopener noreferrer"
            href={`https://www.openstreetmap.org/?mlat=${focus.latitude!}&mlon=${focus.longitude!}#map=15/${focus.latitude!}/${focus.longitude!}`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              marginTop: 7,
              fontSize: 12,
              fontWeight: 600,
              color: "#5035ef",
              textDecoration: "none",
            }}
          >
            <span>Open map (external)</span>
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
      ) : (
        <div className="cg-fv-map-unavailable">
          <MapPin size={20} aria-hidden="true" />
          <span>No coordinates available. Map provider and route not verified.</span>
        </div>
      )}

      {detail.captures.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {detail.captures.map((p) => (
            <div key={p.kind} className="cg-fv-capture-item">
              <strong>
                {niceLabel(p.kind)} · {formatVisitStamp(p.recordedAt)}
              </strong>
              <span>
                {p.locationProvenance === "DEVICE_GPS"
                  ? "Device-reported (not independently verified)"
                  : niceLabel(p.locationProvenance)}
                {p.latitude !== null && p.longitude !== null
                  ? ` · ${p.latitude.toFixed(5)}, ${p.longitude.toFixed(5)}`
                  : ""}
                {p.accuracyM !== null
                  ? ` · Accuracy ${Math.round(p.accuracyM)} m`
                  : ""}
              </span>
            </div>
          ))}
        </div>
      )}

      <p className="cg-fv-disclaimer">Travel distance: not measured.</p>
    </div>
  );
}

function PanelSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div style={{ display: "grid", gap: 8 }} aria-busy="true">
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="cg-fv-skeleton"
          style={{ width: `${92 - idx * 14}%`, height: 13 }}
        />
      ))}
    </div>
  );
}

export function VisitMapAndDetailsCard({
  detail,
  detailLoading,
  locked,
  canEdit,
  onOpenFull,
  onClose,
  onEdit,
  onStartCapture,
}: {
  detail: CG05VisitDetail | null;
  detailLoading: boolean;
  locked: boolean;
  canEdit: boolean;
  onOpenFull: () => void;
  onClose: () => void;
  onEdit: () => void;
  onStartCapture: (kind: "check-in" | "check-out") => void;
}) {
  const statusMeta = detail
    ? VISIT_STATUS_META[detail.status] ?? VISIT_STATUS_META.DRAFT
    : null;

  return (
    <section
      className="cg-fv-card cg-fv-panel-card"
      aria-label="Visit Map and Details"
    >
      <div className="cg-fv-card-header">
        <div className="cg-fv-card-title-group">
          <span className="cg-fv-title-icon" aria-hidden="true">
            <MapPin size={15} />
          </span>
          <h3>Visit Map &amp; Details</h3>
        </div>
        {detail && (
          <button
            type="button"
            className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
            disabled={locked}
            onClick={onClose}
          >
            Close
          </button>
        )}
      </div>

      {detailLoading ? (
        <div style={{ display: "grid", gap: 12 }} aria-busy="true">
          <PanelSkeleton lines={4} />
          <div className="cg-fv-skeleton" style={{ width: "100%", height: 180 }} />
        </div>
      ) : !detail ? (
        <div className="cg-fv-panel-empty">
          <MapPin size={22} color="#94a3b8" aria-hidden="true" />
          <span>
            Select a field visit from the table to see its map, timings and evidence.
          </span>
        </div>
      ) : (
        <>
          <div className="cg-fv-selected-summary">
            <div className="cg-fv-selected-top">
              <a
                className="cg-fv-code-link"
                href={"/admin/field-visits/" + detail.ref}
              >
                {detail.code}
              </a>
              {statusMeta && (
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
              )}
            </div>

            <div className="cg-fv-cell-stack">
              <span className="cg-fv-cell-primary" style={{ fontSize: 13 }}>
                {detail.project}
              </span>
              <span className="cg-fv-cell-secondary">
                {detail.visitType} · {detail.location} ·{" "}
                {detail.branch ?? "Foundation-wide"}
              </span>
            </div>

            <dl className="cg-fv-kv-list">
              <div className="cg-fv-kv-row">
                <dt>Assigned</dt>
                <dd>
                  {detail.actor}
                  {!detail.assignmentCurrent
                    ? " (assignment no longer current)"
                    : ""}
                </dd>
              </div>
              {detail.task && (
                <div className="cg-fv-kv-row">
                  <dt>Task</dt>
                  <dd>{detail.task}</dd>
                </div>
              )}
              <div className="cg-fv-kv-row">
                <dt>Planned</dt>
                <dd>{formatVisitStamp(detail.plannedAt)}</dd>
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

            <div style={{ fontSize: 12, color: "#334155", lineHeight: 1.45 }}>
              <strong style={{ color: "#64748b", fontWeight: 600 }}>
                Purpose:{" "}
              </strong>
              {detail.purpose}
            </div>
          </div>

          <div className="cg-fv-panel-actions">
            <button
              type="button"
              className="cg-fv-btn cg-fv-btn-indigo cg-fv-btn-sm"
              disabled={locked}
              onClick={onOpenFull}
            >
              View Full Details
            </button>
            {canEdit && (
              <button
                type="button"
                className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
                disabled={locked}
                onClick={onEdit}
              >
                <Pencil size={12} aria-hidden="true" />
                <span>Edit</span>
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
                      detail.status === "IN_PROGRESS" ? "check-out" : "check-in"
                    )
                  }
                >
                  <Navigation size={12} aria-hidden="true" />
                  <span>
                    {detail.status === "IN_PROGRESS" ? "Check-out" : "Check-in"}
                  </span>
                </button>
              )}
          </div>

          <VisitMapContent detail={detail} />
        </>
      )}
    </section>
  );
}

export function ApprovalPanelsColumn({
  data,
  listLoading,
  detail,
  detailLoading,
  review,
  locked,
  canSubmit,
  canReadEvidence,
  onOpenFullTab,
}: {
  data: CG05VisitList | null;
  listLoading: boolean;
  detail: CG05VisitDetail | null;
  detailLoading: boolean;
  review: CG05VisitReview | null;
  locked: boolean;
  canSubmit: boolean;
  canReadEvidence: boolean;
  onOpenFullTab: (tab: VisitDetailTab) => void;
}) {
  const countOf = (s: string) =>
    data?.counts.find((x) => x.status === s)?.count ?? 0;

  return (
    <aside className="cg-fv-right-col" aria-label="Approval and evidence panels">
      {/* 1. Approval Summary */}
      <section className="cg-fv-card cg-fv-panel-card">
        <div className="cg-fv-card-header">
          <div className="cg-fv-card-title-group">
            <span className="cg-fv-title-icon" aria-hidden="true">
              <CheckSquare size={15} />
            </span>
            <h3>Approval Summary</h3>
          </div>
        </div>

        {listLoading && !data ? (
          <PanelSkeleton lines={3} />
        ) : !data ? (
          <p className="cg-fv-panel-empty">Approval summary unavailable.</p>
        ) : !data.total ? (
          <p className="cg-fv-panel-empty">No data in this scope yet.</p>
        ) : (
          <div className="cg-fv-summary-rows">
            <div className="cg-fv-summary-stat">
              <span style={{ color: "#15803d", fontWeight: 600 }}>Approved</span>
              <strong style={{ color: "#15803d" }}>{countOf("COMPLETED")}</strong>
            </div>
            <div className="cg-fv-summary-stat">
              <span style={{ color: "#b45309", fontWeight: 600 }}>Pending</span>
              <strong style={{ color: "#b45309" }}>
                {countOf("PENDING_APPROVAL")}
              </strong>
            </div>
            <div className="cg-fv-summary-stat">
              <span style={{ color: "#b91c1c", fontWeight: 600 }}>Rejected</span>
              <strong style={{ color: "#b91c1c" }}>{countOf("REJECTED")}</strong>
            </div>
          </div>
        )}

        {detailLoading ? (
          <PanelSkeleton lines={2} />
        ) : detail ? (
          <div className="cg-fv-selected-summary" style={{ gap: 5 }}>
            <div className="cg-fv-kv-row" style={{ fontSize: 12 }}>
              <dt style={{ color: "#64748b" }}>Review Case</dt>
              <dd style={{ margin: 0, fontWeight: 700 }}>
                {review?.caseNumber ?? "No confirmed review"}
              </dd>
            </div>
            <div className="cg-fv-kv-row" style={{ fontSize: 12 }}>
              <dt style={{ color: "#64748b" }}>Status</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>
                {review
                  ? reviewStatusLabel(review.status)
                  : "Review unavailable / not submitted"}
              </dd>
            </div>
            <div className="cg-fv-kv-row" style={{ fontSize: 12 }}>
              <dt style={{ color: "#64748b" }}>Verified Files</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>
                {review?.verifiedFileCount ?? "—"} included
              </dd>
            </div>
          </div>
        ) : null}
      </section>

      {/* 2. Pending Approval Actions */}
      <section className="cg-fv-card cg-fv-panel-card">
        <div className="cg-fv-card-header">
          <div className="cg-fv-card-title-group">
            <span className="cg-fv-title-icon" aria-hidden="true">
              <ShieldCheck size={15} />
            </span>
            <h3>Pending Approval Actions</h3>
          </div>
        </div>

        {detailLoading ? (
          <PanelSkeleton lines={2} />
        ) : !detail ? (
          <p className="cg-fv-panel-empty">
            Select a visit to approve or reject it.
          </p>
        ) : canSubmit || review?.canReview ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <p style={{ margin: 0, fontSize: 12, color: "#475569" }}>
              {review?.canReview
                ? `Review step ${review.currentStep ?? 1} of ${
                    review.totalSteps ?? 1
                  } awaits your decision.`
                : "Visit check-out is saved. Review report and submit for approval."}
            </p>
            <button
              type="button"
              className="cg-fv-btn cg-fv-btn-indigo cg-fv-btn-sm"
              disabled={locked}
              onClick={() => onOpenFullTab("Approval Docs")}
            >
              Open Review Actions
            </button>
          </div>
        ) : (
          <p className="cg-fv-panel-empty">
            No permitted pending action for the selected visit.
          </p>
        )}
      </section>

      {/* 3. Approval / Rejection Details */}
      <section className="cg-fv-card cg-fv-panel-card">
        <div className="cg-fv-card-header">
          <div className="cg-fv-card-title-group">
            <span className="cg-fv-title-icon" aria-hidden="true">
              <FileCheck2 size={15} />
            </span>
            <h3>Approval / Rejection Details</h3>
          </div>
        </div>

        {detailLoading ? (
          <PanelSkeleton lines={2} />
        ) : !detail ? (
          <p className="cg-fv-panel-empty">
            No decision has been recorded for this visit yet.
          </p>
        ) : review?.decisions?.length ? (
          <div className="cg-fv-decision-list">
            {review.decisions.map((d, idx) => (
              <div key={idx} className="cg-fv-decision-item">
                <strong style={{ color: "#0f172a" }}>
                  {decisionActionLabel(
                    d.action,
                    d.step,
                    d.caseNumber === review.caseNumber
                      ? review.totalSteps
                      : undefined
                  )}
                </strong>
                <span style={{ color: "#475569", fontSize: 11.5 }}>
                  {d.reviewer} · {formatVisitStamp(d.at)}
                </span>
                {d.remarks && (
                  <span style={{ color: "#64748b", fontSize: 11.5 }}>
                    {d.remarks}
                  </span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="cg-fv-panel-empty">
            No confirmed decision for this visit.
          </p>
        )}
      </section>

      {/* 4. Visit Documents & Media */}
      <section className="cg-fv-card cg-fv-panel-card">
        <div className="cg-fv-card-header">
          <div className="cg-fv-card-title-group">
            <span className="cg-fv-title-icon" aria-hidden="true">
              <FileText size={15} />
            </span>
            <h3>Visit Documents &amp; Media</h3>
          </div>
        </div>

        {detailLoading ? (
          <PanelSkeleton lines={2} />
        ) : !detail ? (
          <p className="cg-fv-panel-empty">
            Select a visit to see its uploaded evidence.
          </p>
        ) : canReadEvidence && detail.assignmentCurrent ? (
          <div className="cg-fv-evidence-btns">
            <button
              type="button"
              className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
              disabled={locked}
              onClick={() => onOpenFullTab("Photos & Videos")}
            >
              <ImageIcon size={13} aria-hidden="true" />
              <span>Photos &amp; Videos</span>
            </button>
            <button
              type="button"
              className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
              disabled={locked}
              onClick={() => onOpenFullTab("Documents")}
            >
              <FileText size={13} aria-hidden="true" />
              <span>Documents</span>
            </button>
          </div>
        ) : (
          <p className="cg-fv-panel-empty">
            Select a visit with permitted evidence access.
          </p>
        )}
      </section>
    </aside>
  );
}
