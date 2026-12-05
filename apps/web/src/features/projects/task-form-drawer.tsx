"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  ClipboardList,
  Loader2,
  Pencil,
  Search,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type {
  CG05TaskDetail,
  CG05TaskOptions,
} from "@careganga/api-contracts";
import { ClassificationSelect } from "./classification-select";
import { acquireBodyScrollLock } from "./projects-types";
import {
  niceTaskLabel,
  TASK_PRIORITIES,
  validateTaskDraft,
  type TaskDraft,
  type TaskDraftErrors,
  type TaskFormMode,
} from "./tasks-types";

type Props = {
  mode: TaskFormMode | null;
  detail: CG05TaskDetail | null;
  draft: TaskDraft;
  options: CG05TaskOptions | null;
  projectChoices: CG05TaskOptions["projects"];
  optionsBusy: boolean;
  search: string;
  progress: string;
  percent: string;
  reason: string;
  busy: boolean;
  pending: boolean;
  locked: boolean;
  valid: boolean;
  formError: string;
  onClose: () => void;
  onSubmit: (e?: FormEvent) => void;
  onDraftChange: (key: keyof TaskDraft, value: string) => void;
  onSearchChange: (value: string) => void;
  onPercentChange: (value: string) => void;
  onReasonChange: (value: string) => void;
  onOptionAdded: (label: string) => void;
  onOptionError: (message: string) => void;
};

