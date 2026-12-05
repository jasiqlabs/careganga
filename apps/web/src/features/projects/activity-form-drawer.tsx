"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Calendar,
  ClipboardList,
  Clock,
  FileText,
  Layers,
  Loader2,
  MapPin,
  Pencil,
  RefreshCw,
  Search,
  User,
  Users,
  XCircle,
} from "lucide-react";
import type {
  CG05ActivityDetail,
  CG05ActivityOptions,
  CG05ActivityStatus,
  CG05Option,
} from "@careganga/api-contracts";
import { ClassificationSelect } from "./classification-select";
import {
  acquireBodyScrollLock,
  ACTIVITY_ASSIGNMENT_TYPES,
  ACTIVITY_CREATE_STATUSES,
  ACTIVITY_STATUS_META,
  isActivityAssignmentValid,
  niceActivityLabel,
  validActivityCount,
  validateActivityDraft,
  type ActivityDraft,
  type ActivityDraftErrors,
  type ActivityFormMode,
} from "./activities-types";

type Props = {
  mode: ActivityFormMode | null;
  detail: CG05ActivityDetail | null;
  draft: ActivityDraft;
  options: CG05ActivityOptions | null;
  optionsLoading: boolean;
  ownerSearch: string;
  target: CG05ActivityStatus;
  reason: string;
  outcome: string;
  reached: string;
  busy: boolean;
  pending: boolean;
  locked: boolean;
  formError: string;
  formField: string;
  onClose: () => void;
  onSubmit: (e?: FormEvent) => void;
  onDraftChange: (key: keyof ActivityDraft, value: string) => void;
  onOwnerSearchChange: (value: string) => void;
  onReasonChange: (value: string) => void;
  onOutcomeChange: (value: string) => void;
  onReachedChange: (value: string) => void;
  onOptionAdded: (kindLabel: string, addedLabel: string) => void;
  onOptionError: (message: string) => void;
};

function mergeFallbackOption(
  list: CG05Option[],
  value: string,
  fallbackLabel?: string | null
): CG05Option[] {
  if (!value || list.some((x) => x.value === value)) return list;
  return [{ value, label: fallbackLabel || "Selected item" }, ...list];
}

