"use client";

import {
  Activity,
  AlertCircle,
  ExternalLink,
  FileText,
  GitBranch,
  History,
  Info,
  Receipt,
  Wallet,
} from "lucide-react";
import type {
  CG05ProjectDetail,
  CG05ProjectFinance,
} from "@careganga/api-contracts";
import {
  formatMoney,
  formatRelativeTime,
  niceLabel,
  STATUS_META,
} from "./projects-types";

export function computeBudgetMath(finance: CG05ProjectFinance | undefined): {
  linkedApproved: boolean;
  ceilingMinor: string | null;
  allocatedMinor: string | null;
  utilizedMinor: string | null;
  remainingMinor: string | null;
  utilizedPct: number;
  remainingPct: number;
} {
  if (!finance || finance.status !== "LINKED" || !finance.approved) {
    return {
      linkedApproved: false,
      ceilingMinor: null,
      allocatedMinor: null,
      utilizedMinor: null,
      remainingMinor: null,
      utilizedPct: 0,
      remainingPct: 0,
    };
  }
  try {
    const ceiling = BigInt(finance.ceilingMinor ?? "0");
    const allocated = BigInt(finance.allocatedMinor ?? "0");
    const utilized = BigInt(finance.utilizedMinor ?? "0");
    const remaining = ceiling > utilized ? ceiling - utilized : 0n;
    const utilizedPct =
      ceiling > 0n ? Math.min(100, Number((utilized * 100n) / ceiling)) : 0;
    const remainingPct = ceiling > 0n ? Math.max(0, 100 - utilizedPct) : 0;
    return {
      linkedApproved: true,
      ceilingMinor: ceiling.toString(),
      allocatedMinor: allocated.toString(),
      utilizedMinor: utilized.toString(),
      remainingMinor: remaining.toString(),
      utilizedPct,
      remainingPct,
    };
  } catch {
    return {
      linkedApproved: false,
      ceilingMinor: null,
      allocatedMinor: null,
      utilizedMinor: null,
      remainingMinor: null,
      utilizedPct: 0,
      remainingPct: 0,
    };
  }
}

export function financeStatusText(finance: CG05ProjectFinance | undefined): string {
  if (!finance || finance.status === "UNAVAILABLE") {
    return "Finance unavailable";
  }
  if (finance.status === "RESTRICTED") return "Access restricted";
  if (finance.status === "NOT_LINKED") return "Not linked";
  if (!finance.approved) return "Approval pending";
  return "Linked & approved";
}

function voucherTone(status: string): string {
  if (["POSTED", "APPROVED", "PAID", "VERIFIED"].includes(status)) {
    return "cg-pd-badge-green";
  }
  if (["SUBMITTED", "IN_REVIEW", "PENDING"].includes(status)) {
    return "cg-pd-badge-amber";
  }
  if (["REJECTED", "CANCELLED"].includes(status)) {
    return "cg-pd-badge-red";
  }
  return "cg-pd-badge-slate";
}

/* ==========================================================================
   BUDGET & FINANCE TAB (Preserves CG-09 read-only rules)
   ========================================================================== */

