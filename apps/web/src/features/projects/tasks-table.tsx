"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Eye,
  History,
  Loader2,
  Pencil,
  Plus,
} from "lucide-react";
import type { CG05Task, CG05TaskList } from "@careganga/api-contracts";
import {
  formatTaskStamp,
  getTaskInitials,
  niceTaskLabel,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  TASK_TABS,
} from "./tasks-types";
import { TasksHistorySkeleton, TasksTableSkeleton } from "./tasks-skeletons";

type TableProps = {
  data: CG05TaskList | null;
  loading: boolean;
  exporting: boolean;
  locked: boolean;
  editingRef: string | null;
  tab: string;
  offset: number;
  canManage: boolean;
  canExport: boolean;
  onSelectTab: (tabId: string) => void;
  onExport: () => void;
  onCreateNew: () => void;
  onEditTask: (ref: string) => void;
  onPageChange: (nextOffset: number) => void;
  onRefresh: () => void;
};

function TaskStatusPill({ task }: { task: CG05Task }) {
  const meta = TASK_STATUS_META[task.status] ?? TASK_STATUS_META.DRAFT;
  return (
    <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-start" }}>
      <span
        className="cg-tasks-status-badge"
        style={{
          color: meta.color,
          backgroundColor: meta.bg,
          borderColor: meta.border,
        }}
      >
        {meta.label}
      </span>
      {task.overdue && (
        <span className="cg-tasks-overdue-tag">
          <AlertTriangle size={10} aria-hidden="true" />
          <span>Overdue</span>
        </span>
      )}
    </div>
  );
}

function TaskPriorityPill({ priority }: { priority: CG05Task["priority"] }) {
  const meta = TASK_PRIORITY_META[priority] ?? TASK_PRIORITY_META.NORMAL;
  return (
    <span
      className="cg-tasks-prio-badge"
      style={{
        color: meta.color,
        backgroundColor: meta.bg,
        borderColor: meta.border,
      }}
    >
      {meta.label}
    </span>
  );
}

