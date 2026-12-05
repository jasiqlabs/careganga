"use client";

import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Pencil,
  Play,
  TrendingUp,
  UserPlus,
  XCircle,
} from "lucide-react";
import type { CG05TaskDetail } from "@careganga/api-contracts";
import {
  formatTaskStamp,
  niceTaskLabel,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  type TaskFormMode,
} from "./tasks-types";

type Props = {
  detail: CG05TaskDetail;
  locked: boolean;
  onCloseDetail: () => void;
  onBeginAction: (mode: TaskFormMode, targetProgress?: string) => void;
};

export function TaskDetailView({
  detail,
  locked,
  onCloseDetail,
  onBeginAction,
}: Props) {
  const statusMeta = TASK_STATUS_META[detail.status] ?? TASK_STATUS_META.DRAFT;
  const prioMeta =
    TASK_PRIORITY_META[detail.priority] ?? TASK_PRIORITY_META.NORMAL;

  return (
    <section className="cg-tasks-detail-page" aria-label="Task details">
      <div className="cg-tasks-detail-topbar">
        <div>
          <span className="cg-tasks-detail-crumb">
            Tasks &amp; Assignments / Details
          </span>
          <h1>Task Details</h1>
        </div>
        <button
          type="button"
          className="cg-tasks-btn cg-tasks-btn-secondary cg-tasks-btn-sm"
          disabled={locked}
          onClick={onCloseDetail}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to Tasks</span>
        </button>
      </div>

      <div className="cg-tasks-card cg-tasks-detail-hero">
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="cg-tasks-code-link">{detail.code}</span>
          <span
            className="cg-tasks-status-badge"
            style={{
              color: statusMeta.color,
              backgroundColor: statusMeta.bg,
              borderColor: statusMeta.border,
            }}
          >
            {statusMeta.label}
            {detail.overdue ? " · Overdue" : ""}
          </span>
          <span
            className="cg-tasks-prio-badge"
            style={{
              color: prioMeta.color,
              backgroundColor: prioMeta.bg,
              borderColor: prioMeta.border,
            }}
          >
            {prioMeta.label} priority
          </span>
        </div>
        <h2>{detail.title}</h2>
      </div>

      <div className="cg-tasks-detail-grid">
        <section className="cg-tasks-card cg-tasks-detail-card">
          <h3>Task Information</h3>
          <dl className="cg-tasks-facts">
            {[
              ["Project", detail.project],
              ["Branch", detail.branch ?? "Foundation-wide"],
              ["Task type", detail.taskType],
              ["Location", detail.location || "Not set"],
              ["Assigned to", detail.assignee ?? "Unassigned"],
              ["Start date", detail.startDate ?? "Not set"],
              ["Due date", detail.dueDate ?? "Not set"],
            ].map(([label, val]) => (
              <div key={label} className="cg-tasks-facts-row">
                <dt>{label}</dt>
                <dd>{val}</dd>
              </div>
            ))}
          </dl>

          <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: 12 }}>
            <strong
              style={{
                display: "block",
                fontSize: 12,
                color: "#64748b",
                marginBottom: 6,
              }}
            >
              Description
            </strong>
            <p className="cg-tasks-detail-desc">
              {detail.description || "No description recorded."}
            </p>
          </div>

          {detail.assignmentCurrent &&
            !detail.canProgress &&
            detail.startDate &&
            detail.status === "ASSIGNED" && (
              <div className="cg-tasks-alert-box is-warning" role="status">
                <AlertTriangle size={15} aria-hidden="true" />
                <span>
                  Work can be started when the planned start date and current
                  permissions allow it.
                </span>
              </div>
            )}

          {!detail.assignmentCurrent && detail.assignee && (
            <div className="cg-tasks-alert-box is-error" role="alert">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>Current assignment is not actionable.</span>
            </div>
          )}
        </section>

        <section className="cg-tasks-card cg-tasks-detail-card">
          <h3>Progress &amp; Actions</h3>
          <p className="cg-tasks-detail-metric">
            {detail.progressPercent == null
              ? "Not measured"
              : `${detail.progressPercent}%`}
          </p>
          {detail.progressPercent != null && (
            <div
              className="cg-tasks-progress-track"
              style={{ height: 8 }}
              role="progressbar"
              aria-label="Recorded task progress"
              aria-valuenow={detail.progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="cg-tasks-progress-fill"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(0, detail.progressPercent)
                  )}%`,
                }}
              />
            </div>
          )}

          <div className="cg-tasks-detail-actions">
            {detail.canManage && (
              <>
                <button
                  type="button"
                  className="cg-tasks-btn cg-tasks-btn-secondary cg-tasks-btn-sm"
                  disabled={locked}
                  onClick={() => onBeginAction("edit")}
                >
                  <Pencil size={13} aria-hidden="true" />
                  <span>Edit Task</span>
                </button>
                <button
                  type="button"
                  className="cg-tasks-btn cg-tasks-btn-secondary cg-tasks-btn-sm"
                  disabled={locked}
                  onClick={() => onBeginAction("assign")}
                >
                  <UserPlus size={13} aria-hidden="true" />
                  <span>Assign / Reassign</span>
                </button>
                {detail.status !== "DRAFT" && (
                  <button
                    type="button"
                    className="cg-tasks-btn cg-tasks-btn-danger cg-tasks-btn-sm"
                    disabled={locked}
                    onClick={() => onBeginAction("progress", "CANCELLED")}
                  >
                    <XCircle size={13} aria-hidden="true" />
                    <span>Cancel Task</span>
                  </button>
                )}
              </>
            )}

            {detail.canProgress && detail.status === "ASSIGNED" && (
              <button
                type="button"
                className="cg-tasks-btn cg-tasks-btn-indigo cg-tasks-btn-sm"
                disabled={locked}
                onClick={() => onBeginAction("progress", "IN_PROGRESS")}
              >
                <Play size={13} aria-hidden="true" />
                <span>Start Work</span>
              </button>
            )}

            {detail.canProgress && detail.status === "IN_PROGRESS" && (
              <>
                <button
                  type="button"
                  className="cg-tasks-btn cg-tasks-btn-secondary cg-tasks-btn-sm"
                  disabled={locked}
                  onClick={() => onBeginAction("progress", "IN_PROGRESS")}
                >
                  <TrendingUp size={13} aria-hidden="true" />
                  <span>Update Progress</span>
                </button>
                <button
                  type="button"
                  className="cg-tasks-btn cg-tasks-btn-success cg-tasks-btn-sm"
                  disabled={locked}
                  onClick={() => onBeginAction("progress", "COMPLETED")}
                >
                  <CheckCircle2 size={13} aria-hidden="true" />
                  <span>Complete Task</span>
                </button>
              </>
            )}
          </div>
        </section>
      </div>

      <section className="cg-tasks-card cg-tasks-detail-card">
        <h3>Assignment and Progress History</h3>
        {detail.history.length > 0 ? (
          <ol className="cg-tasks-timeline">
            {detail.history.map((x, i) => {
              const meta = TASK_STATUS_META[x.status] ?? TASK_STATUS_META.DRAFT;
              return (
                <li key={`${x.at}:${i}`} className="cg-tasks-timeline-item">
                  <span
                    className="cg-tasks-timeline-dot"
                    style={{ backgroundColor: meta.dot }}
                    aria-hidden="true"
                  />
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <strong style={{ color: "#0f172a" }}>{x.actor}</strong>
                    <span style={{ color: meta.color, fontWeight: 700 }}>
                      {niceTaskLabel(x.action)} · {niceTaskLabel(x.status)}
                    </span>
                    <span style={{ color: "#64748b", fontSize: 11.5 }}>
                      · {formatTaskStamp(x.at)}
                    </span>
                  </div>
                  {(x.assignee || x.reason) && (
                    <span style={{ color: "#475569" }}>
                      {x.assignee ? `Assignee: ${x.assignee}` : ""}
                      {x.assignee && x.reason ? " · " : ""}
                      {x.reason || ""}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="cg-tasks-cell-secondary">No recorded task events.</p>
        )}
        <p className="cg-tasks-cell-secondary" style={{ margin: 0 }}>
          No visits linked in the current task workflow.
        </p>
      </section>
    </section>
  );
}
