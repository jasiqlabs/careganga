"use client";

import { useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  BarChart3,
  CalendarDays,
  FileSpreadsheet,
  Loader2,
  PlusCircle,
  UserCheck,
  Zap,
} from "lucide-react";
import type { CG05ActivityList } from "@careganga/api-contracts";
import {
  ACTIVITY_STATUS_META,
  formatActivityStamp,
  formatRelativeActivityTime,
  niceActivityLabel,
} from "./activities-types";
import { ActivitiesAsideSkeleton } from "./activities-skeletons";

type Props = {
  data: CG05ActivityList | null;
  loading: boolean;
  locked: boolean;
  exporting: boolean;
  canManage: boolean;
  canExport: boolean;
  onOpenCreate: () => void;
  onExport: () => void;
  onOpenCalendar: () => void;
  onChooseTab: (tabId: string) => void;
  onViewAll: () => void;
};

const CATEGORY_COLORS = [
  "#5035EF",
  "#16A34A",
  "#D97706",
  "#0EA5E9",
  "#8B5CF6",
  "#EC4899",
  "#0D9488",
  "#64748B",
];

export function ActivitiesAsideColumn({
  data,
  loading,
  locked,
  exporting,
  canManage,
  canExport,
  onOpenCreate,
  onExport,
  onOpenCalendar,
  onChooseTab,
  onViewAll,
}: Props) {
  const reduceMotion = useReducedMotion();

  const total = data?.counts.total ?? 0;

  const maxCategoryCount = useMemo(
    () => Math.max(1, ...(data?.categories.map((c) => c.count) ?? [1])),
    [data?.categories]
  );

  const statusRows = useMemo(() => {
    if (!data) {
      return [
        { key: "COMPLETED", label: "Completed", count: 0, color: "#16A34A" },
        { key: "ONGOING", label: "Ongoing", count: 0, color: "#EA580C" },
        { key: "UPCOMING", label: "Upcoming", count: 0, color: "#DC2626" },
        { key: "CANCELLED", label: "Cancelled", count: 0, color: "#1E53DC" },
      ];
    }

    const rawMap = new Map<string, number>();
    for (const s of data.statuses) {
      rawMap.set(s.label, s.count);
    }
    const draftCount = rawMap.get("DRAFT") ?? 0;
    const scheduledTotal = rawMap.get("SCHEDULED") ?? 0;
    const scheduledPastCount = Math.max(
      0,
      scheduledTotal - data.counts.upcoming
    );

    const rows = [
      {
        key: "COMPLETED",
        label: "Completed",
        count: data.counts.completed,
        color: "#16A34A",
      },
      {
        key: "ONGOING",
        label: "Ongoing",
        count: data.counts.ongoing,
        color: "#EA580C",
      },
      {
        key: "UPCOMING",
        label: "Upcoming",
        count: data.counts.upcoming,
        color: "#DC2626",
      },
      {
        key: "CANCELLED",
        label: "Cancelled",
        count: data.counts.cancelled,
        color: "#1E53DC",
      },
    ];

    if (scheduledPastCount > 0) {
      rows.push({
        key: "SCHEDULED_PAST",
        label: "Scheduled (Past Date)",
        count: scheduledPastCount,
        color: "#2563EB",
      });
    }

    if (draftCount > 0) {
      rows.push({
        key: "DRAFT",
        label: "Draft",
        count: draftCount,
        color: "#64748B",
      });
    }

    return rows;
  }, [data]);

  if (loading && !data) {
    return <ActivitiesAsideSkeleton />;
  }

  return (
    <aside
      className="cg-act-aside"
      aria-label="Activities overview, status, recent activity, and quick actions"
    >
      {/* 1. Activities Overview */}
      <motion.section
        className="cg-act-card cg-act-panel-card"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, delay: 0.04 }}
      >
        <div className="cg-act-card-header">
          <div className="cg-act-card-title-group">
            <h3>Activities Overview</h3>
          </div>
          <BarChart3
            size={15}
            className="cg-act-aside-icon"
            aria-hidden="true"
          />
        </div>

        {!data ? (
          <p className="cg-act-panel-empty">Overview data unavailable.</p>
        ) : !data.categories.length ? (
          <p className="cg-act-panel-empty">No data in this scope yet.</p>
        ) : (
          <ul className="cg-act-cat-list" aria-label="Activities by category">
            {data.categories.map((cat, idx) => {
              const widthPct = Math.round(
                (cat.count / maxCategoryCount) * 100
              );
              const sharePct =
                total > 0 ? Math.round((cat.count / total) * 100) : 0;
              const color = CATEGORY_COLORS[idx % CATEGORY_COLORS.length];

              return (
                <li key={cat.label} className="cg-act-cat-item">
                  <div className="cg-act-cat-row">
                    <span className="cg-act-cat-name" title={cat.label}>
                      {cat.label}
                    </span>
                    <span className="cg-act-cat-val">
                      <strong>{cat.count}</strong>
                      {total > 0 && <small>({sharePct}%)</small>}
                    </span>
                  </div>
                  <div
                    className="cg-act-meter-track"
                    role="progressbar"
                    aria-label={`${cat.label} activities`}
                    aria-valuenow={sharePct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <motion.div
                      className="cg-act-meter-fill"
                      style={{ backgroundColor: color }}
                      initial={reduceMotion ? false : { width: 0 }}
                      animate={{ width: `${widthPct}%` }}
                      transition={{
                        duration: reduceMotion ? 0 : 0.45,
                        delay: reduceMotion ? 0 : idx * 0.04,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </motion.section>

      {/* 2. Activity Status */}
      <motion.section
        className="cg-act-card cg-act-panel-card"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, delay: 0.08 }}
      >
        <div className="cg-act-card-header">
          <div className="cg-act-card-title-group">
            <h3>Activity Status</h3>
          </div>
          <Activity
            size={15}
            className="cg-act-aside-icon"
            aria-hidden="true"
          />
        </div>

        <div className="cg-act-status-list">
          {statusRows.map((row, idx) => {
            const pct =
              total > 0 ? Math.round((row.count / total) * 100) : 0;
            return (
              <div key={row.key} className="cg-act-status-item">
                <div className="cg-act-status-row">
                  <span className="cg-act-status-name">{row.label}</span>
                  <span className="cg-act-status-val">
                    {data ? `${row.count} (${pct}%)` : "—"}
                  </span>
                </div>
                <div
                  className="cg-act-meter-track"
                  role="progressbar"
                  aria-label={`${row.label} activities`}
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <motion.div
                    className="cg-act-meter-fill"
                    style={{ backgroundColor: row.color }}
                    initial={reduceMotion ? false : { width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{
                      duration: reduceMotion ? 0 : 0.45,
                      delay: reduceMotion ? 0 : idx * 0.04,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </motion.section>

      {/* 3. Recent Activities */}
      <motion.section
        className="cg-act-card cg-act-panel-card"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, delay: 0.12 }}
      >
        <div className="cg-act-card-header">
          <div className="cg-act-card-title-group">
            <h3>Recent Activities</h3>
          </div>
          <button
            type="button"
            className="cg-act-link-btn"
            disabled={locked}
            onClick={onViewAll}
          >
            View All
          </button>
        </div>

        {!data ? (
          <p className="cg-act-panel-empty">Recent activity unavailable.</p>
        ) : !data.recent.length ? (
          <p className="cg-act-panel-empty">No activity recorded yet.</p>
        ) : (
          <ol className="cg-act-recent-list">
            {data.recent.map((item, idx) => {
              const meta =
                ACTIVITY_STATUS_META[item.status] ??
                ACTIVITY_STATUS_META.DRAFT;
              const exact = formatActivityStamp(item.at);

              return (
                <motion.li
                  key={`${item.ref}:${item.at}:${idx}`}
                  className="cg-act-recent-item"
                  initial={reduceMotion ? false : { opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    duration: reduceMotion ? 0 : 0.18,
                    delay: reduceMotion ? 0 : idx * 0.03,
                  }}
                >
                  <span
                    className="cg-act-recent-dot"
                    style={{ backgroundColor: meta.dot }}
                    aria-hidden="true"
                  />
                  <div className="cg-act-recent-body">
                    <div className="cg-act-recent-top">
                      <a
                        className="cg-act-recent-title"
                        href={`/admin/activities/${item.ref}`}
                        title={item.title}
                      >
                        {item.title}
                      </a>
                      <time
                        className="cg-act-recent-time"
                        dateTime={item.at}
                        title={exact}
                      >
                        {formatRelativeActivityTime(item.at)}
                      </time>
                    </div>
                    <div className="cg-act-recent-meta">
                      <span>{niceActivityLabel(item.action)}</span>
                      <span aria-hidden="true">·</span>
                      <span style={{ color: meta.color, fontWeight: 600 }}>
                        {niceActivityLabel(item.status)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.actor}</span>
                    </div>
                  </div>
                </motion.li>
              );
            })}
          </ol>
        )}
      </motion.section>

      {/* 4. Quick Actions */}
      <motion.section
        className="cg-act-card cg-act-panel-card"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, delay: 0.16 }}
      >
        <div className="cg-act-card-header">
          <div className="cg-act-card-title-group">
            <span className="cg-act-title-icon" aria-hidden="true">
              <Zap size={14} />
            </span>
            <h3>Quick Actions</h3>
          </div>
        </div>

        <div className="cg-act-quick-grid">
          {canManage && (
            <motion.button
              type="button"
              className="cg-act-quick-tile"
              disabled={locked}
              onClick={onOpenCreate}
              whileHover={reduceMotion ? undefined : { y: -2 }}
              whileTap={reduceMotion ? undefined : { scale: 0.98 }}
            >
              <span
                className="cg-act-quick-badge is-indigo"
                aria-hidden="true"
              >
                <PlusCircle size={17} />
              </span>
              <span>Add Activity</span>
            </motion.button>
          )}

          <motion.button
            type="button"
            className="cg-act-quick-tile"
            disabled={locked}
            onClick={onOpenCalendar}
            whileHover={reduceMotion ? undefined : { y: -2 }}
            whileTap={reduceMotion ? undefined : { scale: 0.98 }}
          >
            <span className="cg-act-quick-badge is-blue" aria-hidden="true">
              <CalendarDays size={17} />
            </span>
            <span>Activity Calendar</span>
          </motion.button>

          {canExport && (
            <motion.button
              type="button"
              className="cg-act-quick-tile"
              disabled={locked || exporting}
              onClick={onExport}
              whileHover={reduceMotion ? undefined : { y: -2 }}
              whileTap={reduceMotion ? undefined : { scale: 0.98 }}
            >
              <span
                className="cg-act-quick-badge is-emerald"
                aria-hidden="true"
              >
                {exporting ? (
                  <Loader2
                    size={17}
                    className="cg-act-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <FileSpreadsheet size={17} />
                )}
              </span>
              <span>{exporting ? "Exporting…" : "Activity Report"}</span>
            </motion.button>
          )}

          <motion.button
            type="button"
            className="cg-act-quick-tile"
            disabled={locked}
            onClick={() => onChooseTab("MY")}
            whileHover={reduceMotion ? undefined : { y: -2 }}
            whileTap={reduceMotion ? undefined : { scale: 0.98 }}
          >
            <span className="cg-act-quick-badge is-amber" aria-hidden="true">
              <UserCheck size={17} />
            </span>
            <span>My Activities</span>
          </motion.button>
        </div>
      </motion.section>
    </aside>
  );
}