export function TasksTableCard({
  data,
  loading,
  exporting,
  locked,
  editingRef,
  tab,
  offset,
  canManage,
  canExport,
  onSelectTab,
  onExport,
  onCreateNew,
  onEditTask,
  onPageChange,
  onRefresh,
}: TableProps) {
  const reduceMotion = useReducedMotion();

  const tabCounts: Record<string, number | undefined> = {
    ALL: data?.counts.total,
    MY: data?.counts.mine,
    COMPLETED: data?.counts.completed,
    IN_PROGRESS: data?.counts.inProgress,
    OVERDUE: data?.counts.overdue,
    UPCOMING: data?.counts.upcoming,
    CANCELLED: data?.counts.cancelled,
  };

  const startEntry = data && data.items.length > 0 ? offset + 1 : 0;
  const endEntry = data ? offset + data.items.length : 0;

  return (
    <section
      className="cg-tasks-card cg-tasks-list-card"
      aria-label="Tasks directory"
    >
      <div className="cg-tasks-list-toolbar">
        <div className="cg-tasks-tabs-scroller">
          <div
            className="cg-tasks-tabs"
            role="tablist"
            aria-label="Task status tabs"
          >
            {TASK_TABS.map((t) => {
              const count = tabCounts[t.id];
              const isSelected = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  disabled={locked}
                  className={`cg-tasks-tab ${isSelected ? "is-active" : ""}`}
                  onClick={() => onSelectTab(t.id)}
                >
                  <span>{t.label}</span>
                  {count !== undefined && (
                    <span className="cg-tasks-tab-count">({count})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="cg-tasks-toolbar-actions">
          {canExport && (
            <button
              type="button"
              className="cg-tasks-btn cg-tasks-btn-secondary cg-tasks-btn-sm"
              disabled={locked || exporting}
              onClick={onExport}
              title="Export matching permitted tasks to CSV"
            >
              {exporting ? (
                <>
                  <Loader2
                    size={13}
                    className="cg-tasks-spin"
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
              className="cg-tasks-btn cg-tasks-btn-indigo cg-tasks-btn-sm"
              disabled={locked}
              onClick={onCreateNew}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Create New Task</span>
            </button>
          )}
        </div>
      </div>

      {loading && !data ? (
        <TasksTableSkeleton rows={6} />
      ) : !data ? (
        <div className="cg-tasks-empty-box">
          <div className="cg-tasks-empty-icon" aria-hidden="true">
            <ClipboardList size={20} />
          </div>
          <strong>Current tasks could not be confirmed.</strong>
          <p>Verify your connection and refresh to load permitted tasks.</p>
          <button
            type="button"
            className="cg-tasks-btn cg-tasks-btn-secondary cg-tasks-btn-sm"
            onClick={onRefresh}
            style={{ marginTop: 6 }}
          >
            Retry
          </button>
        </div>
      ) : !data.items.length ? (
        <div className="cg-tasks-empty-box">
          <div className="cg-tasks-empty-icon" aria-hidden="true">
            <ClipboardList size={20} />
          </div>
          <strong>No tasks match the current filters.</strong>
          <p>
            Adjust your filter criteria or create a new task within your
            permitted project scope.
          </p>
        </div>
      ) : (
        <>
          {loading && (
            <div
              className="cg-tasks-refresh-bar"
              aria-label="Refreshing tasks"
            />
          )}

          {/* Desktop & Tablet Table */}
          <div className="cg-tasks-table-wrap cg-tasks-desktop-table">
            <table className="cg-tasks-table">
              <thead>
                <tr>
                  {[
                    "Task ID",
                    "Task Title",
                    "Project",
                    "Assigned To",
                    "Priority",
                    "Status",
                    "Start Date",
                    "Due Date",
                    "Progress",
                    "Actions",
                  ].map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((x, idx) => {
                  const isEditingThis = editingRef === x.ref;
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
                          href={`/admin/tasks/${x.ref}`}
                          className="cg-tasks-code-link"
                        >
                          {x.code}
                        </a>
                      </td>

                      <td>
                        <div className="cg-tasks-cell-stack">
                          <a
                            href={`/admin/tasks/${x.ref}`}
                            className="cg-tasks-title-link"
                          >
                            {x.title}
                          </a>
                          <span className="cg-tasks-cell-secondary">
                            {x.taskType}
                          </span>
                        </div>
                      </td>

                      <td>
                        <span className="cg-tasks-cell-primary">
                          {x.project}
                        </span>
                      </td>

                      <td>
                        <div className="cg-tasks-person-cell">
                          <span
                            className={`cg-tasks-avatar ${
                              x.assignee ? "" : "is-unassigned"
                            }`}
                            aria-hidden="true"
                          >
                            {getTaskInitials(x.assignee)}
                          </span>
                          <div className="cg-tasks-cell-stack">
                            <span className="cg-tasks-cell-primary">
                              {x.assignee ?? "Unassigned"}
                            </span>
                            {x.assignee && !x.assignmentCurrent && (
                              <span className="cg-tasks-warn-sub">
                                Assignment not current
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td>
                        <TaskPriorityPill priority={x.priority} />
                      </td>

                      <td>
                        <TaskStatusPill task={x} />
                      </td>

                      <td>
                        <span className="cg-tasks-date-val">
                          {x.startDate ?? "Not set"}
                        </span>
                      </td>

                      <td>
                        <span className="cg-tasks-date-val">
                          {x.dueDate ?? "Not set"}
                        </span>
                      </td>

                      <td>
                        {x.progressPercent != null ? (
                          <div className="cg-tasks-progress-cell">
                            <span className="cg-tasks-progress-pct">
                              {x.progressPercent}%
                            </span>
                            <div
                              className="cg-tasks-progress-track"
                              role="progressbar"
                              aria-label="Recorded task progress"
                              aria-valuenow={x.progressPercent}
                              aria-valuemin={0}
                              aria-valuemax={100}
                            >
                              <div
                                className="cg-tasks-progress-fill"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.max(0, x.progressPercent)
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="cg-tasks-cell-secondary">
                            Not measured
                          </span>
                        )}
                      </td>

                      <td>
                        <div className="cg-tasks-row-actions">
                          <a
                            className="cg-tasks-action-pill"
                            href={`/admin/tasks/${x.ref}`}
                            title={`View ${x.title}`}
                          >
                            <Eye size={13} aria-hidden="true" />
                            <span>View</span>
                          </a>
                          {x.canManage && (
                            <button
                              type="button"
                              className="cg-tasks-action-pill"
                              disabled={locked || Boolean(editingRef)}
                              onClick={() => onEditTask(x.ref)}
                              title={`Edit ${x.title}`}
                            >
                              {isEditingThis ? (
                                <>
                                  <Loader2
                                    size={13}
                                    className="cg-tasks-spin"
                                    aria-hidden="true"
                                  />
                                  <span>Loading…</span>
                                </>
                              ) : (
                                <>
                                  <Pencil size={13} aria-hidden="true" />
                                  <span>Edit</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Presentation (< 768px) */}
          <div className="cg-tasks-mobile-cards">
            {data.items.map((x) => {
              const isEditingThis = editingRef === x.ref;
              return (
                <article key={x.ref} className="cg-tasks-mobile-card">
                  <div className="cg-tasks-mcard-top">
                    <a
                      href={`/admin/tasks/${x.ref}`}
                      className="cg-tasks-code-link"
                    >
                      {x.code}
                    </a>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                      <TaskPriorityPill priority={x.priority} />
                      <TaskStatusPill task={x} />
                    </div>
                  </div>

                  <div className="cg-tasks-cell-stack">
                    <a
                      href={`/admin/tasks/${x.ref}`}
                      className="cg-tasks-title-link"
                    >
                      {x.title}
                    </a>
                    <span className="cg-tasks-cell-secondary">
                      {x.taskType}
                    </span>
                  </div>

                  <div className="cg-tasks-mcard-grid">
                    <div>
                      <small>Project</small>
                      <span>{x.project}</span>
                    </div>
                    <div>
                      <small>Location</small>
                      <span>{x.location || x.branch || "Project default"}</span>
                    </div>
                    <div>
                      <small>Start Date</small>
                      <span>{x.startDate ?? "Not set"}</span>
                    </div>
                    <div>
                      <small>Due Date</small>
                      <span>{x.dueDate ?? "Not set"}</span>
                    </div>
                  </div>

                  {x.progressPercent != null && (
                    <div className="cg-tasks-progress-cell">
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span className="cg-tasks-cell-secondary">Progress</span>
                        <span className="cg-tasks-progress-pct">
                          {x.progressPercent}%
                        </span>
                      </div>
                      <div
                        className="cg-tasks-progress-track"
                        role="progressbar"
                        aria-label="Recorded task progress"
                        aria-valuenow={x.progressPercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="cg-tasks-progress-fill"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, x.progressPercent)
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="cg-tasks-mcard-footer">
                    <div className="cg-tasks-person-cell">
                      <span
                        className={`cg-tasks-avatar ${
                          x.assignee ? "" : "is-unassigned"
                        }`}
                        aria-hidden="true"
                      >
                        {getTaskInitials(x.assignee)}
                      </span>
                      <div className="cg-tasks-cell-stack">
                        <span className="cg-tasks-cell-primary">
                          {x.assignee ?? "Unassigned"}
                        </span>
                        {x.assignee && !x.assignmentCurrent && (
                          <span className="cg-tasks-warn-sub">
                            Assignment not current
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="cg-tasks-row-actions">
                      <a
                        className="cg-tasks-action-pill"
                        href={`/admin/tasks/${x.ref}`}
                      >
                        <Eye size={13} aria-hidden="true" />
                        <span>View</span>
                      </a>
                      {x.canManage && (
                        <button
                          type="button"
                          className="cg-tasks-action-pill"
                          disabled={locked || Boolean(editingRef)}
                          onClick={() => onEditTask(x.ref)}
                        >
                          {isEditingThis ? (
                            <Loader2
                              size={13}
                              className="cg-tasks-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Pencil size={13} aria-hidden="true" />
                          )}
                          <span>{isEditingThis ? "Loading…" : "Edit"}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {data && (data.items.length > 0 || offset > 0) && (
        <div className="cg-tasks-pagination-bar">
          <span>
            {data.items.length > 0
              ? `Showing ${startEntry} to ${endEntry} · Page ${offset / 25 + 1}`
              : `Page ${offset / 25 + 1}`}
          </span>
          <div className="cg-tasks-pagination-btns">
            <button
              type="button"
              className="cg-tasks-btn cg-tasks-btn-secondary cg-tasks-btn-sm"
              disabled={offset === 0 || locked}
              onClick={() => onPageChange(Math.max(0, offset - 25))}
            >
              <ChevronLeft size={14} aria-hidden="true" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              className="cg-tasks-btn cg-tasks-btn-secondary cg-tasks-btn-sm"
              disabled={!data.hasMore || locked}
              onClick={() => onPageChange(offset + 25)}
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

export function TasksHistoryCard({
  data,
  loading,
}: {
  data: CG05TaskList | null;
  loading: boolean;
}) {
  return (
    <section
      className="cg-tasks-card cg-tasks-history-card"
      aria-label="Recent task action history"
    >
      <div className="cg-tasks-card-header">
        <div className="cg-tasks-card-title-group">
          <span className="cg-tasks-title-icon" aria-hidden="true">
            <History size={15} />
          </span>
          <div>
            <h3>Task Action History (Recent)</h3>
            <p className="cg-tasks-history-sub">
              Recorded coordinator and assignee actions. No approval case is
              required for this workflow.
            </p>
          </div>
        </div>
      </div>

      {loading && !data ? (
        <TasksHistorySkeleton rows={3} />
      ) : data?.recent.length ? (
        <>
          <div className="cg-tasks-table-wrap cg-tasks-desktop-table">
            <table className="cg-tasks-table">
              <thead>
                <tr>
                  {[
                    "Task ID",
                    "Task Title",
                    "Action",
                    "Action by",
                    "Action date & time",
                    "Remarks",
                    "View",
                  ].map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.recent.map((x, i) => {
                  const statusMeta =
                    TASK_STATUS_META[x.status] ?? TASK_STATUS_META.DRAFT;
                  return (
                    <tr key={`${x.ref}:${x.at}:${i}`}>
                      <td>
                        <a
                          href={`/admin/tasks/${x.ref}`}
                          className="cg-tasks-code-link"
                        >
                          {x.code}
                        </a>
                      </td>
                      <td>
                        <span className="cg-tasks-cell-primary">{x.title}</span>
                      </td>
                      <td>
                        <span
                          className="cg-tasks-status-badge"
                          style={{
                            color: statusMeta.color,
                            backgroundColor: statusMeta.bg,
                            borderColor: statusMeta.border,
                          }}
                        >
                          {niceTaskLabel(x.action)} · {niceTaskLabel(x.status)}
                        </span>
                      </td>
                      <td>
                        <span className="cg-tasks-cell-primary">{x.actor}</span>
                      </td>
                      <td>
                        <span className="cg-tasks-date-val">
                          {formatTaskStamp(x.at)}
                        </span>
                      </td>
                      <td>
                        <span className="cg-tasks-cell-secondary">
                          {x.reason || "—"}
                        </span>
                      </td>
                      <td>
                        <a
                          className="cg-tasks-action-pill"
                          href={`/admin/tasks/${x.ref}`}
                        >
                          <Eye size={13} aria-hidden="true" />
                          <span>View</span>
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="cg-tasks-mobile-cards" style={{ padding: 0 }}>
            {data.recent.map((x, i) => {
              const statusMeta =
                TASK_STATUS_META[x.status] ?? TASK_STATUS_META.DRAFT;
              return (
                <article
                  key={`${x.ref}:${x.at}:${i}`}
                  className="cg-tasks-mobile-card"
                >
                  <div className="cg-tasks-mcard-top">
                    <a
                      href={`/admin/tasks/${x.ref}`}
                      className="cg-tasks-code-link"
                    >
                      {x.code}
                    </a>
                    <span
                      className="cg-tasks-status-badge"
                      style={{
                        color: statusMeta.color,
                        backgroundColor: statusMeta.bg,
                        borderColor: statusMeta.border,
                      }}
                    >
                      {niceTaskLabel(x.action)} · {niceTaskLabel(x.status)}
                    </span>
                  </div>
                  <span className="cg-tasks-cell-primary">{x.title}</span>
                  <div className="cg-tasks-mcard-grid">
                    <div>
                      <small>Action By</small>
                      <span>{x.actor}</span>
                    </div>
                    <div>
                      <small>Date &amp; Time</small>
                      <span>{formatTaskStamp(x.at)}</span>
                    </div>
                  </div>
                  {x.reason && (
                    <span className="cg-tasks-cell-secondary">{x.reason}</span>
                  )}
                </article>
              );
            })}
          </div>
        </>
      ) : (
        <p className="cg-tasks-panel-empty" style={{ minHeight: 52 }}>
          {data ? "No recorded actions." : "History not confirmed."}
        </p>
      )}
    </section>
  );
}
