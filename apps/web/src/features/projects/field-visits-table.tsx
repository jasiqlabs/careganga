"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
} from "lucide-react";
import type { CG05VisitList, CG05VisitStatus } from "@careganga/api-contracts";
import {
  approvalColumnMeta,
  formatRelativeVisitTime,
  formatVisitStamp,
  getInitials,
  niceLabel,
  VISIT_DASHBOARD_TABS,
  VISIT_STATUS_META,
  type VisitFilterState,
} from "./field-visits-types";

type Props = {
  data: CG05VisitList | null;
  loading: boolean;
  exporting: boolean;
  locked: boolean;
  applied: VisitFilterState;
  selectedRef: string | null;
  offset: number;
  canManage: boolean;
  canExport: boolean;
  onSelectTab: (tabValue: (typeof VISIT_DASHBOARD_TABS)[number]["value"]) => void;
  onSelectVisit: (ref: string) => void;
  onRefresh: () => void;
  onExport: () => void;
  onAddVisit: () => void;
  onPageChange: (nextOffset: number) => void;
};

function VisitsTableSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading field visits">
      <div className="cg-fv-table-wrap cg-fv-desktop-table">
        <table className="cg-fv-table">
          <thead>
            <tr>
              {[
                "Visit ID",
                "Project / Type",
                "Location",
                "Assigned Person",
                "Visit Date",
                "Status",
                "Approval",
                "Action",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 5 }).map((_, i) => (
              <tr key={i} style={{ cursor: "default" }}>
                <td>
                  <div className="cg-fv-skeleton" style={{ width: 68, height: 20 }} />
                </td>
                <td>
                  <div className="cg-fv-cell-stack" style={{ gap: 5 }}>
                    <div className="cg-fv-skeleton" style={{ width: "85%", height: 13 }} />
                    <div className="cg-fv-skeleton" style={{ width: "55%", height: 10 }} />
                  </div>
                </td>
                <td>
                  <div className="cg-fv-cell-stack" style={{ gap: 5 }}>
                    <div className="cg-fv-skeleton" style={{ width: "78%", height: 13 }} />
                    <div className="cg-fv-skeleton" style={{ width: "48%", height: 10 }} />
                  </div>
                </td>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div
                      className="cg-fv-skeleton"
                      style={{ width: 24, height: 24, borderRadius: "50%" }}
                    />
                    <div className="cg-fv-skeleton" style={{ width: 72, height: 12 }} />
                  </div>
                </td>
                <td>
                  <div className="cg-fv-skeleton" style={{ width: 88, height: 12 }} />
                </td>
                <td>
                  <div
                    className="cg-fv-skeleton"
                    style={{ width: 74, height: 22, borderRadius: 999 }}
                  />
                </td>
                <td>
                  <div
                    className="cg-fv-skeleton"
                    style={{ width: 54, height: 20, borderRadius: 999 }}
                  />
                </td>
                <td>
                  <div className="cg-fv-skeleton" style={{ width: 58, height: 28, marginLeft: "auto" }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cg-fv-mobile-cards">
        {Array.from({ length: 3 }).map((_, i) => (
          <div className="cg-fv-mobile-card" key={i} style={{ cursor: "default" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <div className="cg-fv-skeleton" style={{ width: 72, height: 20 }} />
              <div
                className="cg-fv-skeleton"
                style={{ width: 76, height: 22, borderRadius: 999 }}
              />
            </div>
            <div className="cg-fv-skeleton" style={{ width: "80%", height: 14 }} />
            <div className="cg-fv-skeleton" style={{ width: "100%", height: 52 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function FieldVisitsTableCard({
  data,
  loading,
  exporting,
  locked,
  applied,
  selectedRef,
  offset,
  canManage,
  canExport,
  onSelectTab,
  onSelectVisit,
  onRefresh,
  onExport,
  onAddVisit,
  onPageChange,
}: Props) {
  const reduceMotion = useReducedMotion();

  const countOf = (status: string) =>
    data?.counts.find((x) => x.status === status)?.count ?? 0;

  const activeTabTotal = !data
    ? 0
    : applied.status === "ALL"
    ? data.total
    : countOf(applied.status);

  const startItem =
    data && data.items.length > 0 ? offset + 1 : 0;
  const endItem = data ? offset + data.items.length : 0;

  return (
    <section
      className="cg-fv-card cg-fv-list-card"
      aria-label="Field visits directory"
    >
      <div className="cg-fv-list-toolbar">
        <div className="cg-fv-tabs-scroller">
          <div
            className="cg-fv-tabs"
            role="tablist"
            aria-label="Field visit status filters"
          >
            {VISIT_DASHBOARD_TABS.map((tabItem) => {
              const isSelected =
                applied.tab === (tabItem.value === "MY" ? "MY" : "ALL") &&
                applied.status === (tabItem.value === "MY" ? "ALL" : tabItem.value);

              const showCount =
                data &&
                tabItem.value !== "MY" &&
                (applied.tab === "ALL" || !canManage);
              const tabCount =
                tabItem.value === "ALL"
                  ? data?.total ?? 0
                  : countOf(tabItem.value);

              return (
                <button
                  key={tabItem.value}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  disabled={locked}
                  className={`cg-fv-tab ${isSelected ? "is-active" : ""}`}
                  onClick={() => onSelectTab(tabItem.value)}
                >
                  <span>{tabItem.label}</span>
                  {showCount && (
                    <span className="cg-fv-tab-count">({tabCount})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="cg-fv-toolbar-actions">
          <button
            type="button"
            className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
            disabled={locked || loading}
            onClick={onRefresh}
          >
            <RefreshCw
              size={13}
              className={loading ? "cg-fv-spin" : ""}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>

          {canExport && (
            <button
              type="button"
              className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
              disabled={locked || exporting || !data?.items.length}
              onClick={onExport}
              title="Export matching field visits to CSV"
            >
              {exporting ? (
                <>
                  <Loader2 size={13} className="cg-fv-spin" aria-hidden="true" />
                  <span>Exporting…</span>
                </>
              ) : (
                <>
                  <Download size={13} aria-hidden="true" />
                  <span>Export</span>
                </>
              )}
            </button>
          )}

          {canManage && (
            <button
              type="button"
              className="cg-fv-btn cg-fv-btn-indigo cg-fv-btn-sm"
              disabled={locked}
              onClick={onAddVisit}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Add Field Visit</span>
            </button>
          )}
        </div>
      </div>

      {loading && !data ? (
        <VisitsTableSkeleton />
      ) : !data ? (
        <div className="cg-fv-empty-box">
          <div className="cg-fv-empty-icon" aria-hidden="true">
            <MapPin size={20} />
          </div>
          <strong>Current visits unavailable</strong>
          <p style={{ margin: 0 }}>
            Field visits could not be loaded for your scope.
          </p>
          <button
            type="button"
            className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
            onClick={onRefresh}
            style={{ marginTop: 6 }}
          >
            Retry
          </button>
        </div>
      ) : !data.items.length ? (
        <div className="cg-fv-empty-box">
          <div className="cg-fv-empty-icon" aria-hidden="true">
            <MapPin size={20} />
          </div>
          <strong>No field visits match the current filters.</strong>
          <p style={{ margin: 0 }}>
            Adjust your filter criteria or create a new field visit within your permitted scope.
          </p>
        </div>
      ) : (
        <>
          {loading && (
            <div
              className="cg-fv-refresh-bar"
              aria-label="Refreshing field visits"
            />
          )}

          {/* Desktop & Tablet Table */}
          <div className="cg-fv-table-wrap cg-fv-desktop-table">
            <table className="cg-fv-table">
              <thead>
                <tr>
                  <th>Visit ID</th>
                  <th>Project / Type</th>
                  <th>Location</th>
                  <th>Assigned Person</th>
                  <th>Visit Date</th>
                  <th>Status</th>
                  <th>Approval</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((v, idx) => {
                  const statusMeta =
                    VISIT_STATUS_META[v.status] ?? VISIT_STATUS_META.DRAFT;
                  const approval = approvalColumnMeta(v.status);
                  const isSel = selectedRef === v.ref;

                  return (
                    <motion.tr
                      key={v.ref}
                      aria-selected={isSel}
                      className={isSel ? "is-selected" : undefined}
                      initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: reduceMotion ? 0 : 0.16,
                        delay: reduceMotion ? 0 : Math.min(idx * 0.015, 0.15),
                      }}
                      onClick={(e) => {
                        const target = e.target as HTMLElement | null;
                        if (target?.closest("a, button")) return;
                        onSelectVisit(v.ref);
                      }}
                    >
                      <td>
                        <a
                          className="cg-fv-code-link"
                          href={"/admin/field-visits/" + v.ref}
                          title={`Open ${v.code} full details`}
                        >
                          {v.code}
                        </a>
                      </td>

                      <td>
                        <div className="cg-fv-cell-stack">
                          <span className="cg-fv-cell-primary">{v.project}</span>
                          <span className="cg-fv-cell-secondary">
                            {v.visitType}
                          </span>
                        </div>
                      </td>

                      <td>
                        <div className="cg-fv-cell-stack">
                          <span className="cg-fv-cell-primary">{v.location}</span>
                          <span className="cg-fv-cell-secondary">
                            {v.branch ?? "Foundation-wide"}
                            {v.district ? ` · ${v.district}` : ""}
                          </span>
                        </div>
                      </td>

                      <td>
                        <div className="cg-fv-person-cell">
                          <span className="cg-fv-avatar" aria-hidden="true">
                            {getInitials(v.actor)}
                          </span>
                          <div className="cg-fv-cell-stack">
                            <span className="cg-fv-cell-primary">{v.actor}</span>
                            {v.volunteerRef && (
                              <span className="cg-fv-cell-secondary">
                                Approved Volunteer
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="cg-fv-cell-stack">
                          <span className="cg-fv-cell-primary">
                            {formatVisitStamp(v.plannedAt)}
                          </span>
                          {(v.startedAt || v.completedAt) && (
                            <span className="cg-fv-cell-secondary">
                              {v.completedAt
                                ? "Checked out"
                                : "Checked in"}
                            </span>
                          )}
                        </div>
                      </td>

                      <td>
                        <span
                          className="cg-fv-status-badge"
                          style={{
                            color: statusMeta.color,
                            backgroundColor: statusMeta.bg,
                            borderColor: statusMeta.border,
                          }}
                        >
                          {niceLabel(v.status)}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`cg-fv-approval-pill is-${approval.tone}`}
                        >
                          {approval.label}
                        </span>
                      </td>

                      <td>
                        <div className="cg-fv-row-actions">
                          <button
                            type="button"
                            className={`cg-fv-icon-action ${
                              isSel ? "is-active" : ""
                            }`}
                            title="Inspect map & approval summary"
                            aria-label={`Inspect ${v.code} on dashboard`}
                            onClick={() => onSelectVisit(v.ref)}
                          >
                            <MapPin size={14} aria-hidden="true" />
                          </button>
                          <a
                            className="cg-fv-icon-action"
                            href={"/admin/field-visits/" + v.ref}
                            title={`View ${v.code} full details`}
                            aria-label={`View ${v.code} full details`}
                          >
                            <Eye size={14} aria-hidden="true" />
                          </a>
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Presentation (< 768px) */}
          <div className="cg-fv-mobile-cards">
            {data.items.map((v) => {
              const statusMeta =
                VISIT_STATUS_META[v.status] ?? VISIT_STATUS_META.DRAFT;
              const approval = approvalColumnMeta(v.status);
              const isSel = selectedRef === v.ref;

              return (
                <article
                  key={v.ref}
                  className={`cg-fv-mobile-card ${isSel ? "is-selected" : ""}`}
                  onClick={(e) => {
                    const target = e.target as HTMLElement | null;
                    if (target?.closest("a, button")) return;
                    onSelectVisit(v.ref);
                  }}
                >
                  <div className="cg-fv-mcard-top">
                    <a
                      className="cg-fv-code-link"
                      href={"/admin/field-visits/" + v.ref}
                    >
                      {v.code}
                    </a>
                    <span
                      className="cg-fv-status-badge"
                      style={{
                        color: statusMeta.color,
                        backgroundColor: statusMeta.bg,
                        borderColor: statusMeta.border,
                      }}
                    >
                      {niceLabel(v.status)}
                    </span>
                  </div>

                  <div className="cg-fv-cell-stack">
                    <span className="cg-fv-cell-primary">{v.project}</span>
                    <span className="cg-fv-cell-secondary">{v.visitType}</span>
                  </div>

                  <div className="cg-fv-mcard-grid">
                    <div>
                      <small>Location</small>
                      <span>{v.location}</span>
                    </div>
                    <div>
                      <small>Branch</small>
                      <span>{v.branch ?? "Foundation-wide"}</span>
                    </div>
                    <div>
                      <small>Visit Date</small>
                      <span>{formatVisitStamp(v.plannedAt)}</span>
                    </div>
                    <div>
                      <small>Approval</small>
                      <span>{approval.label}</span>
                    </div>
                  </div>

                  <div className="cg-fv-mcard-footer">
                    <div className="cg-fv-person-cell">
                      <span className="cg-fv-avatar" aria-hidden="true">
                        {getInitials(v.actor)}
                      </span>
                      <span className="cg-fv-cell-primary">
                        {v.actor}
                        {v.volunteerRef ? " (Volunteer)" : ""}
                      </span>
                    </div>
                    <div className="cg-fv-row-actions">
                      <button
                        type="button"
                        className={`cg-fv-btn cg-fv-btn-sm ${
                          isSel ? "cg-fv-btn-indigo" : "cg-fv-btn-secondary"
                        }`}
                        onClick={() => onSelectVisit(v.ref)}
                      >
                        <MapPin size={12} aria-hidden="true" />
                        <span>{isSel ? "Selected" : "Inspect"}</span>
                      </button>
                      <a
                        className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
                        href={"/admin/field-visits/" + v.ref}
                      >
                        View
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {data && (data.items.length > 0 || offset > 0) && (
        <div className="cg-fv-pagination-bar">
          <span>
            Showing {startItem} to {endItem} of{" "}
            {activeTabTotal.toLocaleString("en-IN")} visits
          </span>
          <div className="cg-fv-pagination-btns">
            <button
              type="button"
              className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
              disabled={locked || offset === 0}
              onClick={() => onPageChange(Math.max(0, offset - 50))}
            >
              <ChevronLeft size={14} aria-hidden="true" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
              disabled={locked || !data.hasMore}
              onClick={() => onPageChange(offset + 50)}
            >
              <span>Next</span>
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export function RecentVisitActivitiesCard({
  recent,
  loading,
}: {
  recent: CG05VisitList["recent"] | undefined;
  loading: boolean;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <section
      className="cg-fv-card cg-fv-panel-card"
      aria-label="Recent Visit Activities"
    >
      <div className="cg-fv-card-header">
        <div className="cg-fv-card-title-group">
          <span className="cg-fv-title-icon" aria-hidden="true">
            <Clock size={15} />
          </span>
          <h3>Recent Visit Activities</h3>
        </div>
      </div>

      {loading && !recent ? (
        <div style={{ display: "grid", gap: 10 }} aria-busy="true">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <div
                className="cg-fv-skeleton"
                style={{ width: 9, height: 9, borderRadius: "50%" }}
              />
              <div style={{ flex: 1, display: "grid", gap: 5 }}>
                <div className="cg-fv-skeleton" style={{ width: "82%", height: 12 }} />
                <div className="cg-fv-skeleton" style={{ width: "54%", height: 10 }} />
              </div>
            </div>
          ))}
        </div>
      ) : !recent || !recent.length ? (
        <p className="cg-fv-panel-empty">
          No field visit activity recorded yet.
        </p>
      ) : (
        <ol className="cg-fv-activity-list">
          {recent.map((item, idx) => {
            const meta =
              VISIT_STATUS_META[item.status as CG05VisitStatus] ??
              VISIT_STATUS_META.DRAFT;
            const exact = formatVisitStamp(item.at);
            return (
              <motion.li
                key={`${item.at}:${idx}`}
                className="cg-fv-activity-item"
                initial={reduceMotion ? false : { opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: reduceMotion ? 0 : 0.18,
                  delay: reduceMotion ? 0 : idx * 0.03,
                }}
              >
                <span
                  className="cg-fv-activity-dot"
                  style={{ backgroundColor: meta.dot }}
                  aria-hidden="true"
                />
                <div className="cg-fv-activity-content">
                  <div className="cg-fv-activity-top">
                    <a
                      className="cg-fv-activity-link"
                      href={"/admin/field-visits/" + item.ref}
                    >
                      {item.code} · {item.project}
                    </a>
                    <time
                      className="cg-fv-activity-time"
                      dateTime={item.at}
                      title={exact}
                    >
                      {formatRelativeVisitTime(item.at)}
                    </time>
                  </div>
                  <div className="cg-fv-activity-sub">
                    <span>{niceLabel(item.kind)}</span>
                    <span aria-hidden="true">·</span>
                    <span style={{ color: meta.color, fontWeight: 600 }}>
                      {niceLabel(item.status)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{exact}</span>
                  </div>
                </div>
              </motion.li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