export function ProjectBudgetFinanceTab({
  plannedBudgetMinor,
  finance,
}: {
  plannedBudgetMinor: string | null | undefined;
  finance: CG05ProjectFinance | undefined;
}) {
  const math = computeBudgetMath(finance);

  return (
    <div className="cg-pd-stack">
      <section id="cg05-finance" className="cg-proj-card cg-pd-card">
        <div className="cg-pd-card-head">
          <div className="cg-pd-card-title-group">
            <span className="cg-pd-card-icon" aria-hidden="true">
              <Wallet size={17} />
            </span>
            <div>
              <h3>Budget &amp; Financial Report</h3>
              <p className="cg-pd-card-sub">
                Read-only CG-09 financial view · actual budget records and
                vouchers, separate from project planning estimates.
              </p>
            </div>
          </div>

          <div className="cg-pd-card-actions">
            <a
              href="/admin/finance/budgets"
              className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
              style={{ textDecoration: "none" }}
            >
              <span>Open Budgets</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <a
              href="/admin/finance/vouchers"
              className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
              style={{ textDecoration: "none" }}
            >
              <span>Open Vouchers</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Summary Metric Tiles */}
        <div className="cg-pd-finance-grid">
          <div className="cg-pd-finance-tile is-slate">
            <small>Planned Budget Estimate</small>
            <strong>{formatMoney(plannedBudgetMinor)}</strong>
            <span>Non-accounting planning estimate</span>
          </div>
          <div className="cg-pd-finance-tile is-blue">
            <small>Approved Ceiling (CG-09)</small>
            <strong>
              {math.linkedApproved ? formatMoney(math.ceilingMinor) : "—"}
            </strong>
            <span>
              {math.linkedApproved
                ? `Allocated: ${formatMoney(math.allocatedMinor)}`
                : financeStatusText(finance)}
            </span>
          </div>
          <div className="cg-pd-finance-tile is-amber">
            <small>Utilised Budget</small>
            <strong>
              {math.linkedApproved ? formatMoney(math.utilizedMinor) : "—"}
            </strong>
            <span>
              {math.linkedApproved
                ? `${math.utilizedPct}% of approved ceiling`
                : financeStatusText(finance)}
            </span>
          </div>
          <div className="cg-pd-finance-tile is-green">
            <small>Remaining Budget</small>
            <strong>
              {math.linkedApproved ? formatMoney(math.remainingMinor) : "—"}
            </strong>
            <span>
              {math.linkedApproved
                ? `${math.remainingPct}% remaining`
                : financeStatusText(finance)}
            </span>
          </div>
        </div>

        {/* Honest CG-09 Status Callout */}
        {!finance || finance.status === "UNAVAILABLE" ? (
          <div className="cg-proj-alert-box is-warning">
            <AlertCircle size={15} aria-hidden="true" />
            <span>Verified finance budget data is currently unavailable.</span>
          </div>
        ) : finance.status === "RESTRICTED" ? (
          <div className="cg-proj-alert-box is-warning">
            <Info size={15} aria-hidden="true" />
            <span>
              Finance budget access is restricted for your current role.
            </span>
          </div>
        ) : finance.status === "NOT_LINKED" ? (
          <div className="cg-pd-info-box">
            <Info size={15} aria-hidden="true" />
            <span>
              No finance budget is linked to this project yet.{" "}
              <a href="/admin/finance/budgets" className="cg-proj-inline-link">
                Link in Finance Budgets
              </a>
            </span>
          </div>
        ) : !finance.approved ? (
          <div className="cg-pd-info-box">
            <Info size={15} aria-hidden="true" />
            <span>
              Finance budget is linked; approval is currently pending or
              unavailable.
            </span>
          </div>
        ) : (
          <small className="cg-pd-muted-sm">
            Actual CG-09 budget records, not payment totals.
          </small>
        )}

        {/* Linked Budgets Table */}
        {finance?.status === "LINKED" &&
          finance.budgets &&
          finance.budgets.length > 0 && (
            <div className="cg-pd-subsection">
              <h4 className="cg-pd-subtable-heading">
                Linked Budgets ({finance.budgets.length})
              </h4>
              <div className="cg-proj-table-wrap cg-pd-desktop-table">
                <table className="cg-proj-table">
                  <thead>
                    <tr>
                      <th>Budget Category</th>
                      <th>Period</th>
                      <th>Ceiling (₹)</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {finance.budgets.map((b) => (
                      <tr key={b.ref}>
                        <td>
                          <strong>{b.category}</strong>
                        </td>
                        <td className="cg-proj-date-val">
                          {b.periodStart} – {b.periodEnd}
                        </td>
                        <td className="cg-proj-budget-val">
                          {formatMoney(b.ceilingMinor)}
                        </td>
                        <td>
                          <span
                            className={`cg-proj-status-badge ${voucherTone(
                              b.status
                            )}`}
                          >
                            {niceLabel(b.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="cg-pd-mobile-cards">
                {finance.budgets.map((b) => (
                  <article key={b.ref} className="cg-pd-mobile-entity-card">
                    <div className="cg-pd-mobile-entity-top">
                      <strong>{b.category}</strong>
                      <span
                        className={`cg-proj-status-badge ${voucherTone(b.status)}`}
                      >
                        {niceLabel(b.status)}
                      </span>
                    </div>
                    <div className="cg-pd-mobile-kv">
                      <span>
                        <small>Ceiling</small>
                        {formatMoney(b.ceilingMinor)}
                      </span>
                      <span>
                        <small>Period</small>
                        {b.periodStart} – {b.periodEnd}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}

        {/* Financial Transactions / Vouchers Table */}
        {finance?.status === "LINKED" && (
          <div className="cg-pd-subsection">
            <h4 className="cg-pd-subtable-heading">
              Financial Transactions / Vouchers{" "}
              {Array.isArray(finance.vouchers)
                ? `(${finance.vouchers.length})`
                : ""}
            </h4>
            {finance.vouchers === null ? (
              <div className="cg-pd-info-box">
                <Info size={15} aria-hidden="true" />
                <span>
                  Financial voucher transactions require voucher view
                  permission.
                </span>
              </div>
            ) : !finance.vouchers || finance.vouchers.length === 0 ? (
              <div className="cg-pd-empty-inline">
                <Receipt size={20} aria-hidden="true" />
                <span>No expense vouchers linked to this project yet.</span>
              </div>
            ) : (
              <>
                <div className="cg-proj-table-wrap cg-pd-desktop-table">
                  <table className="cg-proj-table">
                    <thead>
                      <tr>
                        <th>Voucher Reference</th>
                        <th>Date</th>
                        <th>Description / Payee</th>
                        <th>Amount (₹)</th>
                        <th>Type / Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {finance.vouchers.map((v) => (
                        <tr key={v.ref}>
                          <td>
                            <span className="cg-proj-code-chip">
                              {v.voucherNumber}
                            </span>
                          </td>
                          <td className="cg-proj-date-val">{v.postingDate}</td>
                          <td>
                            <div className="cg-proj-name-cell">
                              <strong style={{ fontSize: 12.5 }}>
                                {v.purpose || v.payeeName}
                              </strong>
                              {v.purpose && (
                                <small className="cg-proj-muted-text">
                                  Payee: {v.payeeName}
                                </small>
                              )}
                            </div>
                          </td>
                          <td className="cg-proj-budget-val">
                            {formatMoney(v.amountMinor)}
                          </td>
                          <td>
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                              <span className="cg-pd-muted-sm">
                                {niceLabel(v.voucherType)}
                              </span>
                              <span
                                className={`cg-proj-status-badge ${voucherTone(
                                  v.status
                                )}`}
                              >
                                {niceLabel(v.status)}
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="cg-pd-mobile-cards">
                  {finance.vouchers.map((v) => (
                    <article key={v.ref} className="cg-pd-mobile-entity-card">
                      <div className="cg-pd-mobile-entity-top">
                        <span className="cg-proj-code-chip">
                          {v.voucherNumber}
                        </span>
                        <span
                          className={`cg-proj-status-badge ${voucherTone(
                            v.status
                          )}`}
                        >
                          {niceLabel(v.status)}
                        </span>
                      </div>
                      <strong style={{ fontSize: 13 }}>
                        {v.purpose || v.payeeName}
                      </strong>
                      <div className="cg-pd-mobile-kv">
                        <span>
                          <small>Amount</small>
                          {formatMoney(v.amountMinor)}
                        </span>
                        <span>
                          <small>Date</small>
                          {v.postingDate}
                        </span>
                        <span>
                          <small>Type</small>
                          {niceLabel(v.voucherType)}
                        </span>
                        <span>
                          <small>Payee</small>
                          {v.payeeName}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/* ==========================================================================
   ACTIVITY LOG TAB (Audit Events + Branch History)
   ========================================================================== */

export function ProjectActivityLogTab({ detail }: { detail: CG05ProjectDetail }) {
  return (
    <div className="cg-pd-stack">
      <section id="cg05-activity" className="cg-proj-card cg-pd-card">
        <div className="cg-pd-card-head">
          <div className="cg-pd-card-title-group">
            <span className="cg-pd-card-icon" aria-hidden="true">
              <History size={17} />
            </span>
            <div>
              <h3>Activity Log ({detail.history.length})</h3>
              <p className="cg-pd-card-sub">
                Immutable audit trail of project updates, status transitions,
                and branch transfers.
              </p>
            </div>
          </div>
        </div>

        {detail.history.length === 0 ? (
          <div className="cg-pd-empty-inline">
            <Activity size={20} aria-hidden="true" />
            <span>No audit events recorded yet.</span>
          </div>
        ) : (
          <>
            <div className="cg-proj-table-wrap cg-pd-desktop-table">
              <table className="cg-proj-table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Performed By</th>
                    <th>Date / Time</th>
                    <th>Reference</th>
                    <th>Event Details</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.history.map((h, i) => {
                    const meta = STATUS_META[h.status] ?? STATUS_META.DRAFT;
                    return (
                      <tr key={`${h.at}:${i}`}>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <strong>{niceLabel(h.action)}</strong>
                            <span
                              className="cg-proj-status-badge"
                              style={{
                                color: meta.color,
                                backgroundColor: meta.bg,
                                borderColor: meta.border,
                              }}
                            >
                              {h.priorStatus
                                ? `${niceLabel(h.priorStatus)} → ${meta.label}`
                                : meta.label}
                            </span>
                          </div>
                        </td>
                        <td>{h.actor}</td>
                        <td className="cg-proj-date-val">
                          {new Date(h.at).toLocaleString("en-IN")}
                        </td>
                        <td>
                          <span className="cg-proj-code-chip">
                            {detail.code}
                          </span>
                        </td>
                        <td>{h.reason || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="cg-pd-mobile-cards">
              {detail.history.map((h, i) => {
                const meta = STATUS_META[h.status] ?? STATUS_META.DRAFT;
                return (
                  <article key={`${h.at}:${i}`} className="cg-pd-mobile-entity-card">
                    <div className="cg-pd-mobile-entity-top">
                      <strong>{niceLabel(h.action)}</strong>
                      <span
                        className="cg-proj-status-badge"
                        style={{
                          color: meta.color,
                          backgroundColor: meta.bg,
                          borderColor: meta.border,
                        }}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <div className="cg-pd-mobile-kv">
                      <span>
                        <small>Performed By</small>
                        {h.actor}
                      </span>
                      <span>
                        <small>When</small>
                        {formatRelativeTime(h.at)}
                      </span>
                    </div>
                    {h.reason && (
                      <p style={{ margin: 0, fontSize: 12, color: "#334155" }}>
                        {h.reason}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>

      <section className="cg-proj-card cg-pd-card">
        <div className="cg-pd-card-head">
          <div className="cg-pd-card-title-group">
            <span className="cg-pd-card-icon" aria-hidden="true">
              <GitBranch size={17} />
            </span>
            <div>
              <h3>Branch History ({detail.branchHistory.length})</h3>
              <p className="cg-pd-card-sub">
                Historical operating branch ownership across project revisions.
              </p>
            </div>
          </div>
        </div>

        {detail.branchHistory.length === 0 ? (
          <div className="cg-pd-empty-inline">
            <GitBranch size={20} aria-hidden="true" />
            <span>No branch history entries recorded.</span>
          </div>
        ) : (
          <>
            <div className="cg-proj-table-wrap cg-pd-desktop-table">
              <table className="cg-proj-table">
                <thead>
                  <tr>
                    <th>Operating Branch</th>
                    <th>Valid From</th>
                    <th>Valid To</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.branchHistory.map((h) => (
                    <tr key={h.validFrom}>
                      <td>
                        <strong>{h.branch}</strong>
                      </td>
                      <td className="cg-proj-date-val">
                        {new Date(h.validFrom).toLocaleString("en-IN")}
                      </td>
                      <td className="cg-proj-date-val">
                        {h.validTo ? (
                          new Date(h.validTo).toLocaleString("en-IN")
                        ) : (
                          <span className="cg-proj-status-badge cg-pd-badge-green">
                            Current
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="cg-pd-mobile-cards">
              {detail.branchHistory.map((h) => (
                <article key={h.validFrom} className="cg-pd-mobile-entity-card">
                  <div className="cg-pd-mobile-entity-top">
                    <strong>{h.branch}</strong>
                    {!h.validTo ? (
                      <span className="cg-proj-status-badge cg-pd-badge-green">
                        Current
                      </span>
                    ) : (
                      <span className="cg-proj-status-badge cg-pd-badge-slate">
                        Previous
                      </span>
                    )}
                  </div>
                  <div className="cg-pd-mobile-kv">
                    <span>
                      <small>Valid From</small>
                      {new Date(h.validFrom).toLocaleString("en-IN")}
                    </span>
                    <span>
                      <small>Valid To</small>
                      {h.validTo
                        ? new Date(h.validTo).toLocaleString("en-IN")
                        : "Ongoing"}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/* ==========================================================================
   DOCUMENTS OVERVIEW MINI-CARD (for Overview Tab Row 3)
   ========================================================================== */

export function OverviewDocumentsSummaryCard({
  docFiles,
  coverCount,
  loading,
  error,
  canReadCover,
  canUpload,
  version,
  onUploadClick,
  onViewAll,
}: {
  docFiles: { fileRef: string; mime: string; size: string; createdAt: string }[];
  coverCount: number;
  loading: boolean;
  error: string;
  canReadCover: boolean;
  canUpload: boolean;
  version: number;
  onUploadClick: () => void;
  onViewAll: () => void;
}) {
  return (
    <section id="cg05-project-cover" className="cg-proj-card cg-pd-card">
      <div className="cg-pd-card-head">
        <div className="cg-pd-card-title-group">
          <span className="cg-pd-card-icon" aria-hidden="true">
            <FileText size={16} />
          </span>
          <div>
            <h3>Documents ({canReadCover ? docFiles.length : "—"})</h3>
            <p className="cg-pd-card-sub">
              Rev v{version} ·{" "}
              {canReadCover ? `${coverCount} verified cover` : "Access restricted"}
            </p>
          </div>
        </div>
        <div className="cg-pd-card-actions">
          {canReadCover && canUpload && (
            <button
              type="button"
              className="cg-proj-btn cg-proj-btn-indigo cg-proj-btn-sm"
              onClick={onUploadClick}
            >
              Upload Document
            </button>
          )}
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
            onClick={onViewAll}
          >
            View All
          </button>
        </div>
      </div>

      {!canReadCover ? (
        <div className="cg-pd-empty-inline">
          <Info size={18} aria-hidden="true" />
          <span>Document access is restricted for your current role.</span>
        </div>
      ) : loading ? (
        <div
          className="cg-pd-ben-skeleton"
          role="status"
          aria-label="Checking verified documents"
          aria-busy="true"
        >
          {Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="cg-pd-ben-skel-row">
              <div className="cg-proj-skeleton" style={{ width: "42%", height: 14, borderRadius: 6 }} />
              <div className="cg-proj-skeleton" style={{ width: "24%", height: 14, borderRadius: 6 }} />
              <div className="cg-proj-skeleton" style={{ width: "18%", height: 14, borderRadius: 6 }} />
            </div>
          ))}
        </div>
      ) : error ? (
        <p className="cg-proj-field-error" role="alert">
          {error}
        </p>
      ) : docFiles.length === 0 ? (
        <div className="cg-pd-empty-inline">
          <FileText size={20} aria-hidden="true" />
          <span>No documents uploaded yet for revision v{version}.</span>
        </div>
      ) : (
        <>
          <div className="cg-proj-table-wrap cg-pd-desktop-table">
            <table className="cg-proj-table">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Type</th>
                  <th>Size</th>
                  <th>Uploaded</th>
                </tr>
              </thead>
              <tbody>
                {docFiles.slice(0, 4).map((f, idx) => (
                  <tr key={f.fileRef}>
                    <td>
                      <strong>Document #{docFiles.length - idx}</strong>
                    </td>
                    <td>{f.mime}</td>
                    <td>{(Number(f.size) / 1024).toFixed(1)} KB</td>
                    <td className="cg-proj-date-val">
                      {new Date(f.createdAt).toLocaleDateString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="cg-pd-mobile-cards">
            {docFiles.slice(0, 4).map((f, idx) => (
              <article key={f.fileRef} className="cg-pd-mobile-entity-card">
                <div className="cg-pd-mobile-entity-top">
                  <strong>Document #{docFiles.length - idx}</strong>
                  <span className="cg-pd-kind-pill">{f.mime}</span>
                </div>
                <div className="cg-pd-mobile-kv">
                  <span>
                    <small>Size</small>
                    {(Number(f.size) / 1024).toFixed(1)} KB
                  </span>
                  <span>
                    <small>Uploaded</small>
                    {new Date(f.createdAt).toLocaleDateString("en-IN")}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
