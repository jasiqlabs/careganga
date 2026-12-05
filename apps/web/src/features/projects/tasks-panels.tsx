"use client";

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FileSpreadsheet,
  GitBranch,
  Loader2,
  PlusCircle,
  UserCheck,
  Zap,
} from "lucide-react";
import type { CG05TaskList } from "@careganga/api-contracts";
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_META,
  TASK_STATUSES,
  TASK_STATUS_META,
} from "./tasks-types";
import { TasksAsideSkeleton } from "./tasks-skeletons";

type Props = {
  data: CG05TaskList | null;
  loading: boolean;
  locked: boolean;
  exporting: boolean;
  canManage: boolean;
  canExport: boolean;
  onChooseTab: (tabId: string) => void;
  onOpenCreate: () => void;
  onExport: () => void;
  onOpenTask: (ref: string) => void;
};

const WORKFLOW_STAGES = [
  {
    key: "DRAFT",
    label: "Draft",
    caption: "Unassigned",
    color: "#64748B",
    soft: "#F1F5F9",
  },
  {
    key: "ASSIGNED",
    label: "Assigned",
    caption: "By Coordinator",
    color: "#2563EB",
    soft: "#EFF6FF",
  },
  {
    key: "IN_PROGRESS",
    label: "In Progress",
    caption: "By Assignee",
    color: "#D97706",
    soft: "#FFFBEB",
  },
  {
    key: "COMPLETED",
    label: "Completed",
    caption: "Work Done",
    color: "#16A34A",
    soft: "#ECFDF5",
  },
] as const;