export function ActivityFormDrawer({
  mode,
  detail,
  draft,
  options,
  optionsLoading,
  ownerSearch,
  target,
  reason,
  outcome,
  reached,
  busy,
  pending,
  locked,
  formError,
  formField,
  onClose,
  onSubmit,
  onDraftChange,
  onOwnerSearchChange,
  onReasonChange,
  onOutcomeChange,
  onReachedChange,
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

  const errors: ActivityDraftErrors = mode
    ? validateActivityDraft(mode, draft, {
        options,
        targetStatus: target,
        reason,
        reached,
      })
    : {};

  const showErr = (field: keyof ActivityDraftErrors) => {
    if (formField === field && formError) return formError;
    if (!errors[field]) return undefined;
    const immediate =
      field === "scheduledEnd" &&
      draft.scheduledStart !== "" &&
      draft.scheduledEnd !== "";
    if (submitAttempted || touched[field] || immediate) {
      return errors[field];
    }
    return undefined;
  };

  const titleText =
    mode === "status"
      ? `${niceActivityLabel(target)} Activity`
      : mode === "edit"
      ? "Edit Activity"
      : "Create & Assign Activity";

  const subtitleText =
    mode === "create"
      ? "Schedule an activity or field operation and assign it to a team member"
      : detail
      ? `${detail.code} · ${detail.title}`
      : "Update activity details and assignment";

  const HeaderIcon =
    mode === "status"
      ? RefreshCw
      : mode === "edit"
      ? Pencil
      : ClipboardList;

  const projectOpts = mergeFallbackOption(
    options?.projects ?? [],
    draft.projectRef,
    detail?.project
  );
  const branchOpts = mergeFallbackOption(
    options?.branches ?? [],
    draft.branchRef,
    detail?.branch
  );
  const stateOpts = mergeFallbackOption(
    options?.states ?? [],
    draft.stateRef,
    detail?.state
  );
  const districtOpts = mergeFallbackOption(
    options?.districts ?? [],
    draft.districtRef,
    detail?.district
  );
  const blockOpts = mergeFallbackOption(
    options?.blocks ?? [],
    draft.blockRef,
    detail?.block
  );

  const isCoreValid =
    mode === "status"
      ? !(
          (target === "CANCELLED" && reason.trim().length < 3) ||
          (target === "COMPLETED" && !validActivityCount(reached))
        )
      : Boolean(
          options &&
            !optionsLoading &&
            ["ACTIVITY", "EVENT"].includes(draft.kind) &&
            (mode !== "create" ||
              ["DRAFT", "SCHEDULED"].includes(draft.status)) &&
            isActivityAssignmentValid(draft, options) &&
            validActivityCount(draft.beneficiaryTarget) &&
            draft.title.trim().length >= 2 &&
            draft.category.trim() &&
            draft.activityType.trim() &&
            draft.venue.trim().length >= 2 &&
            draft.scheduledStart &&
            draft.scheduledEnd &&
            draft.scheduledStart <= draft.scheduledEnd
        );

  const submitDisabled = busy || (!pending && !isCoreValid);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    if (!pending && !isCoreValid) return;
    onSubmit(e);
  };

  const detailStatusMeta = detail
    ? ACTIVITY_STATUS_META[detail.status] ?? ACTIVITY_STATUS_META.DRAFT
    : ACTIVITY_STATUS_META.DRAFT;
  const targetStatusMeta =
    ACTIVITY_STATUS_META[target] ?? ACTIVITY_STATUS_META.DRAFT;

  return createPortal(
    <AnimatePresence>
      {mode && (
        <motion.div
          className="cg-act-drawer-backdrop"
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
            aria-labelledby="cg-act-drawer-title"
            aria-describedby="cg-act-drawer-desc"
            className="cg-act-drawer"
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
                const nodes = Array.from(
                  e.currentTarget.querySelectorAll<HTMLElement>(
                    "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]"
                  )
                ).filter((x) => x.tabIndex >= 0 && x.getClientRects().length > 0);
                if (!nodes.length) {
                  e.preventDefault();
                  return;
                }
                const first = nodes[0];
                const last = nodes[nodes.length - 1];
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
            {/* Reference-style Sticky Header with Red Close Button */}
            <header className="cg-act-drawer-header">
              <div className="cg-act-drawer-heading">
                <div className="cg-act-drawer-icon" aria-hidden="true">
                  <HeaderIcon size={19} />
                </div>
                <div className="cg-act-drawer-titles">
                  <h2 id="cg-act-drawer-title">{titleText}</h2>
                  <p id="cg-act-drawer-desc">{subtitleText}</p>
                </div>
              </div>

              <button
                type="button"
                className="cg-act-modal-close-pill"
                disabled={locked}
                onClick={onClose}
                aria-label="Close activity drawer"
              >
                <XCircle size={15} aria-hidden="true" />
                <span>Close</span>
              </button>
            </header>

            <form
              onSubmit={handleSubmit}
              className="cg-act-drawer-form"
              noValidate
            >
              <div className="cg-act-drawer-body">
                {mode === "status" ? (
                  <div className="cg-act-form-grid is-single">
                    {detail && (
                      <div className="cg-act-status-summary">
                        <div className="cg-act-status-summary-top">
                          <span className="cg-act-code-link">
                            {detail.code}
                          </span>
                          <strong>{detail.title}</strong>
                        </div>
                        <div className="cg-act-status-transition">
                          <span
                            className="cg-act-status-badge"
                            style={{
                              color: detailStatusMeta.color,
                              backgroundColor: detailStatusMeta.bg,
                              borderColor: detailStatusMeta.border,
                            }}
                          >
                            {niceActivityLabel(detail.status)}
                          </span>
                          <span
                            className="cg-act-transition-arrow"
                            aria-hidden="true"
                          >
                            →
                          </span>
                          <span
                            className="cg-act-status-badge"
                            style={{
                              color: targetStatusMeta.color,
                              backgroundColor: targetStatusMeta.bg,
                              borderColor: targetStatusMeta.border,
                            }}
                          >
                            {niceActivityLabel(target)}
                          </span>
                        </div>
                      </div>
                    )}

                    <label className="cg-act-field">
                      <span className="cg-act-field-label">
                        Reason{" "}
                        {target === "CANCELLED" ? (
                          <span className="cg-act-req-star">*</span>
                        ) : (
                          <small className="cg-act-opt-tag">(optional)</small>
                        )}
                      </span>
                      <textarea
                        className={`cg-act-textarea ${
                          showErr("reason") ? "has-error" : ""
                        }`}
                        rows={3}
                        maxLength={500}
                        disabled={locked}
                        value={reason}
                        placeholder={
                          target === "CANCELLED"
                            ? "Provide a clear reason for cancelling this activity (minimum 3 characters)..."
                            : "Add remarks or operational notes for this status update..."
                        }
                        aria-invalid={Boolean(showErr("reason")) || undefined}
                        onChange={(e) => onReasonChange(e.target.value)}
                        onBlur={() => markTouched("reason")}
                      />
                      {showErr("reason") && (
                        <span className="cg-act-field-error" role="alert">
                          {showErr("reason")}
                        </span>
                      )}
                    </label>

                    {target === "COMPLETED" && (
                      <>
                        <label className="cg-act-field">
                          <span className="cg-act-field-label">
                            Beneficiaries Reached{" "}
                            <small className="cg-act-opt-tag">
                              (optional)
                            </small>
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={2147483647}
                            step={1}
                            className={`cg-act-input ${
                              showErr("reached") ? "has-error" : ""
                            }`}
                            disabled={locked}
                            value={reached}
                            placeholder="e.g., 120"
                            aria-invalid={
                              Boolean(showErr("reached")) || undefined
                            }
                            onChange={(e) => onReachedChange(e.target.value)}
                            onBlur={() => markTouched("reached")}
                          />
                          {showErr("reached") && (
                            <span className="cg-act-field-error" role="alert">
                              {showErr("reached")}
                            </span>
                          )}
                        </label>

                        <label className="cg-act-field">
                          <span className="cg-act-field-label">
                            Outcome{" "}
                            <small className="cg-act-opt-tag">
                              (optional)
                            </small>
                          </span>
                          <textarea
                            className="cg-act-textarea"
                            rows={4}
                            maxLength={2000}
                            disabled={locked}
                            value={outcome}
                            placeholder="Summarize key outcomes, attendance highlights, or deliverables..."
                            onChange={(e) => onOutcomeChange(e.target.value)}
                          />
                        </label>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="cg-act-form-grid">
                    {mode === "edit" && detail?.status === "ONGOING" && (
                      <div
                        className="cg-act-inline-info is-full"
                        role="status"
                      >
                        <AlertCircle size={15} aria-hidden="true" />
                        <span>
                          This activity is currently ongoing. Title, category,
                          schedule, venue, and instructions can be updated while
                          project, kind, and current assignee remain fixed.
                        </span>
                      </div>
                    )}

                    {/* Activity Title / Name */}
                    <label className="cg-act-field is-full">
                      <span className="cg-act-field-label">
                        Activity Title / Name{" "}
                        <span className="cg-act-req-star">*</span>
                      </span>
                      <input
                        type="text"
                        className={`cg-act-input ${
                          showErr("title") ? "has-error" : ""
                        }`}
                        required
                        maxLength={160}
                        disabled={locked}
                        value={draft.title}
                        placeholder="e.g. Health Checkup Camp, Tree Plantation, Volunteer Training"
                        aria-invalid={Boolean(showErr("title")) || undefined}
                        onChange={(e) => onDraftChange("title", e.target.value)}
                        onBlur={() => markTouched("title")}
                      />
                      {showErr("title") && (
                        <span className="cg-act-field-error" role="alert">
                          {showErr("title")}
                        </span>
                      )}
                    </label>

                    {/* Kind | Status */}
                    <label className="cg-act-field">
                      <span className="cg-act-field-label">
                        Kind <span className="cg-act-req-star">*</span>
                      </span>
                      <select
                        className={`cg-act-select ${
                          showErr("kind") ? "has-error" : ""
                        }`}
                        disabled={locked || !options}
                        value={draft.kind}
                        aria-invalid={Boolean(showErr("kind")) || undefined}
                        onChange={(e) => onDraftChange("kind", e.target.value)}
                        onBlur={() => markTouched("kind")}
                      >
                        <option value="ACTIVITY">Activity</option>
                        <option value="EVENT">Event</option>
                      </select>
                      {showErr("kind") && (
                        <span className="cg-act-field-error" role="alert">
                          {showErr("kind")}
                        </span>
                      )}
                    </label>

                    {mode === "create" ? (
                      <label className="cg-act-field">
                        <span className="cg-act-field-label">Status</span>
                        <select
                          className={`cg-act-select ${
                            showErr("status") ? "has-error" : ""
                          }`}
                          disabled={locked || !options}
                          value={draft.status}
                          aria-invalid={Boolean(showErr("status")) || undefined}
                          onChange={(e) =>
                            onDraftChange("status", e.target.value)
                          }
                        >
                          {ACTIVITY_CREATE_STATUSES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                        {showErr("status") && (
                          <span className="cg-act-field-error" role="alert">
                            {showErr("status")}
                          </span>
                        )}
                      </label>
                    ) : (
                      <div className="cg-act-field">
                        <span className="cg-act-field-label">
                          Current Status
                        </span>
                        <div
                          className="cg-act-readonly-field"
                          aria-readonly="true"
                        >
                          <span
                            className="cg-act-status-badge"
                            style={{
                              color: detailStatusMeta.color,
                              backgroundColor: detailStatusMeta.bg,
                              borderColor: detailStatusMeta.border,
                            }}
                          >
                            {niceActivityLabel(draft.status)}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Category | Activity Type */}
                    <div className="cg-act-field">
                      <ClassificationSelect
                        kind="activityCategory"
                        label="Category"
                        value={draft.category}
                        onChange={(v) => {
                          onDraftChange("category", v);
                          markTouched("category");
                        }}
                        required
                        modalEditor
                        placeholder="Select category..."
                        disabled={locked}
                        onOptionAdded={(added) =>
                          onOptionAdded("Category", added)
                        }
                        onOptionError={onOptionError}
                        className={`cg-act-form-classification${
                          showErr("category") ? " is-invalid" : ""
                        }`}
                      />
                      {showErr("category") && (
                        <span className="cg-act-field-error" role="alert">
                          {showErr("category")}
                        </span>
                      )}
                    </div>

                    <div className="cg-act-field">
                      <ClassificationSelect
                        kind="activityType"
                        label="Activity Type"
                        value={draft.activityType}
                        onChange={(v) => {
                          onDraftChange("activityType", v);
                          markTouched("activityType");
                        }}
                        required
                        modalEditor
                        placeholder="Select activity type..."
                        disabled={locked}
                        onOptionAdded={(added) =>
                          onOptionAdded("Activity Type", added)
                        }
                        onOptionError={onOptionError}
                        className={`cg-act-form-classification${
                          showErr("activityType") ? " is-invalid" : ""
                        }`}
                      />
                      {showErr("activityType") && (
                        <span className="cg-act-field-error" role="alert">
                          {showErr("activityType")}
                        </span>
                      )}
                    </div>

                    {/* Project / Program | Program (optional) */}
                    <label className="cg-act-field">
                      <span className="cg-act-field-label">
                        <Layers size={13} aria-hidden="true" />
                        <span>Project / Program</span>
                      </span>
                      <select
                        className={`cg-act-select ${
                          showErr("projectRef") ? "has-error" : ""
                        }`}
                        disabled={locked || !options}
                        value={draft.projectRef}
                        aria-invalid={
                          Boolean(showErr("projectRef")) || undefined
                        }
                        onChange={(e) =>
                          onDraftChange("projectRef", e.target.value)
                        }
                      >
                        <option value="">General (No specific project)</option>
                        {projectOpts.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      {showErr("projectRef") && (
                        <span className="cg-act-field-error" role="alert">
                          {showErr("projectRef")}
                        </span>
                      )}
                    </label>

                    <label className="cg-act-field">
                      <span className="cg-act-field-label">
                        Program{" "}
                        <small className="cg-act-opt-tag">(optional)</small>
                      </span>
                      <input
                        type="text"
                        className="cg-act-input"
                        maxLength={160}
                        disabled={locked}
                        value={draft.program}
                        placeholder="e.g., Clean Ganga Initiative"
                        onChange={(e) =>
                          onDraftChange("program", e.target.value)
                        }
                      />
                    </label>

                    {/* Assignment Type | Find Responsible Person | Assign Work To */}
                    <label
                      className={`cg-act-field ${
                        draft.ownerKind === "UNASSIGNED" ? "is-full" : ""
                      }`}
                    >
                      <span className="cg-act-field-label">Assignment Type</span>
                      <select
                        className="cg-act-select"
                        disabled={locked || !options}
                        value={draft.ownerKind}
                        onChange={(e) =>
                          onDraftChange("ownerKind", e.target.value)
                        }
                      >
                        {ACTIVITY_ASSIGNMENT_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    {draft.ownerKind !== "UNASSIGNED" && (
                      <>
                        <label className="cg-act-field">
                          <span className="cg-act-field-label">
                            Find responsible person
                          </span>
                          <div className="cg-act-input-icon-wrap is-left is-right">
                            <Search
                              size={14}
                              className="cg-act-input-lead-icon"
                              aria-hidden="true"
                            />
                            <input
                              type="text"
                              className="cg-act-input"
                              disabled={locked}
                              maxLength={80}
                              value={ownerSearch}
                              placeholder="Search by name or volunteer ID..."
                              onChange={(e) =>
                                onOwnerSearchChange(e.target.value)
                              }
                            />
                            {optionsLoading && (
                              <Loader2
                                size={14}
                                className="cg-act-input-trail-icon cg-act-spin"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        </label>

                        {draft.ownerKind === "VOLUNTEER" ? (
                          <label className="cg-act-field is-full">
                            <span className="cg-act-field-label">
                              <User size={13} aria-hidden="true" />
                              <span>
                                Assign Work To (Volunteer){" "}
                                <span className="cg-act-req-star">*</span>
                              </span>
                            </span>
                            <select
                              className={`cg-act-select ${
                                showErr("volunteerRef") ? "has-error" : ""
                              }`}
                              disabled={locked || !options}
                              value={draft.volunteerRef}
                              aria-invalid={
                                Boolean(showErr("volunteerRef")) || undefined
                              }
                              onChange={(e) =>
                                onDraftChange("volunteerRef", e.target.value)
                              }
                              onBlur={() => markTouched("volunteerRef")}
                            >
                              <option value="">
                                {optionsLoading && !options
                                  ? "Loading volunteers..."
                                  : "Choose approved volunteer"}
                              </option>
                              {(options?.volunteers ?? []).map((v) => (
                                <option key={v.value} value={v.value}>
                                  {v.label}
                                </option>
                              ))}
                            </select>
                            {showErr("volunteerRef") && (
                              <span className="cg-act-field-error" role="alert">
                                {showErr("volunteerRef")}
                              </span>
                            )}
                            {options &&
                              !optionsLoading &&
                              !(options.volunteers?.length ?? 0) && (
                                <small className="cg-act-field-hint">
                                  No eligible volunteers found for the selected
                                  branch/search.
                                </small>
                              )}
                          </label>
                        ) : (
                          <label className="cg-act-field is-full">
                            <span className="cg-act-field-label">
                              <User size={13} aria-hidden="true" />
                              <span>
                                Assign Work To (Staff){" "}
                                <span className="cg-act-req-star">*</span>
                              </span>
                            </span>
                            <select
                              className={`cg-act-select ${
                                showErr("ownerRef") ? "has-error" : ""
                              }`}
                              disabled={locked || !options}
                              value={draft.ownerRef}
                              aria-invalid={
                                Boolean(showErr("ownerRef")) || undefined
                              }
                              onChange={(e) =>
                                onDraftChange("ownerRef", e.target.value)
                              }
                              onBlur={() => markTouched("ownerRef")}
                            >
                              <option value="">
                                {optionsLoading && !options
                                  ? "Loading staff..."
                                  : !options?.canManageFoundation &&
                                    !draft.projectRef &&
                                    !draft.branchRef
                                  ? "Select a branch first"
                                  : "Choose staff member"}
                              </option>
                              {(options?.owners ?? []).map((v) => (
                                <option key={v.value} value={v.value}>
                                  {v.label}
                                </option>
                              ))}
                            </select>
                            {showErr("ownerRef") && (
                              <span className="cg-act-field-error" role="alert">
                                {showErr("ownerRef")}
                              </span>
                            )}
                          </label>
                        )}
                      </>
                    )}

                    {/* Dedicated Geographic Location & Venue Section */}
                    <section
                      className="cg-act-geo-box is-full"
                      aria-label="Geographic Location and Venue"
                    >
                      <div className="cg-act-geo-header">
                        <MapPin size={14} aria-hidden="true" />
                        <h3>Geographic Location &amp; Venue</h3>
                      </div>

                      <div className="cg-act-geo-grid">
                        <label className="cg-act-field">
                          <span className="cg-act-field-label">
                            Branch / Location
                            {draft.projectRef && (
                              <small className="cg-act-opt-tag">
                                {" "}
                                (from project)
                              </small>
                            )}
                          </span>
                          <select
                            className={`cg-act-select ${
                              showErr("branchRef") ? "has-error" : ""
                            }`}
                            disabled={locked || !options || !!draft.projectRef}
                            value={draft.branchRef}
                            aria-invalid={
                              Boolean(showErr("branchRef")) || undefined
                            }
                            onChange={(e) =>
                              onDraftChange("branchRef", e.target.value)
                            }
                            onBlur={() => markTouched("branchRef")}
                          >
                            <option value="">
                              {options?.canManageFoundation
                                ? "Foundation-wide"
                                : "Choose branch"}
                            </option>
                            {branchOpts.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          {showErr("branchRef") && (
                            <span className="cg-act-field-error" role="alert">
                              {showErr("branchRef")}
                            </span>
                          )}
                        </label>

                        <label className="cg-act-field">
                          <span className="cg-act-field-label">State</span>
                          <select
                            className={`cg-act-select ${
                              showErr("stateRef") ? "has-error" : ""
                            }`}
                            disabled={locked || !options}
                            value={draft.stateRef}
                            aria-invalid={
                              Boolean(showErr("stateRef")) || undefined
                            }
                            onChange={(e) =>
                              onDraftChange("stateRef", e.target.value)
                            }
                          >
                            <option value="">Not set</option>
                            {stateOpts.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          {showErr("stateRef") && (
                            <span className="cg-act-field-error" role="alert">
                              {showErr("stateRef")}
                            </span>
                          )}
                        </label>

                        <label className="cg-act-field">
                          <span className="cg-act-field-label">District</span>
                          <select
                            className={`cg-act-select ${
                              showErr("districtRef") ? "has-error" : ""
                            }`}
                            disabled={locked || !options || !draft.stateRef}
                            value={draft.districtRef}
                            onChange={(e) =>
                              onDraftChange("districtRef", e.target.value)
                            }
                          >
                            <option value="">
                              {draft.stateRef
                                ? "Not set"
                                : "Select state first"}
                            </option>
                            {districtOpts.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          {showErr("districtRef") && (
                            <span className="cg-act-field-error" role="alert">
                              {showErr("districtRef")}
                            </span>
                          )}
                        </label>

                        <label className="cg-act-field">
                          <span className="cg-act-field-label">
                            Block / Mandal
                          </span>
                          <select
                            className={`cg-act-select ${
                              showErr("blockRef") ? "has-error" : ""
                            }`}
                            disabled={locked || !options || !draft.districtRef}
                            value={draft.blockRef}
                            onChange={(e) =>
                              onDraftChange("blockRef", e.target.value)
                            }
                          >
                            <option value="">
                              {draft.districtRef
                                ? "Not set"
                                : "Select district first"}
                            </option>
                            {blockOpts.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          {showErr("blockRef") && (
                            <span className="cg-act-field-error" role="alert">
                              {showErr("blockRef")}
                            </span>
                          )}
                        </label>

                        <label className="cg-act-field is-full">
                          <span className="cg-act-field-label">
                            Venue / Facility / Landmark{" "}
                            <span className="cg-act-req-star">*</span>
                          </span>
                          <input
                            type="text"
                            className={`cg-act-input ${
                              showErr("venue") ? "has-error" : ""
                            }`}
                            required
                            maxLength={250}
                            disabled={locked}
                            value={draft.venue}
                            placeholder="e.g. Bantwal Centre, Community Hall, Govt School Ground"
                            aria-invalid={
                              Boolean(showErr("venue")) || undefined
                            }
                            onChange={(e) =>
                              onDraftChange("venue", e.target.value)
                            }
                            onBlur={() => markTouched("venue")}
                          />
                          {showErr("venue") && (
                            <span className="cg-act-field-error" role="alert">
                              {showErr("venue")}
                            </span>
                          )}
                        </label>
                      </div>
                    </section>

                    {/* Schedule & Beneficiary Target */}
                    <label className="cg-act-field">
                      <span className="cg-act-field-label">
                        <Calendar size={13} aria-hidden="true" />
                        <span>
                          Scheduled Start (IST){" "}
                          <span className="cg-act-req-star">*</span>
                        </span>
                      </span>
                      <input
                        type="datetime-local"
                        className={`cg-act-input ${
                          showErr("scheduledStart") ? "has-error" : ""
                        }`}
                        required
                        disabled={locked}
                        value={draft.scheduledStart}
                        aria-invalid={
                          Boolean(showErr("scheduledStart")) || undefined
                        }
                        onChange={(e) =>
                          onDraftChange("scheduledStart", e.target.value)
                        }
                        onBlur={() => markTouched("scheduledStart")}
                      />
                      {showErr("scheduledStart") && (
                        <span className="cg-act-field-error" role="alert">
                          {showErr("scheduledStart")}
                        </span>
                      )}
                    </label>

                    <label className="cg-act-field">
                      <span className="cg-act-field-label">
                        <Clock size={13} aria-hidden="true" />
                        <span>
                          Scheduled End (IST){" "}
                          <span className="cg-act-req-star">*</span>
                        </span>
                      </span>
                      <input
                        type="datetime-local"
                        className={`cg-act-input ${
                          showErr("scheduledEnd") ? "has-error" : ""
                        }`}
                        required
                        disabled={locked}
                        value={draft.scheduledEnd}
                        aria-invalid={
                          Boolean(showErr("scheduledEnd")) || undefined
                        }
                        onChange={(e) =>
                          onDraftChange("scheduledEnd", e.target.value)
                        }
                        onBlur={() => markTouched("scheduledEnd")}
                      />
                      {showErr("scheduledEnd") && (
                        <span className="cg-act-field-error" role="alert">
                          {showErr("scheduledEnd")}
                        </span>
                      )}
                    </label>

                    <label className="cg-act-field is-full">
                      <span className="cg-act-field-label">
                        <Users size={13} aria-hidden="true" />
                        <span>
                          Beneficiary Target{" "}
                          <small className="cg-act-opt-tag">(optional)</small>
                        </span>
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={2147483647}
                        step={1}
                        className={`cg-act-input ${
                          showErr("beneficiaryTarget") ? "has-error" : ""
                        }`}
                        disabled={locked}
                        value={draft.beneficiaryTarget}
                        placeholder="0"
                        aria-invalid={
                          Boolean(showErr("beneficiaryTarget")) || undefined
                        }
                        onChange={(e) =>
                          onDraftChange("beneficiaryTarget", e.target.value)
                        }
                        onBlur={() => markTouched("beneficiaryTarget")}
                      />
                      {showErr("beneficiaryTarget") && (
                        <span className="cg-act-field-error" role="alert">
                          {showErr("beneficiaryTarget")}
                        </span>
                      )}
                    </label>

                    {/* Description & Assignment Instructions */}
                    <label className="cg-act-field is-full">
                      <span className="cg-act-field-label">
                        <FileText size={13} aria-hidden="true" />
                        <span>Description &amp; Assignment Instructions</span>
                      </span>
                      <textarea
                        rows={4}
                        maxLength={4000}
                        className="cg-act-textarea"
                        disabled={locked}
                        value={draft.description}
                        placeholder="Outline objectives, task steps, required materials, or notes for the assigned team member..."
                        onChange={(e) =>
                          onDraftChange("description", e.target.value)
                        }
                      />
                    </label>
                  </div>
                )}

                {formError && (
                  <div className="cg-act-alert-box is-error" role="alert">
                    <AlertCircle size={15} aria-hidden="true" />
                    <span>{formError}</span>
                  </div>
                )}

                {pending && (
                  <div className="cg-act-alert-box is-warning" role="status">
                    <AlertCircle size={15} aria-hidden="true" />
                    <span>
                      Result unconfirmed. Retry the same request to check the
                      outcome without creating duplicates.
                    </span>
                  </div>
                )}
              </div>

              {/* Sticky Footer matching Reference 2 */}
              <footer className="cg-act-drawer-footer">
                {mode !== "status" && optionsLoading && (
                  <span className="cg-act-footer-status" role="status">
                    <Loader2
                      size={13}
                      className="cg-act-spin"
                      aria-hidden="true"
                    />
                    <span>Updating options…</span>
                  </span>
                )}

                <div className="cg-act-drawer-footer-actions">
                  <button
                    type="button"
                    className="cg-act-btn cg-act-btn-secondary"
                    disabled={locked}
                    onClick={onClose}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className={`cg-act-btn ${
                      pending ? "cg-act-btn-warning" : "cg-act-btn-indigo"
                    }`}
                    disabled={submitDisabled}
                  >
                    {busy ? (
                      <>
                        <Loader2
                          size={14}
                          className="cg-act-spin"
                          aria-hidden="true"
                        />
                        <span>
                          {pending
                            ? "Checking…"
                            : mode === "create"
                            ? "Saving…"
                            : "Updating…"}
                        </span>
                      </>
                    ) : (
                      <span>
                        {pending
                          ? "Check & Retry"
                          : mode === "create"
                          ? "Save & Assign"
                          : mode === "edit"
                          ? "Save Changes"
                          : "Confirm Update"}
                      </span>
                    )}
                  </button>
                </div>
              </footer>
            </form>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
