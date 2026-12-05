"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Loader2,
  Lock,
  MapPin,
  Search,
  XCircle,
} from "lucide-react";
import type {
  CG05Option,
  CG05VisitDetail,
  CG05VisitOptions,
} from "@careganga/api-contracts";
import { ClassificationSelect } from "./classification-select";
import {
  acquireVisitBodyScrollLock,
  formatVisitStamp,
  niceLabel,
  validateVisitDraft,
  VISIT_CREATE_STATUSES,
  VISIT_STATUS_META,
  type VisitCommand,
  type VisitDraft,
  type VisitValidationErrors,
} from "./field-visits-types";

type Props = {
  mode: "create" | "edit" | null;
  detail: CG05VisitDetail | null;
  draft: VisitDraft;
  initialDraft: VisitDraft;
  options: CG05VisitOptions | null;
  optionsLoading: boolean;
  formManage: boolean;
  actorSearch: string;
  busy: boolean;
  locked: boolean;
  pending: VisitCommand | null;
  error: string;
  errorField?: string;
  onClose: () => void;
  onDraftChange: (key: keyof VisitDraft, value: string) => void;
  onActorSearchChange: (value: string) => void;
  onSubmit: (e: FormEvent) => void;
  onRetryPending: (cmd: VisitCommand) => void;
};

function mergeFallbackOption(
  list: CG05Option[],
  value: string,
  fallbackLabel?: string | null
): CG05Option[] {
  if (!value || list.some((x) => x.value === value)) return list;
  return [{ value, label: fallbackLabel || "Selected item" }, ...list];
}