export function TaskFormDrawer({
  mode,
  detail,
  draft,
  options,
  projectChoices,
  optionsBusy,
  search,
  progress,
  percent,
  reason,
  busy,
  pending,
  locked,
  valid,
  formError,
  onClose,
  onSubmit,
  onDraftChange,
  onSearchChange,
  onPercentChange,
  onReasonChange,
  onOptionAdded,
  onOptionError,
}: Props) {
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const drawerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const lockedRef = useRef(locked);

  onCloseRef.current = onClose;
  lockedRef.current = locked;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mode) {
      setTouched({});
      setSubmitAttempted(false);
      return;
    }
    setTouched({});
    setSubmitAttempted(false);

    const prevFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const releaseLock = acquireBodyScrollLock();

    const raf = requestAnimationFrame(() => {
      const el = drawerRef.current;
      if (!el) return;
      const firstInput = el.querySelector<HTMLElement>(
        "input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])"
      );
      (firstInput ?? el).focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (document.querySelector('[data-cg-proj-submodal="true"]')) return;
        if (!lockedRef.current) {
          e.preventDefault();
          onCloseRef.current();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
      if (prevFocused?.isConnected) prevFocused.focus();
    };
  }, [mode]);

  if (!mounted || typeof document === "undefined") return null;

  const markTouched = (field: string) =>
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));

  const errors: TaskDraftErrors = mode
    ? validateTaskDraft(mode, draft, {
        options,
        optionsBusy,
        detail,
        progress,
        percent,
        reason,
      })
    : {};

  const showErr = (field: keyof TaskDraftErrors) => {
    if (!errors[field]) return undefined;
    const immediate =
      (field === "dueDate" && draft.startDate !== "" && draft.dueDate !== "") ||
      (field === "percent" && percent.trim() !== "");
    if (submitAttempted || touched[field] || immediate) {
      return errors[field];
    }
    return undefined;
  };

  const titleText =
    mode === "create"
      ? "Create New Task"
      : mode === "edit"
      ? "Edit Task"
      : mode === "assign"
      ? "Assign Task"
      : progress === "IN_PROGRESS" && detail?.status === "IN_PROGRESS"
      ? "Update Progress"
      : progress
      ? niceTaskLabel(progress)
      : "Update Task";

  const subtitleText =
    mode === "create"
      ? "Assign work to a team member and track it to completion."
      : detail
      ? `${detail.code} · ${detail.title}`
      : "Assign work to a team member and track it to completion.";

  const HeaderIcon =
    mode === "edit"
      ? Pencil
      : mode === "assign"
      ? UserPlus
      : mode === "progress"
      ? TrendingUp
      : ClipboardList;

  const filteredAssignees =
    options?.assignees.filter((x) => x.kind === draft.assigneeKind) ?? [];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    onSubmit(e);
  };

  return createPortal(
    <AnimatePresence>
      {mode && (
        <motion.div
          className="cg-tasks-drawer-backdrop"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !locked) onClose();
          }}
        >
          <motion.section
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cg-tasks-drawer-title"
            className="cg-tasks-drawer"
            initial={reduceMotion ? { opacity: 0 } : { x: "100%" }}
            animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { x: "100%" }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { type: "spring", damping: 32, stiffness: 360 }
            }
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                const items = Array.from(
                  e.currentTarget.querySelectorAll<HTMLElement>(
                    "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]"
                  )
                ).filter((x) => x.tabIndex >= 0 && x.getClientRects().length > 0);
                if (!items.length) {
                  e.preventDefault();
                  return;
                }
                const first = items[0];
                const last = items[items.length - 1];
                if (
                  e.shiftKey &&
                  (document.activeElement === first ||
                    document.activeElement === e.currentTarget)
                ) {
                  e.preventDefault();
                  last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                  e.preventDefault();
                  first.focus();
                }
              }
            }}
          >
            {/* Fixed Sticky Drawer Header */}
            <header className="cg-tasks-drawer-header">
              <div className="cg-tasks-drawer-heading">
                <div className="cg-tasks-drawer-icon" aria-hidden="true">
                  <HeaderIcon size={19} />
                </div>
                <div>
                  <h2 id="cg-tasks-drawer-title">{titleText}</h2>
                  <p>{subtitleText}</p>
                </div>
              </div>
              <button
                type="button"
                className="cg-tasks-icon-close"
                disabled={locked}
                onClick={onClose}
                aria-label="Close drawer"
              >
                <X size={18} />
              </button>
            </header>

            <form
              onSubmit={handleSubmit}
              className="cg-tasks-drawer-form"
              noValidate
            >
              <div className="cg-tasks-drawer-body">
                <fieldset
                  disabled={locked}
                  className="cg-tasks-drawer-fieldset"
                >
                  {(mode === "create" || mode === "edit") && (
                    <>
                      {/* SECTION 1: Task Details */}
                      <div className="cg-tasks-form-section">
                        <div className="cg-tasks-section-head">
                          <ClipboardList size={15} aria-hidden="true" />
                          <h3>Task Details</h3>
                        </div>

                        <div className="cg-tasks-form-grid">
                          <label className="cg-tasks-field is-full">
                            <span className="cg-tasks-field-label">
                              Task Title{" "}
                              <span className="cg-tasks-req-star">*</span>
                            </span>
                            <input
                              type="text"
                              className={`cg-tasks-input ${
                                showErr("title") ? "has-error" : ""
                              }`}
                              required
                              maxLength={160}
                              value={draft.title}
                              placeholder="Enter task title"
                              onChange={(e) =>
                                onDraftChange("title", e.target.value)
                              }
                              onBlur={() => markTouched("title")}
                            />
                            {showErr("title") && (
                              <span
                                className="cg-tasks-field-error"
                                role="alert"
                              >
                                {showErr("title")}
                              </span>
                            )}
                          </label>

                          <label className="cg-tasks-field is-full">
                            <span className="cg-tasks-field-label">
                              Description{" "}
                              <small className="cg-tasks-opt-tag">
                                (optional)
                              </small>
                            </span>
                            <textarea
                              className="cg-tasks-textarea"
                              rows={3}
                              maxLength={2000}
                              value={draft.description}
                              placeholder="Describe task scope, instructions, or deliverables..."
                              onChange={(e) =>
                                onDraftChange("description", e.target.value)
                              }
                            />
                          </label>

                          {mode === "create" && (
                            <label className="cg-tasks-field">
                              <span className="cg-tasks-field-label">
                                Project{" "}
                                <span className="cg-tasks-req-star">*</span>
                              </span>
                              <select
                                className={`cg-tasks-select ${
                                  showErr("projectRef") ? "has-error" : ""
                                }`}
                                required
                                value={draft.projectRef}
                                onChange={(e) =>
                                  onDraftChange("projectRef", e.target.value)
                                }
                                onBlur={() => markTouched("projectRef")}
                              >
                                <option value="">Choose project</option>
                                {projectChoices.map((x) => (
                                  <option key={x.value} value={x.value}>
                                    {x.label}
                                  </option>
                                ))}
                              </select>
                              {showErr("projectRef") && (
                                <span
                                  className="cg-tasks-field-error"
                                  role="alert"
                                >
                                  {showErr("projectRef")}
                                </span>
                              )}
                            </label>
                          )}

                          <div className="cg-tasks-field">
                            <ClassificationSelect
                              kind="taskType"
                              label="Task Type"
                              value={draft.taskType}
                              onChange={(v) => {
                                onDraftChange("taskType", v);
                                markTouched("taskType");
                              }}
                              required
                              modalEditor
                              placeholder="Select…"
                              disabled={locked}
                              onOptionAdded={onOptionAdded}
                              onOptionError={onOptionError}
                              className={`cg-tasks-form-classification${
                                showErr("taskType") ? " is-invalid" : ""
                              }`}
                            />
                            {showErr("taskType") && (
                              <span
                                className="cg-tasks-field-error"
                                role="alert"
                              >
                                {showErr("taskType")}
                              </span>
                            )}
                          </div>

                          <label className="cg-tasks-field">
                            <span className="cg-tasks-field-label">
                              Priority
                            </span>
                            <select
                              className="cg-tasks-select"
                              value={draft.priority}
                              onChange={(e) =>
                                onDraftChange("priority", e.target.value)
                              }
                            >
                              {TASK_PRIORITIES.map((x) => (
                                <option key={x} value={x}>
                                  {niceTaskLabel(x)}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="cg-tasks-field">
                            <span className="cg-tasks-field-label">
                              Location{" "}
                              <small className="cg-tasks-opt-tag">
                                (optional)
                              </small>
                            </span>
                            <input
                              type="text"
                              className="cg-tasks-input"
                              maxLength={250}
                              value={draft.location}
                              placeholder="e.g., Block Field Office"
                              onChange={(e) =>
                                onDraftChange("location", e.target.value)
                              }
                            />
                            <small className="cg-tasks-field-hint">
                              Defaults to project location if blank.
                            </small>
                          </label>
                        </div>
                      </div>

                      {/* SECTION 2: Schedule */}
                      <div className="cg-tasks-form-section">
                        <div className="cg-tasks-section-head">
                          <Calendar size={15} aria-hidden="true" />
                          <h3>Schedule</h3>
                        </div>

                        <div className="cg-tasks-form-grid">
                          <label className="cg-tasks-field">
                            <span className="cg-tasks-field-label">
                              Start Date{" "}
                              <small className="cg-tasks-opt-tag">
                                (optional)
                              </small>
                            </span>
                            <input
                              type="date"
                              className="cg-tasks-input"
                              value={draft.startDate}
                              onChange={(e) =>
                                onDraftChange("startDate", e.target.value)
                              }
                            />
                          </label>

                          <label className="cg-tasks-field">
                            <span className="cg-tasks-field-label">
                              Due Date{" "}
                              <small className="cg-tasks-opt-tag">
                                (optional)
                              </small>
                            </span>
                            <input
                              type="date"
                              className={`cg-tasks-input ${
                                showErr("dueDate") ? "has-error" : ""
                              }`}
                              value={draft.dueDate}
                              onChange={(e) =>
                                onDraftChange("dueDate", e.target.value)
                              }
                              onBlur={() => markTouched("dueDate")}
                            />
                            {showErr("dueDate") && (
                              <span
                                className="cg-tasks-field-error"
                                role="alert"
                              >
                                {showErr("dueDate")}
                              </span>
                            )}
                          </label>
                        </div>
                      </div>
                    </>
                  )}

                  {/* SECTION 3: Assignment (create or assign mode) */}
                  {(mode === "create" || mode === "assign") && (
                    <div className="cg-tasks-form-section">
                      <div className="cg-tasks-section-head">
                        <Users size={15} aria-hidden="true" />
                        <h3>Assignment</h3>
                      </div>

                      <div className="cg-tasks-form-grid">
                        <label className="cg-tasks-field is-full">
                          <span className="cg-tasks-field-label">
                            Assignee Type
                            {mode === "assign" && (
                              <span className="cg-tasks-req-star"> *</span>
                            )}
                          </span>
                          <select
                            className="cg-tasks-select"
                            value={draft.assigneeKind}
                            onChange={(e) =>
                              onDraftChange("assigneeKind", e.target.value)
                            }
                          >
                            {mode === "create" && (
                              <option value="UNASSIGNED">
                                Unassigned draft
                              </option>
                            )}
                            {mode === "assign" && (
                              <option value="UNASSIGNED" disabled>
                                Choose assignee type
                              </option>
                            )}
                            <option value="ACCOUNT">Foundation operator</option>
                            <option value="EMPLOYEE">Current employee</option>
                            <option value="VOLUNTEER">Approved volunteer</option>
                          </select>
                        </label>

                        {draft.assigneeKind !== "UNASSIGNED" && (
                          <>
                            <label className="cg-tasks-field">
                              <span className="cg-tasks-field-label">
                                Find Eligible Assignee
                              </span>
                              <div className="cg-tasks-input-icon-wrap is-left is-right">
                                <Search
                                  size={14}
                                  className="cg-tasks-input-lead-icon"
                                  aria-hidden="true"
                                />
                                <input
                                  type="text"
                                  className="cg-tasks-input"
                                  value={search}
                                  maxLength={80}
                                  placeholder={
                                    draft.projectRef
                                      ? "Filter by name or code..."
                                      : "Select project first"
                                  }
                                  onChange={(e) => {
                                    onSearchChange(e.target.value);
                                    onDraftChange("assigneeRef", "");
                                  }}
                                />
                                {optionsBusy && draft.projectRef && (
                                  <Loader2
                                    size={14}
                                    className="cg-tasks-input-trail-icon cg-tasks-spin"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                            </label>

                            <label className="cg-tasks-field">
                              <span className="cg-tasks-field-label">
                                Assigned To{" "}
                                <span className="cg-tasks-req-star">*</span>
                              </span>
                              <select
                                className={`cg-tasks-select ${
                                  showErr("assigneeRef") ? "has-error" : ""
                                }`}
                                disabled={optionsBusy || !draft.projectRef}
                                value={draft.assigneeRef}
                                onChange={(e) =>
                                  onDraftChange("assigneeRef", e.target.value)
                                }
                                onBlur={() => markTouched("assigneeRef")}
                              >
                                <option value="">
                                  {!draft.projectRef
                                    ? "Choose a project first"
                                    : optionsBusy
                                    ? "Loading current assignees…"
                                    : "Choose assignee"}
                                </option>
                                {filteredAssignees.map((x) => (
                                  <option key={x.value} value={x.value}>
                                    {x.label}
                                  </option>
                                ))}
                              </select>
                              {showErr("assigneeRef") && (
                                <span
                                  className="cg-tasks-field-error"
                                  role="alert"
                                >
                                  {showErr("assigneeRef")}
                                </span>
                              )}
                              {draft.projectRef &&
                                !optionsBusy &&
                                options &&
                                filteredAssignees.length === 0 && (
                                  <small className="cg-tasks-field-hint">
                                    No eligible assignees of this type for the
                                    selected project.
                                  </small>
                                )}
                            </label>
                          </>
                        )}

                        {mode === "assign" && (
                          <label className="cg-tasks-field is-full">
                            <span className="cg-tasks-field-label">
                              Reason (required){" "}
                              <span className="cg-tasks-req-star">*</span>
                            </span>
                            <textarea
                              className={`cg-tasks-textarea ${
                                showErr("reason") ? "has-error" : ""
                              }`}
                              rows={3}
                              maxLength={500}
                              value={reason}
                              placeholder="Explain why this task is being assigned or reassigned (minimum 3 characters)..."
                              onChange={(e) => onReasonChange(e.target.value)}
                              onBlur={() => markTouched("reason")}
                            />
                            {showErr("reason") && (
                              <span
                                className="cg-tasks-field-error"
                                role="alert"
                              >
                                {showErr("reason")}
                              </span>
                            )}
                          </label>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Progress mode */}
                  {mode === "progress" && (
                    <div className="cg-tasks-form-section">
                      <div className="cg-tasks-section-head">
                        <TrendingUp size={15} aria-hidden="true" />
                        <h3>Progress Update</h3>
                      </div>

                      <div className="cg-tasks-form-grid is-single">
                        {progress === "IN_PROGRESS" && (
                          <label className="cg-tasks-field">
                            <span className="cg-tasks-field-label">
                              Progress (%)
                              {detail?.status === "IN_PROGRESS" && (
                                <span className="cg-tasks-req-star"> *</span>
                              )}
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={99}
                              step={1}
                              className={`cg-tasks-input ${
                                showErr("percent") ? "has-error" : ""
                              }`}
                              value={percent}
                              placeholder="Enter 0 to 99"
                              onChange={(e) => onPercentChange(e.target.value)}
                              onBlur={() => markTouched("percent")}
                            />
                            {showErr("percent") && (
                              <span
                                className="cg-tasks-field-error"
                                role="alert"
                              >
                                {showErr("percent")}
                              </span>
                            )}
                          </label>
                        )}

                        <label className="cg-tasks-field">
                          <span className="cg-tasks-field-label">
                            {progress === "CANCELLED" ? (
                              <>
                                Reason (required){" "}
                                <span className="cg-tasks-req-star">*</span>
                              </>
                            ) : (
                              <>
                                Progress note{" "}
                                <small className="cg-tasks-opt-tag">
                                  (optional)
                                </small>
                              </>
                            )}
                          </span>
                          <textarea
                            className={`cg-tasks-textarea ${
                              showErr("reason") ? "has-error" : ""
                            }`}
                            rows={3}
                            maxLength={500}
                            value={reason}
                            placeholder={
                              progress === "CANCELLED"
                                ? "Provide cancellation reason (minimum 3 characters)..."
                                : "Add optional progress remarks..."
                            }
                            onChange={(e) => onReasonChange(e.target.value)}
                            onBlur={() => markTouched("reason")}
                          />
                          {showErr("reason") && (
                            <span
                              className="cg-tasks-field-error"
                              role="alert"
                            >
                              {showErr("reason")}
                            </span>
                          )}
                        </label>
                      </div>
                    </div>
                  )}
                </fieldset>

                {formError && (
                  <div className="cg-tasks-alert-box is-error" role="alert">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>{formError}</span>
                  </div>
                )}

                {pending && (
                  <div className="cg-tasks-alert-box is-warning" role="alert">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>
                      Original outcome unknown. Retry the same request before
                      another change.
                    </span>
                  </div>
                )}
              </div>

              {/* Sticky Non-Overlapping Footer */}
              <footer className="cg-tasks-drawer-footer">
                <button
                  type="button"
                  className="cg-tasks-btn cg-tasks-btn-secondary"
                  disabled={locked}
                  onClick={onClose}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cg-tasks-btn cg-tasks-btn-indigo"
                  disabled={busy || (!pending && !valid)}
                >
                  {busy ? (
                    <>
                      <Loader2
                        size={14}
                        className="cg-tasks-spin"
                        aria-hidden="true"
                      />
                      <span>Confirming…</span>
                    </>
                  ) : pending ? (
                    <span>Retry original request</span>
                  ) : mode === "create" ? (
                    <span>Create Task</span>
                  ) : (
                    <span>Confirm</span>
                  )}
                </button>
              </footer>
            </form>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
