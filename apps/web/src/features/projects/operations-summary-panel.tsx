"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  BarChart3,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FolderKanban,
  History,
  Info,
  Landmark,
  Loader2,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  CheckSquare,
  type LucideIcon,
} from "lucide-react";
import type {
  CG05OperationsExport,
  CG05OperationsSummary,
} from "@careganga/api-contracts";
import "./operations-summary.css";
import { OperationsSummarySkeletons } from "./operations-summary-skeletons";

const money = (v: string | null) =>
  v === null
    ? "Not available"
    : "₹" +
      (Number(v) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });

type SourceVisual = {
  icon: LucideIcon;
  accent: string;
  softBg: string;
  borderTint: string;
};

const SOURCE_VISUALS: Record<string, SourceVisual> = {
  Projects: {
    icon: FolderKanban,
    accent: "#5035EF",
    softBg: "#EEF2FF",
    borderTint: "#C7D2FE",
  },
  Tasks: {
    icon: CheckSquare,
    accent: "#1E53DC",
    softBg: "#EFF6FF",
    borderTint: "#BFDBFE",
  },
  Activities: {
    icon: CalendarRange,
    accent: "#059669",
    softBg: "#ECFDF5",
    borderTint: "#A7F3D0",
  },
  "Field visits": {
    icon: MapPin,
    accent: "#D97706",
    softBg: "#FFFBEB",
    borderTint: "#FDE68A",
  },
};

const FALLBACK_VISUAL: SourceVisual = {
  icon: BarChart3,
  accent: "#475569",
  softBg: "#F1F5F9",
  borderTint: "#CBD5E1",
};

function getMetricDotColor(label: string): string {
  const normalized = label.trim().toLowerCase();
  if (normalized === "active" || normalized === "completed") return "#16A34A";
  if (
    normalized === "ongoing" ||
    normalized === "in progress" ||
    normalized.startsWith("in progress")
  ) {
    return "#2563EB";
  }
  if (normalized === "upcoming" || normalized === "planned or draft") {
    return "#6366F1";
  }
  if (
    normalized === "on hold" ||
    normalized === "pending approval" ||
    normalized === "pending proof"
  ) {
    return "#D97706";
  }
  if (normalized === "returned") return "#EA580C";
  if (
    normalized === "overdue" ||
    normalized === "rejected" ||
    normalized === "cancelled"
  ) {
    return "#DC2626";
  }
  return "#94A3B8";
}

function getEventStatusColors(status: string): {
  color: string;
  bg: string;
  border: string;
} {
  const key = status.trim().toUpperCase();
  if (key === "ACTIVE" || key === "COMPLETED" || key === "APPROVED") {
    return { color: "#047857", bg: "#ECFDF5", border: "#A7F3D0" };
  }
  if (
    key === "IN_PROGRESS" ||
    key === "ONGOING" ||
    key === "PLANNED" ||
    key === "SCHEDULED" ||
    key === "ASSIGNED"
  ) {
    return { color: "#1D4ED8", bg: "#EFF6FF", border: "#BFDBFE" };
  }
  if (
    key === "ON_HOLD" ||
    key === "PENDING_APPROVAL" ||
    key === "PENDING_PROOF" ||
    key === "PENDING"
  ) {
    return { color: "#B45309", bg: "#FFFBEB", border: "#FDE68A" };
  }
  if (key === "RETURNED") {
    return { color: "#9A3412", bg: "#FFEDD5", border: "#FED7AA" };
  }
  if (key === "REJECTED" || key === "CANCELLED") {
    return { color: "#B91C1C", bg: "#FEF2F2", border: "#FECACA" };
  }
  return { color: "#475569", bg: "#F1F5F9", border: "#CBD5E1" };
}

function getFinanceStatusBadge(
  finance: NonNullable<CG05OperationsSummary["finance"]>
): { label: string; toneClass: string } {
  if (finance.status === "LINKED" && finance.approved) {
    return { label: "Linked & Approved", toneClass: "is-success" };
  }
  if (finance.status === "LINKED") {
    return { label: "Approval pending", toneClass: "is-warning" };
  }
  if (finance.status === "RESTRICTED") {
    return { label: "Restricted", toneClass: "is-danger" };
  }
  if (finance.status === "NOT_LINKED") {
    return { label: "Not linked", toneClass: "is-neutral" };
  }
  return { label: "Unavailable", toneClass: "is-neutral" };
}

