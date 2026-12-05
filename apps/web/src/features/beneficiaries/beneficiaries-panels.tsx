"use client";

import { useState } from "react";
import { BeneficiaryReportPanel } from "./beneficiary-report-panel";
import {
  nice,
  statusTone,
  type BeneficiaryItem,
  type Page,
  type ReviewInfo,
} from "./beneficiaries-types";

type Props = {
  page: Page | null;
  selected: BeneficiaryItem | null;
  detailLoading: boolean;
  review: ReviewInfo | null;
  canManage: boolean;
  canSubmitVerification: boolean;
  canReviewVerification: boolean;
  verificationBusy: boolean;
  onSubmitVerification: () => void;
  reviewAction: string;
  onReviewActionChange: (val: string) => void;
  reviewRemarks: string;
  onReviewRemarksChange: (val: string) => void;
  reviewPassword: string;
  onReviewPasswordChange: (val: string) => void;
  onDecideVerification: () => void;
  onEditSelected: () => void;
  onRefreshSelected: () => void;
  canViewAssistance: boolean;
  canExportReports: boolean;
  reportFilterParams: Record<string, string>;
  onFilterByProject: (projectRef: string, projectLabel: string) => void;
};

export function BeneficiariesSidePanels(props: Props) {
  const {
    page,
    selected,
    detailLoading,
    review,
    canManage,
    canSubmitVerification,
    canReviewVerification,
    verificationBusy,
    onSubmitVerification,
    reviewAction,
    onReviewActionChange,
    reviewRemarks,
    onReviewRemarksChange,
    reviewPassword,
    onReviewPasswordChange,
    onDecideVerification,
    onEditSelected,
    onRefreshSelected,
    canViewAssistance,
    canExportReports,
    reportFilterParams,
    onFilterByProject,
  } = props;

  const [reportsExpanded, setReportsExpanded] = useState(false);

  const summary = page?.summary;
  const overviewRows: Array<[string, number]> = summary
    ? [
        ["Total Beneficiaries", summary.total],
        ["Male", summary.male],
        ["Female", summary.female],
        ["Children (Below 18)", summary.children],
        ["Active", summary.active],
        ["Verified", summary.verified],
      ]
    : [];

  const breakdown = page?.projectBreakdown ?? [];
  const maxProjectCount = breakdown.reduce(
    (max, item) => (item.beneficiaries > max ? item.beneficiaries : max),
    1
  );

  return (
    <aside className="cg-ben-dash-aside" aria-label="Beneficiary summary and actions">
      {/* 1. Beneficiaries Overview */}
      <section className="cg-ben-side-card">
        <div className="cg-ben-side-head">
          <h2>Beneficiaries Overview</h2>
        </div>
        {!summary || summary.total === 0 ? (
          <p className="cg-ben-side-empty">No data in this scope yet.</p>
        ) : (
          <div className="cg-ben-overview-grid">
            {overviewRows.map(([label, val]) => (
              <div key={label} className="cg-ben-overview-row">
                <span>{label}</span>
                <strong>{val.toLocaleString("en-IN")}</strong>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Beneficiary Details */}
      <section className="cg-ben-side-card">
        <div className="cg-ben-side-head">
          <h2>Beneficiary Details</h2>
          {selected && (
            <a className="cg-ben-text-link" href={"/admin/beneficiaries/" + selected.ref}>
              Full View
            </a>
          )}
        </div>
        {detailLoading ? (
          <div style={{ display: "grid", gap: 8 }}>
            <div className="cg-ben-skeleton" style={{ height: 18, width: "65%" }} />
            <div className="cg-ben-skeleton" style={{ height: 14, width: "90%" }} />
            <div className="cg-ben-skeleton" style={{ height: 14, width: "80%" }} />
          </div>
        ) : !selected ? (
          <p className="cg-ben-side-empty">Select a beneficiary to see their record.</p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            <div>
              <span className="cg-ben-ref-code">{selected.reference}</span>
              <div style={{ fontWeight: 700, fontSize: 14, color: "#0f172a", marginTop: 2 }}>
                {selected.name}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                <span className={`cg-ben-badge cg-ben-badge-${statusTone(selected.verification)}`}>
                  {nice(selected.verification)}
                </span>
                <span className={`cg-ben-badge cg-ben-badge-${statusTone(selected.lifecycle)}`}>
                  {nice(selected.lifecycle)}
                </span>
              </div>
            </div>

            <div className="cg-ben-overview-grid">
              <div className="cg-ben-overview-row">
                <span>Type</span>
                <strong>{selected.beneficiaryType}</strong>
              </div>
              <div className="cg-ben-overview-row">
                <span>Category</span>
                <strong>{selected.beneficiaryCategory ?? "—"}</strong>
              </div>
              <div className="cg-ben-overview-row">
                <span>Location</span>
                <strong>
                  {[selected.districtName, selected.stateName].filter(Boolean).join(", ") || "—"}
                </strong>
              </div>
              <div className="cg-ben-overview-row">
                <span>Consent</span>
                <strong>{selected.consentRevoked ? "Withdrawn" : nice(selected.consentKind)}</strong>
              </div>
              {!selected.consentRevoked && (
                <div className="cg-ben-overview-row">
                  <span>Contact</span>
                  <strong>{selected.contactMobile ?? "Not recorded"}</strong>
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <a
                className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
                href={"/admin/beneficiaries/" + selected.ref}
                style={{ flex: 1 }}
              >
                Open Profile
              </a>
              {canManage && !selected.consentRevoked && selected.lifecycle === "ACTIVE" && (
                <button
                  type="button"
                  className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                  onClick={onEditSelected}
                >
                  Edit
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 3. Verification & Approval */}
      <section className="cg-ben-side-card">
        <div className="cg-ben-side-head">
          <h2>Verification &amp; Approval</h2>
        </div>
        {detailLoading ? (
          <div style={{ display: "grid", gap: 8 }}>
            <div className="cg-ben-skeleton" style={{ height: 16, width: "55%" }} />
            <div className="cg-ben-skeleton" style={{ height: 32, width: "100%" }} />
          </div>
        ) : !selected ? (
          <p className="cg-ben-side-empty">No record selected.</p>
        ) : !review ? (
          <div style={{ display: "grid", gap: 8, fontSize: 12.5, color: "#475569" }}>
            <p style={{ margin: 0 }}>Independent verification unavailable.</p>
            <button
              type="button"
              className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
              onClick={onRefreshSelected}
            >
              Refresh details
            </button>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 9, fontSize: 12.5 }}>
            <div className="cg-ben-overview-row">
              <span>Case</span>
              <strong>{review.caseNumber ?? "Not submitted"}</strong>
            </div>
            <div className="cg-ben-overview-row">
              <span>Status</span>
              <span className={`cg-ben-badge cg-ben-badge-${statusTone(review.status)}`}>
                {nice(review.status)}
              </span>
            </div>

            {canSubmitVerification &&
              !selected.consentRevoked &&
              selected.lifecycle === "ACTIVE" &&
              ["DRAFT", "RETURNED", "REJECTED"].includes(selected.verification) && (
                <button
                  type="button"
                  className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
                  disabled={verificationBusy}
                  onClick={onSubmitVerification}
                >
                  {verificationBusy ? "Submitting…" : "Submit for verification"}
                </button>
              )}

            {canReviewVerification && review.canReview && review.caseRef && (
              <div style={{ display: "grid", gap: 8, paddingTop: 6, borderTop: "1px solid #f1f5f9" }}>
                <label className="cg-ben-field">
                  <span className="cg-ben-field-label">Decision</span>
                  <select
                    className="cg-ben-select"
                    value={reviewAction}
                    onChange={(e) => onReviewActionChange(e.target.value)}
                  >
                    {["APPROVE", "RETURN", "REJECT"].map((x) => (
                      <option key={x} value={x}>
                        {nice(x)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="cg-ben-field">
                  <span className="cg-ben-field-label">Remarks</span>
                  <textarea
                    className="cg-ben-textarea"
                    rows={2}
                    maxLength={500}
                    value={reviewRemarks}
                    onChange={(e) => onReviewRemarksChange(e.target.value)}
                  />
                </label>
                <label className="cg-ben-field">
                  <span className="cg-ben-field-label">Current password</span>
                  <input
                    type="password"
                    autoComplete="off"
                    className="cg-ben-input"
                    value={reviewPassword}
                    onChange={(e) => onReviewPasswordChange(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
                  disabled={
                    verificationBusy ||
                    reviewPassword.length < 8 ||
                    (reviewAction !== "APPROVE" && reviewRemarks.trim().length < 3)
                  }
                  onClick={onDecideVerification}
                >
                  Confirm independent decision
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. Beneficiaries by Project */}
      <section className="cg-ben-side-card">
        <div className="cg-ben-side-head">
          <h2>Beneficiaries by Project</h2>
          {(canViewAssistance || canExportReports) && (
            <button
              type="button"
              className="cg-ben-text-link"
              aria-expanded={reportsExpanded}
              onClick={() => setReportsExpanded((v) => !v)}
            >
              {reportsExpanded ? "Hide Reports" : "View All"}
            </button>
          )}
        </div>

        {breakdown.length === 0 ? (
          <p className="cg-ben-side-empty">No beneficiaries assigned to a project yet.</p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {breakdown.map((item) => {
              const pct = Math.max(6, Math.round((item.beneficiaries / maxProjectCount) * 100));
              const label = `${item.projectCode} — ${item.projectName}`;
              return (
                <div key={item.projectRef} className="cg-ben-project-row">
                  <div className="cg-ben-project-row-top">
                    <button
                      type="button"
                      className="cg-ben-project-row-btn"
                      title={`Filter by ${label}`}
                      onClick={() => onFilterByProject(item.projectRef, label)}
                    >
                      {item.projectName}
                    </button>
                    <strong style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
                      {item.beneficiaries}
                    </strong>
                  </div>
                  <div className="cg-ben-project-bar-track" aria-hidden="true">
                    <div className="cg-ben-project-bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {(canViewAssistance || canExportReports) && reportsExpanded && (
          <div style={{ paddingTop: 8, borderTop: "1px solid #f1f5f9" }}>
            <BeneficiaryReportPanel
              key={JSON.stringify(reportFilterParams)}
              filters={reportFilterParams}
              canView={canViewAssistance}
              canExport={canExportReports}
              onProject={onFilterByProject}
            />
          </div>
        )}
      </section>
    </aside>
  );
}