export function TasksAsideColumn({
  data,
  loading,
  locked,
  exporting,
  canManage,
  canExport,
  onChooseTab,
  onOpenCreate,
  onExport,
  onOpenTask,
}: Props) {
  const reduceMotion = useReducedMotion();
  const [hoveredStatus, setHoveredStatus] = useState<string | null>(null);

  const total = data?.counts.total ?? 0;

  const statusMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of data?.statusCounts ?? []) {
      map.set(item.label, item.count);
    }
    return map;
  }, [data?.statusCounts]);

  const statusSegments = useMemo(() => {
    if (!data) return [];
    const known: Array<{
      key: string;
      label: string;
      color: string;
      count: number;
    }> = TASK_STATUSES.map((st) => {
      const meta = TASK_STATUS_META[st] ?? TASK_STATUS_META.DRAFT;
      return {
        key: st,
        label: meta.label,
        color: meta.dot,
        count: statusMap.get(st) ?? 0,
      };
    });
    for (const row of data.statusCounts) {
      if (!TASK_STATUSES.includes(row.label as (typeof TASK_STATUSES)[number])) {
        const meta = TASK_STATUS_META[row.label] ?? TASK_STATUS_META.DRAFT;
        known.push({
          key: row.label,
          label: meta.label,
          color: meta.dot,
          count: row.count,
        });
      }
    }
    return known;
  }, [data, statusMap]);

  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  const arcs = useMemo(() => {
    if (total <= 0) return [];
    let cumulative = 0;
    return statusSegments
      .filter((s) => s.count > 0)
      .map((s) => {
        const fraction = s.count / total;
        const length = fraction * circumference;
        const startAngle = -90 + cumulative * 360;
        cumulative += fraction;
        return {
          ...s,
          length,
          startAngle,
          percent: Math.round(fraction * 100),
        };
      });
  }, [statusSegments, total, circumference]);

  const focusedArc = hoveredStatus
    ? arcs.find((a) => a.key === hoveredStatus) ?? null
    : null;

  if (loading && !data) {
    return <TasksAsideSkeleton />;
  }

  return (
    <aside
      className="cg-tasks-aside"
      aria-label="Task analytics, quick actions, and workflow"
    >
      {/* 1. Tasks by Status */}
      <motion.section
        className="cg-tasks-card cg-tasks-panel-card"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, delay: 0.04 }}
      >
        <div className="cg-tasks-card-header">
          <div className="cg-tasks-card-title-group">
            <h3>Tasks by Status</h3>
          </div>
          {data && total > 0 && (
            <span className="cg-tasks-aside-pill">{total} total</span>
          )}
        </div>

        {!data ? (
          <p className="cg-tasks-panel-empty">Status summary unavailable.</p>
        ) : total === 0 ? (
          <p className="cg-tasks-panel-empty">No data in this scope yet.</p>
        ) : (
          <div className="cg-tasks-status-layout">
            <div className="cg-tasks-donut-box">
              <svg
                viewBox="0 0 116 116"
                className="cg-tasks-donut-svg"
                role="img"
                aria-label={`Status distribution of ${total} tasks`}
              >
                <circle
                  cx="58"
                  cy="58"
                  r={radius}
                  fill="none"
                  stroke="#EEF2F6"
                  strokeWidth="14"
                />
                {arcs.map((arc, i) => {
                  const isDimmed =
                    hoveredStatus !== null && hoveredStatus !== arc.key;
                  const strokeWidth = hoveredStatus === arc.key ? 16 : 14;
                  return (
                    <motion.circle
                      key={`${arc.key}-${total}`}
                      cx="58"
                      cy="58"
                      r={radius}
                      fill="none"
                      stroke={arc.color}
                      strokeWidth={strokeWidth}
                      strokeLinecap="butt"
                      transform={`rotate(${arc.startAngle} 58 58)`}
                      style={{
                        opacity: isDimmed ? 0.35 : 1,
                        cursor: "pointer",
                        transition: "opacity 0.16s ease, stroke-width 0.16s ease",
                      }}
                      initial={
                        reduceMotion
                          ? { strokeDasharray: `${arc.length} ${circumference}` }
                          : { strokeDasharray: `0 ${circumference}` }
                      }
                      animate={{
                        strokeDasharray: `${arc.length} ${circumference}`,
                      }}
                      transition={{
                        duration: reduceMotion ? 0 : 0.55,
                        delay: reduceMotion ? 0 : i * 0.06,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      onMouseEnter={() => setHoveredStatus(arc.key)}
                      onMouseLeave={() => setHoveredStatus(null)}
                    >
                      <title>{`${arc.label}: ${arc.count} (${arc.percent}%)`}</title>
                    </motion.circle>
                  );
                })}
              </svg>
              <div className="cg-tasks-donut-center">
                <strong className="cg-tasks-donut-total">
                  {focusedArc
                    ? focusedArc.count.toLocaleString("en-IN")
                    : total.toLocaleString("en-IN")}
                </strong>
                <span className="cg-tasks-donut-caption">
                  {focusedArc ? focusedArc.label : "Total Tasks"}
                </span>
              </div>
            </div>

            <ul className="cg-tasks-legend" aria-label="Task status breakdown">
              {statusSegments.map((seg) => {
                const pct =
                  total > 0 ? Math.round((seg.count / total) * 100) : 0;
                const active = hoveredStatus === seg.key;
                return (
                  <li
                    key={seg.key}
                    className={`cg-tasks-legend-item ${
                      active ? "is-highlighted" : ""
                    }`}
                    onMouseEnter={() =>
                      seg.count > 0 && setHoveredStatus(seg.key)
                    }
                    onMouseLeave={() => setHoveredStatus(null)}
                  >
                    <span className="cg-tasks-legend-label">
                      <span
                        className="cg-tasks-legend-dot"
                        style={{ backgroundColor: seg.color }}
                        aria-hidden="true"
                      />
                      <span>{seg.label}</span>
                    </span>
                    <span className="cg-tasks-legend-val">
                      <strong>{seg.count}</strong>
                      <small>({pct}%)</small>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </motion.section>

      {/* 2. Tasks by Priority */}
      <motion.section
        className="cg-tasks-card cg-tasks-panel-card"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, delay: 0.08 }}
      >
        <div className="cg-tasks-card-header">
          <div className="cg-tasks-card-title-group">
            <h3>Tasks by Priority</h3>
          </div>
        </div>

        <div className="cg-tasks-priority-list">
          {[...TASK_PRIORITIES].reverse().map((p, idx) => {
            const count =
              data?.priorityCounts.find((x) => x.label === p)?.count ?? 0;
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            const meta = TASK_PRIORITY_META[p] ?? TASK_PRIORITY_META.NORMAL;
            return (
              <div key={p} className="cg-tasks-priority-item">
                <div className="cg-tasks-priority-row">
                  <span className="cg-tasks-priority-name">{meta.label}</span>
                  <span className="cg-tasks-priority-val">
                    {data ? `${count} (${pct}%)` : "—"}
                  </span>
                </div>
                <div
                  className="cg-tasks-meter-track"
                  role="progressbar"
                  aria-label={`${meta.label} priority tasks`}
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <motion.div
                    className="cg-tasks-meter-fill"
                    style={{ backgroundColor: meta.bar }}
                    initial={reduceMotion ? false : { width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{
                      duration: reduceMotion ? 0 : 0.45,
                      delay: reduceMotion ? 0 : idx * 0.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </motion.section>

      {/* 3. Overdue Tasks */}
      <motion.section
        className="cg-tasks-card cg-tasks-panel-card"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, delay: 0.12 }}
      >
        <div className="cg-tasks-card-header">
          <div className="cg-tasks-card-title-group">
            <h3>Overdue Tasks</h3>
          </div>
          <button
            type="button"
            className="cg-tasks-link-btn"
            disabled={locked}
            onClick={() => onChooseTab("OVERDUE")}
          >
            View All
          </button>
        </div>

        {!data ? (
          <p className="cg-tasks-panel-empty" style={{ minHeight: 46 }}>
            Current overdue source unavailable.
          </p>
        ) : data.overdueItems.length > 0 ? (
          <div className="cg-tasks-overdue-list">
            {data.overdueItems.map((x) => (
              <button
                key={x.ref}
                type="button"
                className="cg-tasks-overdue-item"
                disabled={locked}
                onClick={() => onOpenTask(x.ref)}
                title={`${x.title} · Due ${x.dueDate ?? "Not set"}`}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                  <AlertTriangle
                    size={13}
                    color="#DC2626"
                    style={{ flexShrink: 0 }}
                    aria-hidden="true"
                  />
                  <span className="cg-tasks-overdue-title">{x.title}</span>
                </span>
                <span className="cg-tasks-overdue-date">
                  {x.dueDate ?? "Overdue"}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="cg-tasks-panel-empty" style={{ minHeight: 46 }}>
            <CheckCircle2 size={16} color="#16A34A" aria-hidden="true" />
            <span>Nothing is overdue right now.</span>
          </p>
        )}
      </motion.section>

      {/* 4. Quick Actions */}
      <motion.section
        className="cg-tasks-card cg-tasks-panel-card"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, delay: 0.16 }}
      >
        <div className="cg-tasks-card-header">
          <div className="cg-tasks-card-title-group">
            <span className="cg-tasks-title-icon" aria-hidden="true">
              <Zap size={14} />
            </span>
            <h3>Quick Actions</h3>
          </div>
        </div>

        <div className="cg-tasks-quick-grid">
          {canManage && (
            <motion.button
              type="button"
              className="cg-tasks-quick-tile"
              disabled={locked}
              onClick={onOpenCreate}
              whileHover={reduceMotion ? undefined : { y: -2 }}
              whileTap={reduceMotion ? undefined : { scale: 0.98 }}
            >
              <span
                className="cg-tasks-quick-badge is-indigo"
                aria-hidden="true"
              >
                <PlusCircle size={17} />
              </span>
              <span>Create New Task</span>
            </motion.button>
          )}

          <motion.button
            type="button"
            className="cg-tasks-quick-tile"
            disabled={locked}
            onClick={() => onChooseTab("UPCOMING")}
            whileHover={reduceMotion ? undefined : { y: -2 }}
            whileTap={reduceMotion ? undefined : { scale: 0.98 }}
          >
            <span className="cg-tasks-quick-badge is-blue" aria-hidden="true">
              <CalendarClock size={17} />
            </span>
            <span>Upcoming Tasks</span>
          </motion.button>

          <motion.button
            type="button"
            className="cg-tasks-quick-tile"
            disabled={locked}
            onClick={() => onChooseTab("MY")}
            whileHover={reduceMotion ? undefined : { y: -2 }}
            whileTap={reduceMotion ? undefined : { scale: 0.98 }}
          >
            <span
              className="cg-tasks-quick-badge is-emerald"
              aria-hidden="true"
            >
              <UserCheck size={17} />
            </span>
            <span>My Tasks</span>
          </motion.button>

          {canExport && (
            <motion.button
              type="button"
              className="cg-tasks-quick-tile"
              disabled={locked || exporting}
              onClick={onExport}
              whileHover={reduceMotion ? undefined : { y: -2 }}
              whileTap={reduceMotion ? undefined : { scale: 0.98 }}
            >
              <span
                className="cg-tasks-quick-badge is-amber"
                aria-hidden="true"
              >
                {exporting ? (
                  <Loader2
                    size={17}
                    className="cg-tasks-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <FileSpreadsheet size={17} />
                )}
              </span>
              <span>{exporting ? "Exporting…" : "Task Report"}</span>
            </motion.button>
          )}
        </div>
      </motion.section>

      {/* 5. Approval Workflow */}
      <motion.section
        className="cg-tasks-card cg-tasks-panel-card"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, delay: 0.2 }}
      >
        <div className="cg-tasks-card-header">
          <div className="cg-tasks-card-title-group">
            <span className="cg-tasks-title-icon" aria-hidden="true">
              <GitBranch size={14} />
            </span>
            <h3>Approval Workflow</h3>
          </div>
          <span className="cg-tasks-aside-pill is-info">Not Required</span>
        </div>

        <div
          className="cg-tasks-workflow-stepper"
          aria-label="Configured task execution stages"
        >
          {WORKFLOW_STAGES.map((stage) => {
            const count = statusMap.get(stage.key) ?? 0;
            return (
              <div key={stage.key} className="cg-tasks-workflow-step">
                <span
                  className={`cg-tasks-workflow-circle ${
                    count > 0 ? "has-items" : ""
                  }`}
                  style={
                    {
                      "--stage-color": stage.color,
                      "--stage-soft": stage.soft,
                    } as React.CSSProperties
                  }
                >
                  {data ? count : "—"}
                </span>
                <span className="cg-tasks-workflow-label">{stage.label}</span>
                <span className="cg-tasks-workflow-caption">
                  {stage.caption}
                </span>
              </div>
            );
          })}
        </div>

        <p className="cg-tasks-workflow-note">
          Task assignment and progress are recorded by authorized staff. No
          separate approval is configured; completion is not approval.
        </p>
      </motion.section>
    </aside>
  );
}