export function FieldVisitFormModal({
  mode,
  detail,
  draft,
  initialDraft,
  options,
  optionsLoading,
  formManage,
  actorSearch,
  busy,
  locked,
  pending,
  error,
  errorField,
  onClose,
  onDraftChange,
  onActorSearchChange,
  onSubmit,
  onRetryPending,
}: Props) {
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const modalRef = useRef<HTMLElement | null>(null);
  const continueEditBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedFieldRef = useRef<HTMLElement | null>(null);
  const backdropMouseDownRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDirty = useMemo(() => {
    if (!mode) return false;
    return (Object.keys(draft) as (keyof VisitDraft)[]).some(
      (k) => draft[k] !== initialDraft[k]
    );
  }, [mode, draft, initialDraft]);

  const lockedRef = useRef(locked);
  const isDirtyRef = useRef(isDirty);
  const confirmDiscardRef = useRef(confirmDiscard);
  const onCloseRef = useRef(onClose);

  lockedRef.current = locked;
  isDirtyRef.current = isDirty;
  confirmDiscardRef.current = confirmDiscard;
  onCloseRef.current = onClose;

  const requestClose = () => {
    if (lockedRef.current) return;
    if (isDirtyRef.current && !confirmDiscardRef.current) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onCloseRef.current();
  };

  const handleContinueEditing = () => {
    setConfirmDiscard(false);
    requestAnimationFrame(() => {
      const target = lastFocusedFieldRef.current;
      if (target?.isConnected && modalRef.current?.contains(target)) {
        target.focus();
        return;
      }
      const el = modalRef.current;
      if (el) {
        const firstInput = el.querySelector<HTMLElement>(
          "input:not([disabled]), select:not([disabled]), textarea:not([disabled])"
        );
        (firstInput ?? el).focus();
      }
    });
  };

  const handleDiscardChanges = () => {
    if (lockedRef.current) return;
    setConfirmDiscard(false);
    onCloseRef.current();
  };

  const handleDraftChange = (field: keyof VisitDraft, value: string) => {
    if (confirmDiscardRef.current) setConfirmDiscard(false);
    onDraftChange(field, value);
  };

  const handleSearchChange = (value: string) => {
    if (confirmDiscardRef.current) setConfirmDiscard(false);
    onActorSearchChange(value);
  };

  useEffect(() => {
    if (!mode) {
      setTouched({});
      setSubmitAttempted(false);
      setConfirmDiscard(false);
      lastFocusedFieldRef.current = null;
      return;
    }
    setTouched({});
    setSubmitAttempted(false);
    setConfirmDiscard(false);
    lastFocusedFieldRef.current = null;

    const prevFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const releaseLock = acquireVisitBodyScrollLock();

    const raf = requestAnimationFrame(() => {
      const el = modalRef.current;
      if (el) {
        const firstInput = el.querySelector<HTMLElement>(
          "input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])"
        );
        (firstInput ?? el).focus();
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('[data-cg-proj-submodal="true"]')) return;
      if (lockedRef.current) return;
      e.preventDefault();
      if (isDirtyRef.current && !confirmDiscardRef.current) {
        setConfirmDiscard(true);
        return;
      }
      setConfirmDiscard(false);
      onCloseRef.current();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
      if (prevFocused?.isConnected) prevFocused.focus();
    };
  }, [mode]);

  useEffect(() => {
    if (!confirmDiscard) return;
    const raf = requestAnimationFrame(() => {
      continueEditBtnRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [confirmDiscard]);

  if (!mounted || typeof document === "undefined") return null;

  const markTouched = (field: string) =>
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));

  const errors: VisitValidationErrors = mode
    ? validateVisitDraft(mode, draft, formManage)
    : {};

  const showErr = (field: keyof VisitValidationErrors) => {
    if (!errors[field]) return undefined;
    if (submitAttempted || touched[field]) return errors[field];
    return undefined;
  };

  const hasErrors = Object.keys(errors).length > 0;
  const isAssignmentEditable =
    formManage && (mode === "create" || !detail?.startedAt);

  const projectOpts = mergeFallbackOption(
    options?.projects ?? [],
    draft.projectRef,
    detail?.project
  );
  const volunteerOpts = mergeFallbackOption(
    options?.volunteers ?? [],
    draft.volunteerRef,
    draft.volunteerRef && detail?.volunteerRef === draft.volunteerRef
      ? detail.actor
      : undefined
  );
  const actorOpts = mergeFallbackOption(
    options?.actors ?? [],
    draft.actorRef,
    detail?.actor
  );
  const taskOpts = mergeFallbackOption(
    options?.tasks ?? [],
    draft.taskRef,
    detail?.task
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

  const latestCoordinateCapture =
    detail?.captures
      .slice()
      .reverse()
      .find((c) => c.latitude !== null && c.longitude !== null) ?? null;

  const latDisplay =
    mode === "edit" && detail
      ? latestCoordinateCapture
        ? `${latestCoordinateCapture.latitude!.toFixed(5)} (${
            latestCoordinateCapture.locationProvenance === "DEVICE_GPS"
              ? "Device-reported"
              : niceLabel(latestCoordinateCapture.locationProvenance)
          })`
        : detail.captures.length
        ? "Unavailable (unverified)"
        : "Captured on check-in (with consent)"
      : "Captured on check-in (with consent)";

  const lonDisplay =
    mode === "edit" && detail
      ? latestCoordinateCapture
        ? `${latestCoordinateCapture.longitude!.toFixed(5)}${
            latestCoordinateCapture.accuracyM !== null
              ? ` (±${Math.round(latestCoordinateCapture.accuracyM)} m)`
              : ""
          }`
        : detail.captures.length
        ? "Unavailable (unverified)"
        : "Captured on check-in (with consent)"
      : "Captured on check-in (with consent)";

  const beneficiariesDisplay =
    mode === "edit" && detail
      ? detail.beneficiarySummary?.status === "AVAILABLE"
        ? String(detail.beneficiarySummary.count ?? 0)
        : "Restricted / unavailable"
      : "Linked from assistance cases after save";

  const branchDisplay =
    mode === "edit" && detail
      ? detail.branch ?? "Foundation-wide"
      : draft.projectRef
      ? "Inherited from selected project"
      : "Set by selected project";

  const statusMeta =
    VISIT_STATUS_META[draft.status] ?? VISIT_STATUS_META.DRAFT;

  const submitDisabled =
    locked || (formManage && !options) || hasErrors;

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    if (hasErrors || locked) return;
    setConfirmDiscard(false);
    onSubmit(e);
  };

  return createPortal(
    <AnimatePresence>
      {mode && (
        <motion.div
          className="cg-fv-modal-backdrop"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.18 }}
          onMouseDown={(e) => {
            backdropMouseDownRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            const fromBackdrop = backdropMouseDownRef.current;
            backdropMouseDownRef.current = false;
            if (fromBackdrop && e.target === e.currentTarget) {
              requestClose();
            }
          }}
        >
          <motion.section
            ref={modalRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cg-fv-modal-title"
            aria-describedby="cg-fv-modal-desc"
            className="cg-fv-modal-card"
            initial={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }
            }
            animate={
              reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }
            }
            transition={{
              duration: reduceMotion ? 0 : 0.2,
              ease: [0.16, 1, 0.3, 1],
            }}
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                const nodes = Array.from(
                  e.currentTarget.querySelectorAll<HTMLElement>(
                    "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]"
                  )
                ).filter((x) => x.getClientRects().length > 0);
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
            {/* Header matching Reference 2 */}
            <header className="cg-fv-modal-header">
              <div className="cg-fv-modal-title-group">
                <span className="cg-fv-modal-icon" aria-hidden="true">
                  <MapPin size={19} />
                </span>
                <div>
                  <h2 id="cg-fv-modal-title">
                    {mode === "create" ? "Add Field Visit" : "Edit Field Visit"}
                  </h2>
                  <p id="cg-fv-modal-desc">
                    Record the site, timings and GPS for this visit.
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="cg-fv-modal-close-pill"
                disabled={locked}
                onClick={requestClose}
                aria-label="Close visit form"
              >
                <XCircle size={15} aria-hidden="true" />
                <span>Close</span>
              </button>
            </header>

            <form
              onSubmit={handleFormSubmit}
              className="cg-fv-modal-form"
              noValidate
            >
              <div
                className="cg-fv-modal-body"
                onFocusCapture={(e) => {
                  if (
                    e.target instanceof HTMLInputElement ||
                    e.target instanceof HTMLSelectElement ||
                    e.target instanceof HTMLTextAreaElement
                  ) {
                    lastFocusedFieldRef.current = e.target;
                  }
                }}
              >
                {mode === "edit" && !formManage && (
                  <div className="cg-fv-inline-info" role="status">
                    <Lock size={14} aria-hidden="true" />
                    <span>
                      After check-in (or without management permission), visit plan
                      and assignment are locked. You may update the Visit Report /
                      Notes below.
                    </span>
                  </div>
                )}

                <div className="cg-fv-form-grid">
                  {/* Search helper for Volunteer / Staff */}
                  {isAssignmentEditable && (
                    <label className="cg-fv-field is-full">
                      <span className="cg-fv-field-label">
                        Find Assigned Staff or Approved Volunteers{" "}
                        <small className="cg-fv-opt-tag">(filter list)</small>
                      </span>
                      <div className="cg-fv-input-icon-wrap is-left is-right">
                        <Search
                          size={14}
                          className="cg-fv-input-lead-icon"
                          aria-hidden="true"
                        />
                        <input
                          type="text"
                          className="cg-fv-input"
                          value={actorSearch}
                          maxLength={80}
                          disabled={locked || !draft.projectRef}
                          placeholder={
                            draft.projectRef
                              ? "Search staff name or volunteer number…"
                              : "Select a project first to search assignees"
                          }
                          onChange={(e) => handleSearchChange(e.target.value)}
                        />
                        {optionsLoading && draft.projectRef && (
                          <Loader2
                            size={14}
                            className="cg-fv-input-trail-icon cg-fv-spin"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </label>
                  )}

                  {/* Row 1: Volunteer | Project */}
                  <label className="cg-fv-field">
                    <span className="cg-fv-field-label">
                      Approved Volunteer{" "}
                      <small className="cg-fv-opt-tag">(optional)</small>
                    </span>
                    {isAssignmentEditable ? (
                      <select
                        className="cg-fv-select"
                        value={draft.volunteerRef}
                        disabled={locked || !draft.projectRef}
                        onChange={(e) =>
                          handleDraftChange("volunteerRef", e.target.value)
                        }
                      >
                        <option value="">
                          {draft.projectRef
                            ? "Assign operator or employee"
                            : "Select a project first"}
                        </option>
                        {volunteerOpts.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="cg-fv-readonly-field" aria-readonly="true">
                        <span>
                          {detail?.volunteerRef
                            ? `${detail.actor} (Volunteer)`
                            : "None (staff assignment)"}
                        </span>
                        <Lock size={12} aria-hidden="true" />
                      </div>
                    )}
                  </label>

                  <label className="cg-fv-field">
                    <span className="cg-fv-field-label">
                      Project <span className="cg-fv-req-star">*</span>
                    </span>
                    {formManage ? (
                      <select
                        className={`cg-fv-select ${
                          showErr("projectRef") || errorField === "projectRef"
                            ? "has-error"
                            : ""
                        }`}
                        required
                        value={draft.projectRef}
                        disabled={locked || mode === "edit"}
                        aria-invalid={
                          Boolean(showErr("projectRef") || errorField === "projectRef") ||
                          undefined
                        }
                        onChange={(e) =>
                          handleDraftChange("projectRef", e.target.value)
                        }
                        onBlur={() => markTouched("projectRef")}
                      >
                        <option value="">Not linked to a project</option>
                        {projectOpts.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="cg-fv-readonly-field" aria-readonly="true">
                        <strong>{detail?.project ?? "—"}</strong>
                        <Lock size={12} aria-hidden="true" />
                      </div>
                    )}
                    {showErr("projectRef") && (
                      <span className="cg-fv-field-error" role="alert">
                        {showErr("projectRef")}
                      </span>
                    )}
                  </label>

                  {/* Row 2: Assigned Staff | Linked Task */}
                  <div className="cg-fv-field">
                    <span className="cg-fv-field-label">
                      Assigned Staff <span className="cg-fv-req-star">*</span>
                    </span>
                    {isAssignmentEditable ? (
                      draft.volunteerRef ? (
                        <div className="cg-fv-readonly-field" aria-readonly="true">
                          <span>
                            Verified volunteer account linked (no staff role granted)
                          </span>
                          <Lock size={12} aria-hidden="true" />
                        </div>
                      ) : (
                        <select
                          className={`cg-fv-select ${
                            showErr("actorRef") || errorField === "actorRef"
                              ? "has-error"
                              : ""
                          }`}
                          required
                          value={draft.actorRef}
                          disabled={locked || !draft.projectRef}
                          aria-invalid={
                            Boolean(showErr("actorRef") || errorField === "actorRef") ||
                            undefined
                          }
                          onChange={(e) =>
                            handleDraftChange("actorRef", e.target.value)
                          }
                          onBlur={() => markTouched("actorRef")}
                        >
                          <option value="">
                            {draft.projectRef
                              ? "Select assigned staff"
                              : "Select a project first"}
                          </option>
                          {actorOpts.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      )
                    ) : (
                      <div className="cg-fv-readonly-field" aria-readonly="true">
                        <strong>{detail?.actor ?? "—"}</strong>
                        <Lock size={12} aria-hidden="true" />
                      </div>
                    )}
                    {showErr("actorRef") && (
                      <span className="cg-fv-field-error" role="alert">
                        {showErr("actorRef")}
                      </span>
                    )}
                  </div>

                  <label className="cg-fv-field">
                    <span className="cg-fv-field-label">
                      Linked Task{" "}
                      <small className="cg-fv-opt-tag">(optional)</small>
                    </span>
                    {isAssignmentEditable ? (
                      <select
                        className="cg-fv-select"
                        value={draft.taskRef}
                        disabled={locked || !draft.projectRef || !draft.actorRef}
                        onChange={(e) =>
                          handleDraftChange("taskRef", e.target.value)
                        }
                      >
                        <option value="">None</option>
                        {taskOpts.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="cg-fv-readonly-field" aria-readonly="true">
                        <span>{detail?.task ?? "None"}</span>
                        <Lock size={12} aria-hidden="true" />
                      </div>
                    )}
                  </label>

                  {/* Row 3: State | District */}
                  <label className="cg-fv-field">
                    <span className="cg-fv-field-label">State</span>
                    {formManage ? (
                      <select
                        className={`cg-fv-select ${
                          showErr("stateRef") || errorField === "stateRef"
                            ? "has-error"
                            : ""
                        }`}
                        value={draft.stateRef}
                        disabled={locked}
                        onChange={(e) =>
                          handleDraftChange("stateRef", e.target.value)
                        }
                      >
                        <option value="">Not set</option>
                        {stateOpts.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="cg-fv-readonly-field" aria-readonly="true">
                        <span>{detail?.state ?? "Not set"}</span>
                        <Lock size={12} aria-hidden="true" />
                      </div>
                    )}
                    {showErr("stateRef") && (
                      <span className="cg-fv-field-error" role="alert">
                        {showErr("stateRef")}
                      </span>
                    )}
                  </label>

                  <label className="cg-fv-field">
                    <span className="cg-fv-field-label">District</span>
                    {formManage ? (
                      <select
                        className="cg-fv-select"
                        value={draft.districtRef}
                        disabled={locked || !draft.stateRef}
                        onChange={(e) =>
                          handleDraftChange("districtRef", e.target.value)
                        }
                      >
                        <option value="">
                          {draft.stateRef ? "Not set" : "Select a state first"}
                        </option>
                        {districtOpts.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="cg-fv-readonly-field" aria-readonly="true">
                        <span>{detail?.district ?? "Not set"}</span>
                        <Lock size={12} aria-hidden="true" />
                      </div>
                    )}
                  </label>

                  {/* Row 4: Branch / Location (system-derived) | Site / Village */}
                  <div className="cg-fv-field">
                    <span className="cg-fv-field-label">
                      Branch / Location{" "}
                      <small className="cg-fv-opt-tag">(from project)</small>
                    </span>
                    <div className="cg-fv-readonly-field" aria-readonly="true">
                      <span>{branchDisplay}</span>
                      <Lock size={12} aria-hidden="true" />
                    </div>
                  </div>

                  <label className="cg-fv-field">
                    <span className="cg-fv-field-label">
                      Site / Village <span className="cg-fv-req-star">*</span>
                    </span>
                    <input
                      type="text"
                      className={`cg-fv-input ${
                        showErr("location") || errorField === "location"
                          ? "has-error"
                          : ""
                      }`}
                      required
                      maxLength={250}
                      value={draft.location}
                      disabled={locked || !formManage}
                      placeholder="e.g., Bankura"
                      aria-invalid={
                        Boolean(showErr("location") || errorField === "location") ||
                        undefined
                      }
                      onChange={(e) =>
                        handleDraftChange("location", e.target.value)
                      }
                      onBlur={() => markTouched("location")}
                    />
                    {showErr("location") && (
                      <span className="cg-fv-field-error" role="alert">
                        {showErr("location")}
                      </span>
                    )}
                  </label>

                  {/* Row 5: Visit Type | Status */}
                  <div className="cg-fv-field">
                    {formManage ? (
                      <ClassificationSelect
                        kind="visitType"
                        label="Visit Type"
                        value={draft.visitType}
                        onChange={(v) => {
                          handleDraftChange("visitType", v);
                          markTouched("visitType");
                        }}
                        required
                        modalEditor
                        placeholder="Select visit type"
                        disabled={locked}
                        className={`cg-fv-form-classification${
                          showErr("visitType") || errorField === "visitType"
                            ? " is-invalid"
                            : ""
                        }`}
                      />
                    ) : (
                      <>
                        <span className="cg-fv-field-label">Visit Type</span>
                        <div
                          className="cg-fv-readonly-field"
                          aria-readonly="true"
                        >
                          <span>{detail?.visitType ?? draft.visitType}</span>
                          <Lock size={12} aria-hidden="true" />
                        </div>
                      </>
                    )}
                    {showErr("visitType") && (
                      <span className="cg-fv-field-error" role="alert">
                        {showErr("visitType")}
                      </span>
                    )}
                  </div>

                  <div className="cg-fv-field">
                    <span className="cg-fv-field-label">
                      Status{" "}
                      {mode === "create" && (
                        <span className="cg-fv-req-star">*</span>
                      )}
                    </span>
                    {mode === "create" ? (
                      <select
                        className={`cg-fv-select ${
                          showErr("status") ? "has-error" : ""
                        }`}
                        required
                        value={draft.status}
                        disabled={locked}
                        aria-invalid={Boolean(showErr("status")) || undefined}
                        onChange={(e) => handleDraftChange("status", e.target.value)}
                      >
                        {VISIT_CREATE_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {niceLabel(s)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="cg-fv-readonly-field" aria-readonly="true">
                        <span
                          className="cg-fv-status-badge"
                          style={{
                            color: statusMeta.color,
                            backgroundColor: statusMeta.bg,
                            borderColor: statusMeta.border,
                          }}
                        >
                          {niceLabel(draft.status)}
                        </span>
                        <Lock size={12} aria-hidden="true" />
                      </div>
                    )}
                    {showErr("status") && (
                      <span className="cg-fv-field-error" role="alert">
                        {showErr("status")}
                      </span>
                    )}
                  </div>

                  {/* Row 6: Visit Date & Time (IST) | Beneficiaries Linked */}
                  <label className="cg-fv-field">
                    <span className="cg-fv-field-label">
                      Visit Date &amp; Time (IST){" "}
                      <span className="cg-fv-req-star">*</span>
                    </span>
                    <input
                      type="datetime-local"
                      className={`cg-fv-input ${
                        showErr("plannedAt") || errorField === "plannedAt"
                          ? "has-error"
                          : ""
                      }`}
                      required
                      value={draft.plannedAt}
                      disabled={locked || !formManage}
                      aria-invalid={
                        Boolean(showErr("plannedAt") || errorField === "plannedAt") ||
                        undefined
                      }
                      onChange={(e) =>
                        handleDraftChange("plannedAt", e.target.value)
                      }
                      onBlur={() => markTouched("plannedAt")}
                    />
                    {showErr("plannedAt") && (
                      <span className="cg-fv-field-error" role="alert">
                        {showErr("plannedAt")}
                      </span>
                    )}
                  </label>

                  <div className="cg-fv-field">
                    <span className="cg-fv-field-label">
                      Beneficiaries Linked{" "}
                      <small className="cg-fv-opt-tag">(system)</small>
                    </span>
                    <div className="cg-fv-readonly-field" aria-readonly="true">
                      <span>{beneficiariesDisplay}</span>
                      <Lock size={12} aria-hidden="true" />
                    </div>
                  </div>

                  {/* Row 7: Check-in Time | Check-out Time (System-recorded) */}
                  <div className="cg-fv-field">
                    <span className="cg-fv-field-label">
                      Check-in Time{" "}
                      <small className="cg-fv-opt-tag">(system)</small>
                    </span>
                    <div className="cg-fv-readonly-field" aria-readonly="true">
                      <span>
                        {mode === "edit" && detail?.startedAt
                          ? formatVisitStamp(detail.startedAt)
                          : "Recorded during check-in"}
                      </span>
                      <Lock size={12} aria-hidden="true" />
                    </div>
                  </div>

                  <div className="cg-fv-field">
                    <span className="cg-fv-field-label">
                      Check-out Time{" "}
                      <small className="cg-fv-opt-tag">(system)</small>
                    </span>
                    <div className="cg-fv-readonly-field" aria-readonly="true">
                      <span>
                        {mode === "edit" && detail?.completedAt
                          ? formatVisitStamp(detail.completedAt)
                          : "Recorded during checkout"}
                      </span>
                      <Lock size={12} aria-hidden="true" />
                    </div>
                  </div>

                  {/* Row 8: Latitude | Longitude (Consent-gated) */}
                  <div className="cg-fv-field">
                    <span className="cg-fv-field-label">
                      Latitude{" "}
                      <small className="cg-fv-opt-tag">(GPS capture)</small>
                    </span>
                    <div className="cg-fv-readonly-field" aria-readonly="true">
                      <span>{latDisplay}</span>
                      <Lock size={12} aria-hidden="true" />
                    </div>
                  </div>

                  <div className="cg-fv-field">
                    <span className="cg-fv-field-label">
                      Longitude{" "}
                      <small className="cg-fv-opt-tag">(GPS capture)</small>
                    </span>
                    <div className="cg-fv-readonly-field" aria-readonly="true">
                      <span>{lonDisplay}</span>
                      <Lock size={12} aria-hidden="true" />
                    </div>
                  </div>

                  {/* Row 9: Purpose (full width) */}
                  <label className="cg-fv-field is-full">
                    <span className="cg-fv-field-label">
                      Purpose <span className="cg-fv-req-star">*</span>
                    </span>
                    <textarea
                      className={`cg-fv-textarea ${
                        showErr("purpose") || errorField === "purpose"
                          ? "has-error"
                          : ""
                      }`}
                      rows={2}
                      required
                      maxLength={500}
                      value={draft.purpose}
                      disabled={locked || !formManage}
                      placeholder="e.g., Education Support Program"
                      aria-invalid={
                        Boolean(showErr("purpose") || errorField === "purpose") ||
                        undefined
                      }
                      onChange={(e) => handleDraftChange("purpose", e.target.value)}
                      onBlur={() => markTouched("purpose")}
                    />
                    {showErr("purpose") && (
                      <span className="cg-fv-field-error" role="alert">
                        {showErr("purpose")}
                      </span>
                    )}
                  </label>

                  {/* Row 10: Notes / Visit Report (full width) */}
                  <label className="cg-fv-field is-full">
                    <span className="cg-fv-field-label">
                      Notes / Visit Report
                    </span>
                    <textarea
                      className={`cg-fv-textarea ${
                        showErr("report") || errorField === "report"
                          ? "has-error"
                          : ""
                      }`}
                      rows={3}
                      maxLength={4000}
                      value={draft.report}
                      disabled={locked}
                      placeholder="Observations recorded on site..."
                      aria-invalid={
                        Boolean(showErr("report") || errorField === "report") ||
                        undefined
                      }
                      onChange={(e) => handleDraftChange("report", e.target.value)}
                      onBlur={() => markTouched("report")}
                    />
                    {showErr("report") ? (
                      <span className="cg-fv-field-error" role="alert">
                        {showErr("report")}
                      </span>
                    ) : (
                      <small className="cg-fv-field-hint">
                        Up to 4,000 characters. Completed report is required before
                        submitting for review.
                      </small>
                    )}
                  </label>
                </div>

                {error && (
                  <div className="cg-fv-banner is-error" role="alert">
                    <div className="cg-fv-banner-inner">
                      <AlertCircle size={16} aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  </div>
                )}
              </div>

              {confirmDiscard && (
                <div
                  className="cg-fv-discard-bar"
                  role="alertdialog"
                  aria-label="Unsaved changes confirmation"
                >
                  <div className="cg-fv-discard-copy">
                    <AlertCircle size={16} aria-hidden="true" />
                    <div>
                      <strong>Unsaved changes</strong>
                      <span>
                        Discard your changes or continue editing this visit draft?
                      </span>
                    </div>
                  </div>
                  <div className="cg-fv-discard-actions">
                    <button
                      ref={continueEditBtnRef}
                      type="button"
                      className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
                      disabled={locked}
                      onClick={handleContinueEditing}
                    >
                      Continue Editing
                    </button>
                    <button
                      type="button"
                      className="cg-fv-btn cg-fv-btn-danger cg-fv-btn-sm"
                      disabled={locked}
                      onClick={handleDiscardChanges}
                    >
                      Discard Changes
                    </button>
                  </div>
                </div>
              )}

              {/* Sticky Footer */}
              <footer className="cg-fv-modal-footer">
                {formManage && optionsLoading && (
                  <span className="cg-fv-footer-status" role="status">
                    <Loader2 size={13} className="cg-fv-spin" aria-hidden="true" />
                    <span>Updating options…</span>
                  </span>
                )}
                <div className="cg-fv-modal-footer-actions">
                  <button
                    type="button"
                    className="cg-fv-btn cg-fv-btn-secondary"
                    disabled={locked}
                    onClick={requestClose}
                  >
                    Cancel
                  </button>

                  {pending && (
                    <button
                      type="button"
                      className="cg-fv-btn cg-fv-btn-warning"
                      disabled={busy}
                      onClick={() => onRetryPending(pending)}
                    >
                      {busy ? (
                        <>
                          <Loader2
                            size={14}
                            className="cg-fv-spin"
                            aria-hidden="true"
                          />
                          <span>Checking…</span>
                        </>
                      ) : (
                        <span>Check &amp; Retry</span>
                      )}
                    </button>
                  )}

                  <button
                    type="submit"
                    className="cg-fv-btn cg-fv-btn-indigo"
                    disabled={submitDisabled}
                  >
                    {busy ? (
                      <>
                        <Loader2
                          size={14}
                          className="cg-fv-spin"
                          aria-hidden="true"
                        />
                        <span>
                          {mode === "create" ? "Creating Visit…" : "Saving…"}
                        </span>
                      </>
                    ) : (
                      <span>
                        {mode === "create" ? "Create Visit" : "Save Changes"}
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
