"use client";

import type { RefObject } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import type { CG05ActivityList } from "@careganga/api-contracts";
import {
  ACTIVITY_KIND_META,
  ACTIVITY_PAGE_SIZE,
  ACTIVITY_STATUS_META,
  ACTIVITY_TABS,
  formatActivityStamp,
  getActivityInitials,
  niceActivityLabel,
} from "./activities-types";
import { ActivitiesTableSkeleton } from "./activities-skeletons";

type Props = {
  sectionRef?: RefObject<HTMLElement | null>;
  data: CG05ActivityList | null;
  loading: boolean;
  paging: boolean;
  exporting: boolean;
  locked: boolean;
  tab: string;
  offset: number;
  canManage: boolean;
  canExport: boolean;
  onSelectTab: (tabId: string) => void;
  onExport: () => void;
  onCreateNew: () => void;
  onPageChange: (nextOffset: number) => void;
  onRefresh: () => void;
};

export function ActivitiesTableCard({
  sectionRef,
  data,
  loading,
  paging,
  exporting,
  locked,
  tab,
  offset,
  canManage,
  canExport,
  onSelectTab,
  onExport,
  onCreateNew,
  onPageChange,
  onRefresh,
}: Props) {
  const reduceMotion = useReducedMotion();

  const tabCounts: Record<string, number | undefined> = {
    ALL: data?.counts.total,
    COMPLETED: data?.counts.completed,
    ONGOING: data?.counts.ongoing,
    UPCOMING: data?.counts.upcoming,
    CANCELLED: data?.counts.cancelled,
    MY: data?.counts.mine,
  };

  const activeTabTotal = tabCounts[tab] ?? 0;
  const currentPage = Math.floor(offset / ACTIVITY_PAGE_SIZE) + 1;
  const totalPages = Math.max(
    1,
    Math.ceil(activeTabTotal / ACTIVITY_PAGE_SIZE)
  );
  const startEntry =
    data && data.items.length > 0 ? offset + 1 : 0;
  const endEntry = data ? offset + data.items.length : 0;

  return (
    <section
      ref={sectionRef}
      className="cg-act-card cg-act-list-card"
      aria-label="Activities directory"
    >
      <div className="cg-act-list-toolbar">
        <div className="cg-act-tabs-scroller">
          <div
            className="cg-act-tabs"
            role="tablist"
            aria-label="Activity status tabs"
          >
            {ACTIVITY_TABS.map((t) => {
              const count = tabCounts[t.id];
              const isSelected = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  disabled={locked}
                  className={`cg-act-tab ${isSelected ? "is-active" : ""}`}
                  onClick={() => onSelectTab(t.id)}
                >
                  <span>{t.label}</span>
                  {count !== undefined && (
                    <span className="cg-act-tab-count">({count})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="cg-act-toolbar-actions">
          <button
            type="button"
            className="cg-act-btn cg-act-btn-secondary cg-act-btn-sm"
            disabled={locked || loading}
            onClick={onRefresh}
            title="Refresh activities"
          >
            <RefreshCw
              size={13}
              className={loading ? "cg-act-spin" : ""}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>

          {canExport && (
            <button
              type="button"
              className="cg-act-btn cg-act-btn-secondary cg-act-btn-sm"
              disabled={locked || exporting || loading || !data}
              onClick={onExport}
              title="Export matching permitted activities to CSV"
            >
              {exporting ? (
                <>
                  <Loader2
                    size={13}
                    className="cg-act-spin"
                    aria-hidden="true"
                  />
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
              className="cg-act-btn cg-act-btn-indigo cg-act-btn-sm"
              disabled={locked}
              onClick={onCreateNew}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Add New Activity</span>
            </button>
          )}
        </div>
      </div>

      {loading && !data ? (
        <ActivitiesTableSkeleton rows={6} />
      ) : !data ? (
        <div className="cg-act-empty-box">
          <div className="cg-act-empty-icon" aria-hidden="true">
            <CalendarDays size={20} />
          </div>
          <strong>Activities unavailable.</strong>
          <p>
            Verify your connection and refresh to load permitted activities.
          </p>
          <button
            type="button"
            className="cg-act-btn cg-act-btn-secondary cg-act-btn-sm"
            onClick={onRefresh}
            style={{ marginTop: 6 }}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : !data.items.length ? (
        <div className="cg-act-empty-box">
          <div className="cg-act-empty-icon" aria-hidden="true">
            <CalendarDays size={20} />
          </div>
          <strong>No activities match the current filters.</strong>
          <p>
            Adjust your filter criteria, switch tabs, or schedule a new activity
            within your permitted scope.
          </p>
        </div>
      ) : (
        <>
          {loading && (
            <div
              className="cg-act-refresh-bar"
              aria-label="Refreshing activities"
            />
          )}

          {/* Desktop & Tablet Table */}
          <div className="cg-act-table-wrap cg-act-desktop-table">
            <table className="cg-act-table">
              <thead>
                <tr>
                  {[
                    "Activity ID",
                    "Activity Name",
                    "Project / Program",
                    "Category",
                    "Location",
                    "Date & Time",
                    "Assigned Staff",
                    "Status",
                    "Actions",
                  ].map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((x, idx) => {
                  const statusMeta =
                    ACTIVITY_STATUS_META[x.status] ??
                    ACTIVITY_STATUS_META.DRAFT;
                  const kindMeta =
                    ACTIVITY_KIND_META[x.kind] ?? ACTIVITY_KIND_META.ACTIVITY;

                  return (
                    <motion.tr
                      key={x.ref}
                      initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: reduceMotion ? 0 : 0.16,
                        delay: reduceMotion ? 0 : Math.min(idx * 0.015, 0.15),
                      }}
                    >
                      <td>
                        <a
                          href={`/admin/activities/${x.ref}`}
                          className="cg-act-code-link"
                        >
                          {x.code}
                        </a>
                      </td>

                      <td>
                        <div className="cg-act-cell-stack">
                          <a
                            href={`/admin/activities/${x.ref}`}
                            className="cg-act-title-link"
                          >
                            {x.title}
                          </a>
                          <span className="cg-act-cell-secondary">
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
                            <span aria-hidden="true"> · </span>
                            <span>{x.activityType}</span>
                          </span>
                        </div>
                      </td>

                      <td>
                        <div className="cg-act-cell-stack">
                          <span className="cg-act-cell-primary">
                            {x.project ?? "Standalone"}
                          </span>
                          {x.program && (
                            <span className="cg-act-cell-secondary">
                              {x.program}
                            </span>
                          )}
                        </div>
                      </td>

                      <td>
                        <span className="cg-act-cat-pill">{x.category}</span>
                      </td>

                      <td>
                        <div className="cg-act-cell-stack">
                          <span className="cg-act-cell-primary">{x.venue}</span>
                          <span className="cg-act-cell-secondary">
                            {x.branch ?? "Foundation-wide"}
                          </span>
                        </div>
                      </td>

                      <td>
                        <span className="cg-act-date-val">
                          {formatActivityStamp(x.scheduledStart)}
                        </span>
                      </td>

                      <td>
                        <div className="cg-act-person-cell">
                          <span
                            className={`cg-act-avatar ${
                              x.ownerKind === "UNASSIGNED"
                                ? "is-unassigned"
                                : ""
                            }`}
                            aria-hidden="true"
                          >
                            {getActivityInitials(x.owner)}
                          </span>
                          <div className="cg-act-cell-stack">
                            <span className="cg-act-cell-primary">
                              {x.owner}
                            </span>
                            {!x.ownerCurrent && (
                              <span className="cg-act-warn-sub">
                                <AlertTriangle size={10} aria-hidden="true" />
                                <span>Owner not current</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td>
                        <span
                          className="cg-act-status-badge"
                          style={{
                            color: statusMeta.color,
                            backgroundColor: statusMeta.bg,
                            borderColor: statusMeta.border,
                          }}
                        >
                          {niceActivityLabel(x.status)}
                        </span>
                      </td>

                      <td>
                        <div className="cg-act-row-actions">
                          <a
                            className="cg-act-action-pill"
                            href={`/admin/activities/${x.ref}`}
                            title={`View ${x.title}`}
                          >
                            <Eye size={13} aria-hidden="true" />
                            <span>View</span>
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
          <div className="cg-act-mobile-cards">
            {data.items.map((x) => {
              const statusMeta =
                ACTIVITY_STATUS_META[x.status] ?? ACTIVITY_STATUS_META.DRAFT;
              const kindMeta =
                ACTIVITY_KIND_META[x.kind] ?? ACTIVITY_KIND_META.ACTIVITY;

              return (
                <article key={x.ref} className="cg-act-mobile-card">
                  <div className="cg-act-mcard-top">
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        flexWrap: "wrap",
                      }}
                    >
                      <a
                        href={`/admin/activities/${x.ref}`}
                        className="cg-act-code-link"
                      >
                        {x.code}
                      </a>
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
                    </div>
                    <span
                      className="cg-act-status-badge"
                      style={{
                        color: statusMeta.color,
                        backgroundColor: statusMeta.bg,
                        borderColor: statusMeta.border,
                      }}
                    >
                      {niceActivityLabel(x.status)}
                    </span>
                  </div>

                  <div className="cg-act-cell-stack">
                    <a
                      href={`/admin/activities/${x.ref}`}
                      className="cg-act-title-link"
                    >
                      {x.title}
                    </a>
                    <span className="cg-act-cell-secondary">
                      {x.category} · {x.activityType}
                    </span>
                  </div>

                  <div className="cg-act-mcard-grid">
                    <div>
                      <small>Project / Program</small>
                      <span>
                        {x.project ?? "Standalone"}
                        {x.program ? ` · ${x.program}` : ""}
                      </span>
                    </div>
                    <div>
                      <small>Location</small>
                      <span>
                        {x.venue}
                        {x.branch ? ` (${x.branch})` : " (Foundation-wide)"}
                      </span>
                    </div>
                    <div>
                      <small>Date &amp; Time</small>
                      <span>{formatActivityStamp(x.scheduledStart)}</span>
                    </div>
                    <div>
                      <small>Category</small>
                      <span>{x.category}</span>
                    </div>
                  </div>

                  <div className="cg-act-mcard-footer">
                    <div className="cg-act-person-cell">
                      <span
                        className={`cg-act-avatar ${
                          x.ownerKind === "UNASSIGNED" ? "is-unassigned" : ""
                        }`}
                        aria-hidden="true"
                      >
                        {getActivityInitials(x.owner)}
                      </span>
                      <div className="cg-act-cell-stack">
                        <span className="cg-act-cell-primary">{x.owner}</span>
                        {!x.ownerCurrent && (
                          <span className="cg-act-warn-sub">
                            <AlertTriangle size={10} aria-hidden="true" />
                            <span>Owner not current</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <a
                      className="cg-act-action-pill"
                      href={`/admin/activities/${x.ref}`}
                    >
                      <Eye size={13} aria-hidden="true" />
                      <span>View</span>
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {data && (data.items.length > 0 || offset > 0) && (
        <div className="cg-act-pagination-bar">
          <span className="cg-act-entries-summary">
            {data.items.length > 0
              ? activeTabTotal >= endEntry
                ? `Showing ${startEntry} to ${endEntry} of ${activeTabTotal.toLocaleString(
                    "en-IN"
                  )} activities`
                : `Showing ${startEntry} to ${endEntry}`
              : `Page ${currentPage}`}
          </span>

          <nav
            className="cg-act-pagination-controls"
            aria-label="Activities table pagination"
          >
            <button
              type="button"
              className="cg-act-btn cg-act-btn-secondary cg-act-btn-sm"
              disabled={offset === 0 || locked || loading}
              onClick={() =>
                onPageChange(Math.max(0, offset - ACTIVITY_PAGE_SIZE))
              }
            >
              <ChevronLeft size={14} aria-hidden="true" />
              <span>Previous</span>
            </button>

            <span className="cg-act-page-indicator" aria-live="polite">
              {paging && loading && (
                <Loader2
                  size={12}
                  className="cg-act-spin"
                  aria-hidden="true"
                />
              )}
              <span>
                Page {currentPage}
                {activeTabTotal > 0 ? ` of ${totalPages}` : ""}
              </span>
            </span>

            <button
              type="button"
              className="cg-act-btn cg-act-btn-secondary cg-act-btn-sm"
              disabled={!data.hasMore || locked || loading}
              onClick={() => onPageChange(offset + ACTIVITY_PAGE_SIZE)}
            >
              <span>Next</span>
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </nav>
        </div>
      )}
    </section>
  );
}