export function OperationsSummaryPanel({
  canExport,
  dedicated = false,
}: {
  canExport: boolean;
  dedicated?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const [scope, setScope] = useState<"MINE" | "PERMITTED">("PERMITTED");
  const [data, setData] = useState<CG05OperationsSummary | null>(null);
  const [loading, setLoading] = useState(dedicated);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expanded, setExpanded] = useState(dedicated);
  const [busy, setBusy] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const seq = useRef(0);

  useEffect(() => {
    if (!expanded) return;
    const id = ++seq.current;
    const c = new AbortController();
    setData(null);
    setLoading(true);
    setError("");
    setNotice("");
    void fetch("/api/operations/summary?scope=" + scope, {
      cache: "no-store",
      signal: c.signal,
    })
      .then(async (r) => {
        const v = await r.json();
        if (!r.ok) throw Error(v.message || "Unavailable.");
        if (id === seq.current) setData(v);
      })
      .catch((e) => {
        if (id === seq.current && !c.signal.aborted) {
          setError(e.message || "Unavailable.");
        }
      })
      .finally(() => {
        if (id === seq.current && !c.signal.aborted) setLoading(false);
      });
    return () => {
      seq.current++;
      c.abort();
    };
  }, [expanded, scope, epoch]);

  async function exportCsv() {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await fetch("/api/operations/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope }),
        cache: "no-store",
      });
      const v = (await r.json()) as CG05OperationsExport & { message?: string };
      if (!r.ok) throw Error(v.message || "Export unavailable.");
      const url = URL.createObjectURL(
        new Blob([v.csv], { type: "text/csv;charset=utf-8" })
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "careganga-operational-summary.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(
        "Audited export generated (" +
          v.rows +
          " metrics)." +
          (v.restricted.length
            ? " Excluded by export permission: " +
              v.restricted.join(", ") +
              "."
            : "")
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.section
      className="cg-osum-root cg-osum-panel"
      aria-label="Operational summary"
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: reduceMotion ? 0 : 0.04, ease: [0.22, 1, 0.36, 1] }}
    >
      {loading && expanded && (
        <div
          className="cg-osum-refresh-bar"
          aria-hidden="true"
        />
      )}

      <div className="cg-osum-panel-header">
        <div className="cg-osum-panel-heading">
          <div className="cg-osum-panel-title-row">
            <h2>Operational summary</h2>
            <span className="cg-osum-scope-pill">
              {scope === "MINE" ? "My work" : "Permitted work"}
            </span>
          </div>
          <p>
            Current permitted work across projects, tasks, activities and field
            visits.
          </p>
        </div>

        <div className="cg-osum-controls">
          {!dedicated && (
            <button
              type="button"
              className="cg-osum-btn cg-osum-btn-secondary"
              onClick={() => {
                setExpanded((v) => !v);
                if (expanded) setData(null);
              }}
              aria-expanded={expanded}
            >
              {expanded ? (
                <>
                  <ChevronUp size={15} aria-hidden="true" />
                  <span>Hide summary</span>
                </>
              ) : (
                <>
                  <ChevronDown size={15} aria-hidden="true" />
                  <span>View summary</span>
                </>
              )}
            </button>
          )}

          {expanded && (
            <>
              <label className="cg-osum-scope-field">
                <span className="cg-osum-scope-label">Scope</span>
                <span className="cg-osum-select-wrap">
                  <select
                    className="cg-osum-select"
                    value={scope}
                    onChange={(e) => setScope(e.target.value as typeof scope)}
                    disabled={loading || busy}
                  >
                    <option value="PERMITTED">Permitted work</option>
                    <option value="MINE">My work</option>
                  </select>
                  <ChevronDown
                    size={15}
                    className="cg-osum-select-chevron"
                    aria-hidden="true"
                  />
                </span>
              </label>

              <div className="cg-osum-btn-group">
                <button
                  type="button"
                  className="cg-osum-btn cg-osum-btn-secondary"
                  onClick={() => setEpoch((v) => v + 1)}
                  disabled={loading || busy}
                  aria-busy={loading}
                >
                  <RefreshCw
                    size={14}
                    className={loading ? "cg-osum-spin" : undefined}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </button>

                {canExport && (
                  <button
                    type="button"
                    className="cg-osum-btn cg-osum-btn-primary"
                    onClick={() => void exportCsv()}
                    disabled={loading || busy || !data}
                    aria-busy={busy}
                  >
                    {busy ? (
                      <>
                        <Loader2
                          size={14}
                          className="cg-osum-spin"
                          aria-hidden="true"
                        />
                        <span>Preparing…</span>
                      </>
                    ) : (
                      <>
                        <Download size={14} aria-hidden="true" />
                        <span>Export summary</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {expanded && (
        <>
          <AnimatePresence initial={false}>
            {error && (
              <motion.div
                key="osum-error"
                className="cg-osum-alert is-error"
                role="alert"
                initial={reduceMotion ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                <div className="cg-osum-alert-body">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  className="cg-osum-btn cg-osum-btn-secondary cg-osum-btn-sm"
                  onClick={() => setEpoch((v) => v + 1)}
                  disabled={loading || busy}
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </motion.div>
            )}

            {notice && (
              <motion.div
                key="osum-notice"
                className="cg-osum-alert is-success"
                role="status"
                initial={reduceMotion ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                <div className="cg-osum-alert-body">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>{notice}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {loading && (
            <>
              <div className="cg-osum-loading-status" role="status">
                <Loader2
                  size={15}
                  className="cg-osum-spin"
                  aria-hidden="true"
                />
                <span>Loading current source records…</span>
              </div>
              <OperationsSummarySkeletons />
            </>
          )}

          {!loading && data && (
            <>
              <div className="cg-osum-snapshot-bar">
                <div className="cg-osum-snapshot-main">
                  <Clock size={15} aria-hidden="true" />
                  <span>
                    Snapshot:{" "}
                    <strong>
                      {new Date(data.asOf).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}{" "}
                      IST
                    </strong>
                    . Each metric is scoped to current permissions.
                  </span>
                </div>
              </div>

              {data.restricted.length > 0 && (
                <div className="cg-osum-alert is-warning" role="status">
                  <div className="cg-osum-alert-body">
                    <Lock size={15} aria-hidden="true" />
                    <span>
                      Restricted sources: {data.restricted.join(", ")}.
                    </span>
                  </div>
                </div>
              )}

              {/* 4 Metric Section Cards */}
              <div className="cg-osum-metrics-grid">
                {data.sections.map((s, idx) => {
                  const visual = SOURCE_VISUALS[s.source] ?? FALLBACK_VISUAL;
                  const CardIcon = visual.icon;
                  const totalMetric = s.metrics.find(
                    (m) => m.label === "Total"
                  );
                  const breakdownMetrics = s.metrics.filter(
                    (m) => m.label !== "Total"
                  );

                  return (
                    <motion.article
                      key={s.source}
                      className="cg-osum-metric-card"
                      style={
                        {
                          "--card-accent": visual.accent,
                          "--card-soft": visual.softBg,
                          "--card-tint-border": visual.borderTint,
                        } as CSSProperties
                      }
                      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.26,
                        delay: reduceMotion ? 0 : idx * 0.045,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      whileHover={reduceMotion ? undefined : { y: -2 }}
                    >
                      <div className="cg-osum-metric-card-head">
                        <div className="cg-osum-metric-title-wrap">
                          <span
                            className="cg-osum-metric-icon"
                            aria-hidden="true"
                          >
                            <CardIcon size={18} strokeWidth={2.1} />
                          </span>
                          <h3>{s.source}</h3>
                        </div>
                      </div>

                      {totalMetric && (
                        <div className="cg-osum-total-box">
                          <span className="cg-osum-total-label">
                            {totalMetric.label}
                          </span>
                          <strong className="cg-osum-total-value">
                            {totalMetric.value}
                          </strong>
                        </div>
                      )}

                      <ul className="cg-osum-metric-list">
                        {breakdownMetrics.map((m) => {
                          const isZero = m.value === 0 || m.value === "0";
                          return (
                            <li key={m.label} className="cg-osum-metric-row">
                              <span className="cg-osum-metric-label-wrap">
                                <span
                                  className="cg-osum-metric-dot"
                                  style={{
                                    backgroundColor: getMetricDotColor(m.label),
                                  }}
                                  aria-hidden="true"
                                />
                                <span className="cg-osum-metric-label">
                                  {m.label}
                                </span>
                              </span>
                              <strong
                                className={`cg-osum-metric-val${isZero ? " is-zero" : ""}`}
                              >
                                {m.value}
                              </strong>
                            </li>
                          );
                        })}
                      </ul>
                    </motion.article>
                  );
                })}
              </div>

              {/* Linked Finance Budget Section */}
              {data.finance && (() => {
                const badge = getFinanceStatusBadge(data.finance);
                const isApproved =
                  data.finance.status === "LINKED" && data.finance.approved;

                return (
                  <motion.section
                    className="cg-osum-finance-card"
                    aria-label="Linked finance budget"
                    initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.26,
                      delay: reduceMotion ? 0 : 0.14,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    <div className="cg-osum-section-head">
                      <div className="cg-osum-section-title-group">
                        <span
                          className="cg-osum-section-icon is-finance"
                          aria-hidden="true"
                        >
                          <Landmark size={18} strokeWidth={2.1} />
                        </span>
                        <div>
                          <h3>Linked finance budget</h3>
                          <p className="cg-osum-section-sub">
                            CG-09 project budget integration summary
                          </p>
                        </div>
                      </div>

                      <span className={`cg-osum-status-pill ${badge.toneClass}`}>
                        {badge.label}
                      </span>
                    </div>

                    {isApproved ? (
                      <>
                        <div className="cg-osum-finance-grid">
                          <div className="cg-osum-finance-tile">
                            <span className="cg-osum-finance-tile-label">
                              Approved ceiling
                            </span>
                            <strong className="cg-osum-finance-tile-value">
                              {money(data.finance.ceilingMinor)}
                            </strong>
                          </div>

                          <div className="cg-osum-finance-tile">
                            <span className="cg-osum-finance-tile-label">
                              Allocated
                            </span>
                            <strong className="cg-osum-finance-tile-value">
                              {money(data.finance.allocatedMinor)}
                            </strong>
                          </div>

                          <div className="cg-osum-finance-tile">
                            <span className="cg-osum-finance-tile-label">
                              Utilised
                            </span>
                            <strong className="cg-osum-finance-tile-value">
                              {money(data.finance.utilizedMinor)}
                            </strong>
                          </div>
                        </div>

                        <p className="cg-osum-finance-note">
                          <Info size={13} aria-hidden="true" />
                          <span>Not payment totals.</span>
                        </p>
                      </>
                    ) : (
                      <div className="cg-osum-finance-empty">
                        {data.finance.status === "RESTRICTED" ? (
                          <Lock size={16} aria-hidden="true" />
                        ) : data.finance.status === "LINKED" ? (
                          <Clock size={16} aria-hidden="true" />
                        ) : (
                          <Info size={16} aria-hidden="true" />
                        )}
                        <span>
                          Budget:{" "}
                          {data.finance.status === "LINKED"
                            ? "approval pending or unavailable"
                            : data.finance.status
                                .toLowerCase()
                                .replaceAll("_", " ")}
                          .
                        </span>
                      </div>
                    )}
                  </motion.section>
                );
              })()}

              {/* Recent Permitted Events Section */}
              <motion.section
                className="cg-osum-events-card"
                aria-label="Recent permitted events"
                initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.26,
                  delay: reduceMotion ? 0 : 0.18,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                <div className="cg-osum-section-head">
                  <div className="cg-osum-section-title-group">
                    <span
                      className="cg-osum-section-icon is-events"
                      aria-hidden="true"
                    >
                      <History size={18} strokeWidth={2.1} />
                    </span>
                    <div>
                      <h3>Recent permitted events</h3>
                      <p className="cg-osum-section-sub">
                        Latest activity across authorized operational sources
                      </p>
                    </div>
                  </div>

                  {data.recent.length > 0 && (
                    <span className="cg-osum-count-pill">
                      {data.recent.length}{" "}
                      {data.recent.length === 1 ? "event" : "events"}
                    </span>
                  )}
                </div>

                {data.recent.length === 0 ? (
                  <div className="cg-osum-empty-state">
                    <CalendarClock size={22} aria-hidden="true" />
                    <span>No recorded events in this scope.</span>
                  </div>
                ) : (
                  <>
                    <div className="cg-osum-table-wrap cg-osum-desktop-table">
                      <table className="cg-osum-table">
                        <thead>
                          <tr>
                            <th>Source</th>
                            <th>Record</th>
                            <th>Action</th>
                            <th>Status</th>
                            <th>Time (IST)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.recent.map((r, i) => {
                            const srcVisual =
                              SOURCE_VISUALS[r.source] ?? FALLBACK_VISUAL;
                            const statusStyle = getEventStatusColors(r.status);
                            const formattedAt = new Date(r.at).toLocaleString(
                              "en-IN",
                              { timeZone: "Asia/Kolkata" }
                            );
                            return (
                              <tr key={i}>
                                <td>
                                  <span
                                    className="cg-osum-source-tag"
                                    style={{
                                      color: srcVisual.accent,
                                      backgroundColor: srcVisual.softBg,
                                      borderColor: srcVisual.borderTint,
                                    }}
                                  >
                                    {r.source}
                                  </span>
                                </td>
                                <td>
                                  <span className="cg-osum-record-title">
                                    {r.title}
                                  </span>
                                </td>
                                <td>{r.action.replaceAll("_", " ")}</td>
                                <td>
                                  <span
                                    className="cg-osum-event-badge"
                                    style={{
                                      color: statusStyle.color,
                                      backgroundColor: statusStyle.bg,
                                      borderColor: statusStyle.border,
                                    }}
                                  >
                                    {r.status.replaceAll("_", " ")}
                                  </span>
                                </td>
                                <td className="cg-osum-time-cell">
                                  {formattedAt}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="cg-osum-mobile-events">
                      {data.recent.map((r, i) => {
                        const srcVisual =
                          SOURCE_VISUALS[r.source] ?? FALLBACK_VISUAL;
                        const statusStyle = getEventStatusColors(r.status);
                        const formattedAt = new Date(r.at).toLocaleString(
                          "en-IN",
                          { timeZone: "Asia/Kolkata" }
                        );
                        return (
                          <div key={i} className="cg-osum-mobile-event-card">
                            <div className="cg-osum-mobile-event-top">
                              <span
                                className="cg-osum-source-tag"
                                style={{
                                  color: srcVisual.accent,
                                  backgroundColor: srcVisual.softBg,
                                  borderColor: srcVisual.borderTint,
                                }}
                              >
                                {r.source}
                              </span>
                              <span
                                className="cg-osum-event-badge"
                                style={{
                                  color: statusStyle.color,
                                  backgroundColor: statusStyle.bg,
                                  borderColor: statusStyle.border,
                                }}
                              >
                                {r.status.replaceAll("_", " ")}
                              </span>
                            </div>
                            <strong className="cg-osum-record-title">
                              {r.title}
                            </strong>
                            <div className="cg-osum-mobile-event-meta">
                              <span>{r.action.replaceAll("_", " ")}</span>
                              <span className="cg-osum-time-cell">
                                {formattedAt}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </motion.section>

              <p className="cg-osum-footnote">
                <ShieldCheck size={14} aria-hidden="true" />
                <span>
                  Public publication is separate from operational approval.
                  Private visits, GPS and evidence are not part of this report.
                </span>
              </p>
            </>
          )}
        </>
      )}
    </motion.section>
  );
}
