"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Calendar,
  FileText,
  FolderKanban,
  ImagePlus,
  Loader2,
  MapPin,
  Search,
  Tags,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type {
  CG05Option,
  CG05Project,
  CG05ProjectOptions,
} from "@careganga/api-contracts";
import { ClassificationSelect } from "./classification-select";
import {
  acquireBodyScrollLock,
  PROJECT_PRIORITIES,
  STATUS_TRANSITIONS,
  toOptions,
  validateProjectDraft,
  type DraftValidationErrors,
  type ProjectDraft,
  type ProjectFormMode,
} from "./projects-types";

type Props = {
  mode: ProjectFormMode | null;
  targetProject: CG05Project | null;
  draft: ProjectDraft;
  options: CG05ProjectOptions | null;
  optsBusy: boolean;
  verifyingTarget: boolean;
  canManageTarget: boolean | null;
  canUploadCover: boolean;
  ownerSearch: string;
  reason: string;
  nextStatus: string;
  draftCover: File | null;
  coverPreview: string;
  busy: boolean;
  uncertain: boolean;
  formError: string;
  onClose: () => void;
  onSubmit: (e?: FormEvent) => void;
  onFieldChange: (key: keyof ProjectDraft, value: string) => void;
  onOwnerSearchChange: (value: string) => void;
  onReasonChange: (value: string) => void;
  onNextStatusChange: (value: string) => void;
  onCoverSelect: (file: File | null, errorMsg?: string) => void;
  onNotifyOption: (kindLabel: string, addedLabel: string) => void;
  onNotifyOptionError: (message: string) => void;
  focusSection?: "identity" | "objectives" | "location" | null;
};

export function ProjectFormDrawer({
  mode,
  targetProject,
  draft,
  options,
  optsBusy,
  verifyingTarget,
  canManageTarget,
  canUploadCover,
  ownerSearch,
  reason,
  nextStatus,
  draftCover,
  coverPreview,
  busy,
  uncertain,
  formError,
  onClose,
  onSubmit,
  onFieldChange,
  onOwnerSearchChange,
  onReasonChange,
  onNextStatusChange,
  onCoverSelect,
  onNotifyOption,
  onNotifyOptionError,
  focusSection,
}: Props) {
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const drawerRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const locationSectionRef = useRef<HTMLDivElement | null>(null);
  const latInputRef = useRef<HTMLInputElement | null>(null);
  const objectivesInputRef = useRef<HTMLTextAreaElement | null>(null);

  const locked = busy || uncertain;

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
      if (mode === "edit" && focusSection === "location") {
        locationSectionRef.current?.scrollIntoView({
          block: "start",
          behavior: reduceMotion ? "auto" : "smooth",
        });
        (latInputRef.current ?? el).focus();
        return;
      }
      if (mode === "edit" && focusSection === "objectives") {
        objectivesInputRef.current?.scrollIntoView({
          block: "center",
          behavior: reduceMotion ? "auto" : "smooth",
        });
        (objectivesInputRef.current ?? el).focus();
        return;
      }
      const firstInput = el.querySelector<HTMLElement>(
        "input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])"
      );
      (firstInput ?? el).focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (document.querySelector('[data-cg-proj-submodal="true"]')) return;
        if (!locked) {
          e.preventDefault();
          onClose();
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
  }, [mode, locked, onClose, focusSection, reduceMotion]);

  if (!mounted || typeof document === "undefined") return null;

  const markTouched = (field: string) =>
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));

  const errors: DraftValidationErrors = mode
    ? validateProjectDraft(mode, draft, {
        canManageFoundation: options?.canManageFoundation,
        reason,
        nextStatus,
        detailBranchRef: targetProject?.branchRef ?? null,
      })
    : {};

  const showErr = (field: keyof DraftValidationErrors) => {
    if (!errors[field]) return undefined;
    const immediateOnValue =
      (field === "plannedBudget" && draft.plannedBudget.trim() !== "") ||
      (field === "plannedEnd" && draft.plannedEnd !== "") ||
      (field === "code" && draft.code.trim() !== "") ||
      (field === "latitude" && (draft.latitude.trim() !== "" || draft.longitude.trim() !== "")) ||
      (field === "longitude" && (draft.latitude.trim() !== "" || draft.longitude.trim() !== ""));
    if (submitAttempted || touched[field] || immediateOnValue) {
      return errors[field];
    }
    return undefined;
  };

  const hasValidationErrors = Object.keys(errors).length > 0;
  const permissionBlocked =
    (mode === "edit" || mode === "status" || mode === "move") &&
    canManageTarget === false;

  const isSubmitDisabled =
    busy ||
    verifyingTarget ||
    permissionBlocked ||
    (!uncertain &&
      (mode === "status"
        ? !nextStatus || reason.trim().length < 3
        : optsBusy || !options || hasValidationErrors));

  const headerMeta =
    mode === "create"
      ? {
          title: "Create New Project",
          subtitle:
            "Define project identity, location, classification, ownership, and timeline.",
        }
      : mode === "edit"
      ? {
          title: "Edit Project",
          subtitle: targetProject
            ? `Updating ${targetProject.code} · ${targetProject.title}`
            : "Update project configuration and planning details.",
        }
      : mode === "status"
      ? {
          title: "Change Project Status",
          subtitle: targetProject
            ? `Transition lifecycle status for ${targetProject.code}`
            : "Update project status.",
        }
      : {
          title: "Change Project Branch",
          subtitle: targetProject
            ? `Reassign branch and coordinator for ${targetProject.code}`
            : "Reassign project branch.",
        };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    if (!uncertain && hasValidationErrors) return;
    onSubmit(e);
  };

  const renderSelectOptions = (list: CG05Option[], placeholder: string) => (
    <>
      {placeholder && <option value="">{placeholder}</option>}
      {list.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </>
  );

  return createPortal(
    <AnimatePresence>
      {mode && (
        <motion.div
          className="cg-proj-drawer-backdrop"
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
            aria-labelledby="cg-proj-drawer-title"
            className={`cg-proj-drawer is-mode-${mode}`}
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
            <header className="cg-proj-drawer-header">
              <div className="cg-proj-drawer-heading">
                <div className="cg-proj-drawer-icon" aria-hidden="true">
                  <FolderKanban size={19} />
                </div>
                <div>
                  <h2 id="cg-proj-drawer-title">{headerMeta.title}</h2>
                  <p>{headerMeta.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                className="cg-proj-icon-close"
                onClick={onClose}
                disabled={locked}
                aria-label="Close drawer"
              >
                <X size={18} />
              </button>
            </header>

            {/* Scrollable Body + Sticky Footer inside Flex Column Form */}
            <form onSubmit={handleFormSubmit} className="cg-proj-drawer-form" noValidate>
              <div className="cg-proj-drawer-body">
                {verifyingTarget && (
                  <div className="cg-proj-inline-status" role="status">
                    <Loader2 size={14} className="cg-proj-spin" aria-hidden="true" />
                    <span>Loading latest revision &amp; branch permissions…</span>
                  </div>
                )}

                {permissionBlocked && (
                  <div className="cg-proj-alert-box is-error" role="alert">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>
                      Your current role or branch assignment does not permit editing this project.
                    </span>
                  </div>
                )}

                <fieldset
                  disabled={locked || permissionBlocked}
                  className="cg-proj-drawer-fieldset"
                >
                  {mode === "status" ? (
                    <div className="cg-proj-form-section">
                      <div className="cg-proj-section-head">
                        <FolderKanban size={15} aria-hidden="true" />
                        <h3>Status Transition</h3>
                      </div>
                      <div className="cg-proj-form-grid is-single">
                        <label className="cg-proj-field">
                          <span className="cg-proj-field-label">
                            New Status <span className="cg-proj-req-star">*</span>
                          </span>
                          <select
                            className="cg-proj-select"
                            required
                            value={nextStatus}
                            onChange={(e) => onNextStatusChange(e.target.value)}
                            onBlur={() => markTouched("nextStatus")}
                          >
                            <option value="">Choose target status</option>
                            {(
                              STATUS_TRANSITIONS[targetProject?.status ?? ""] ?? []
                            ).map((st) => (
                              <option key={st} value={st}>
                                {toOptions([st])[0]?.label ?? st}
                              </option>
                            ))}
                          </select>
                          {showErr("nextStatus") && (
                            <span className="cg-proj-field-error" role="alert">
                              {showErr("nextStatus")}
                            </span>
                          )}
                        </label>

                        <label className="cg-proj-field">
                          <span className="cg-proj-field-label">
                            Reason <span className="cg-proj-req-star">*</span>
                          </span>
                          <textarea
                            className="cg-proj-textarea"
                            rows={4}
                            required
                            minLength={3}
                            maxLength={500}
                            value={reason}
                            placeholder="Explain why this project status is changing (minimum 3 characters)..."
                            onChange={(e) => onReasonChange(e.target.value)}
                            onBlur={() => markTouched("reason")}
                          />
                          {showErr("reason") && (
                            <span className="cg-proj-field-error" role="alert">
                              {showErr("reason")}
                            </span>
                          )}
                        </label>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* SECTION 1 — Project Identity (create / edit) */}
                      {mode !== "move" && (
                        <div className="cg-proj-form-section">
                          <div className="cg-proj-section-head">
                            <FolderKanban size={15} aria-hidden="true" />
                            <h3>Project Identity</h3>
                          </div>

                          <div className="cg-proj-form-grid">
                            <label className="cg-proj-field is-full">
                              <span className="cg-proj-field-label">
                                Project Name <span className="cg-proj-req-star">*</span>
                              </span>
                              <input
                                type="text"
                                className={`cg-proj-input ${
                                  showErr("title") ? "has-error" : ""
                                }`}
                                required
                                maxLength={160}
                                value={draft.title}
                                placeholder="Rural Healthcare & Eye-Care Program"
                                onChange={(e) => onFieldChange("title", e.target.value)}
                                onBlur={() => markTouched("title")}
                              />
                              {showErr("title") && (
                                <span className="cg-proj-field-error" role="alert">
                                  {showErr("title")}
                                </span>
                              )}
                            </label>

                            {mode === "edit" ? (
                              <div className="cg-proj-field">
                                <span className="cg-proj-field-label">Project Code</span>
                                <div className="cg-proj-readonly-box">
                                  <strong>{draft.code}</strong>
                                </div>
                              </div>
                            ) : (
                              <>
                                <label className="cg-proj-field">
                                  <span className="cg-proj-field-label">
                                    Initial Status{" "}
                                    <span className="cg-proj-req-star">*</span>
                                  </span>
                                  <select
                                    className="cg-proj-select"
                                    required
                                    value={draft.status}
                                    onChange={(e) =>
                                      onFieldChange("status", e.target.value)
                                    }
                                  >
                                    {toOptions(["DRAFT", "PLANNED", "ACTIVE"]).map(
                                      (opt) => (
                                        <option key={opt.value} value={opt.value}>
                                          {opt.label}
                                        </option>
                                      )
                                    )}
                                  </select>
                                </label>

                                <label className="cg-proj-field">
                                  <span className="cg-proj-field-label">
                                    Project Code{" "}
                                    <small className="cg-proj-opt-tag">
                                      (optional)
                                    </small>
                                  </span>
                                  <input
                                    type="text"
                                    className={`cg-proj-input ${
                                      showErr("code") ? "has-error" : ""
                                    }`}
                                    maxLength={40}
                                    value={draft.code}
                                    placeholder="Auto-generated if left blank"
                                    onChange={(e) =>
                                      onFieldChange("code", e.target.value)
                                    }
                                    onBlur={() => markTouched("code")}
                                  />
                                  {showErr("code") ? (
                                    <span className="cg-proj-field-error" role="alert">
                                      {showErr("code")}
                                    </span>
                                  ) : (
                                    <small className="cg-proj-field-hint">
                                      Leave blank to auto-assign PRJ-YYYY-XXXXXX.
                                    </small>
                                  )}
                                </label>
                              </>
                            )}

                            {canUploadCover && (
                              <div className="cg-proj-field is-full">
                                <span className="cg-proj-field-label">
                                  Project Cover Image{" "}
                                  <small className="cg-proj-opt-tag">(optional)</small>
                                </span>
                                <div className="cg-proj-upload-zone">
                                  <input
                                    ref={fileInputRef}
                                    type="file"
                                    id="cg-proj-cover-input"
                                    className="cg-proj-upload-input"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (!f) {
                                        onCoverSelect(null);
                                        return;
                                      }
                                      if (
                                        ![
                                          "image/jpeg",
                                          "image/png",
                                          "image/webp",
                                        ].includes(f.type) ||
                                        f.size < 1 ||
                                        f.size > 10485760
                                      ) {
                                        e.target.value = "";
                                        onCoverSelect(
                                          null,
                                          "Choose a JPEG, PNG or WebP image up to 10 MB."
                                        );
                                        return;
                                      }
                                      onCoverSelect(f);
                                    }}
                                  />
                                  <label
                                    htmlFor="cg-proj-cover-input"
                                    className="cg-proj-upload-trigger"
                                  >
                                    <span
                                      className="cg-proj-upload-badge"
                                      aria-hidden="true"
                                    >
                                      <ImagePlus size={18} />
                                    </span>
                                    <strong>Click to upload Project Cover Image</strong>
                                    <small>PNG, JPG, WEBP · up to 10 MB</small>
                                  </label>

                                  {coverPreview && draftCover && (
                                    <div className="cg-proj-cover-preview">
                                      <img
                                        src={coverPreview}
                                        alt="Local selected cover — not verified"
                                      />
                                      <div className="cg-proj-cover-meta">
                                        <strong>{draftCover.name}</strong>
                                        <small>
                                          {(draftCover.size / 1024).toFixed(0)} KB ·
                                          Pending scanner verification after save
                                        </small>
                                        <button
                                          type="button"
                                          className="cg-proj-cover-remove"
                                          onClick={() => {
                                            if (fileInputRef.current) {
                                              fileInputRef.current.value = "";
                                            }
                                            onCoverSelect(null);
                                          }}
                                        >
                                          <Trash2 size={12} aria-hidden="true" />
                                          <span>Remove image</span>
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* SECTION 2 — Project Description */}
                      {mode !== "move" && (
                        <div className="cg-proj-form-section">
                          <div className="cg-proj-section-head">
                            <FileText size={15} aria-hidden="true" />
                            <h3>Project Description</h3>
                          </div>

                          <div className="cg-proj-form-grid is-single">
                            <label className="cg-proj-field">
                              <span className="cg-proj-field-label">
                                Short Description / Tagline
                              </span>
                              <textarea
                                className="cg-proj-textarea"
                                rows={2}
                                maxLength={500}
                                value={draft.summary}
                                placeholder="Free healthcare and eye-screening support for rural communities."
                                onChange={(e) =>
                                  onFieldChange("summary", e.target.value)
                                }
                              />
                            </label>

                            <label className="cg-proj-field">
                              <span className="cg-proj-field-label">
                                Full Project Description
                              </span>
                              <textarea
                                className="cg-proj-textarea"
                                rows={4}
                                maxLength={4000}
                                value={draft.description}
                                placeholder="Describe the purpose, beneficiaries, planned activities and expected impact..."
                                onChange={(e) =>
                                  onFieldChange("description", e.target.value)
                                }
                              />
                            </label>
                          </div>
                        </div>
                      )}

                      {/* SECTION 3 — Location & Budget */}
                      {mode !== "move" && (
                        <div className="cg-proj-form-section" ref={locationSectionRef}>
                          <div className="cg-proj-section-head">
                            <MapPin size={15} aria-hidden="true" />
                            <h3>Location &amp; Budget</h3>
                          </div>

                          <div className="cg-proj-form-grid">
                            <label className="cg-proj-field">
                              <span className="cg-proj-field-label">Location</span>
                              <input
                                type="text"
                                className="cg-proj-input"
                                maxLength={250}
                                value={draft.location}
                                placeholder="PHC Mushahari, Muzaffarpur"
                                onChange={(e) =>
                                  onFieldChange("location", e.target.value)
                                }
                              />
                            </label>

                            <label className="cg-proj-field">
                              <span className="cg-proj-field-label">
                                Budget Estimate (₹)
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                className={`cg-proj-input ${
                                  showErr("plannedBudget") ? "has-error" : ""
                                }`}
                                maxLength={16}
                                value={draft.plannedBudget}
                                placeholder="Enter estimated project budget"
                                onChange={(e) =>
                                  onFieldChange("plannedBudget", e.target.value)
                                }
                                onBlur={() => markTouched("plannedBudget")}
                              />
                              {showErr("plannedBudget") ? (
                                <span className="cg-proj-field-error" role="alert">
                                  {showErr("plannedBudget")}
                                </span>
                              ) : (
                                <small className="cg-proj-field-hint">
                                  Planning estimate only (INR, up to 2 decimals).
                                </small>
                              )}
                            </label>

                            <label className="cg-proj-field">
                              <span className="cg-proj-field-label">State</span>
                              <select
                                className="cg-proj-select"
                                value={draft.stateRef}
                                onChange={(e) =>
                                  onFieldChange("stateRef", e.target.value)
                                }
                              >
                                {renderSelectOptions(
                                  options?.states ?? [],
                                  "Optional state"
                                )}
                              </select>
                            </label>

                            <label className="cg-proj-field">
                              <span className="cg-proj-field-label">District</span>
                              <select
                                className="cg-proj-select"
                                value={draft.districtRef}
                                disabled={!draft.stateRef}
                                onChange={(e) =>
                                  onFieldChange("districtRef", e.target.value)
                                }
                              >
                                {renderSelectOptions(
                                  options?.districts ?? [],
                                  draft.stateRef
                                    ? "Optional district"
                                    : "Select a state first"
                                )}
                              </select>
                            </label>

                            <label className="cg-proj-field is-full">
                              <span className="cg-proj-field-label">
                                Block / Mandal
                              </span>
                              <select
                                className="cg-proj-select"
                                value={draft.blockRef}
                                disabled={!draft.districtRef}
                                onChange={(e) =>
                                  onFieldChange("blockRef", e.target.value)
                                }
                              >
                                {renderSelectOptions(
                                  options?.blocks ?? [],
                                  draft.districtRef
                                    ? "Optional block"
                                    : "Select a district first"
                                )}
                              </select>
                            </label>

                            <label className="cg-proj-field">
                              <span className="cg-proj-field-label">
                                Latitude <small className="cg-proj-opt-tag">(optional)</small>
                              </span>
                              <input
                                ref={latInputRef}
                                type="text"
                                inputMode="decimal"
                                className={`cg-proj-input ${
                                  showErr("latitude") ? "has-error" : ""
                                }`}
                                maxLength={16}
                                value={draft.latitude}
                                placeholder="e.g., 26.1209"
                                onChange={(e) =>
                                  onFieldChange("latitude", e.target.value)
                                }
                                onBlur={() => markTouched("latitude")}
                              />
                              {showErr("latitude") && (
                                <span className="cg-proj-field-error" role="alert">
                                  {showErr("latitude")}
                                </span>
                              )}
                            </label>

                            <label className="cg-proj-field">
                              <span className="cg-proj-field-label">
                                Longitude <small className="cg-proj-opt-tag">(optional)</small>
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                className={`cg-proj-input ${
                                  showErr("longitude") ? "has-error" : ""
                                }`}
                                maxLength={16}
                                value={draft.longitude}
                                placeholder="e.g., 85.3647"
                                onChange={(e) =>
                                  onFieldChange("longitude", e.target.value)
                                }
                                onBlur={() => markTouched("longitude")}
                              />
                              {showErr("longitude") && (
                                <span className="cg-proj-field-error" role="alert">
                                  {showErr("longitude")}
                                </span>
                              )}
                            </label>
                          </div>
                        </div>
                      )}

                      {/* SECTION 4 — Classification */}
                      {mode !== "move" && (
                        <div className="cg-proj-form-section">
                          <div className="cg-proj-section-head">
                            <Tags size={15} aria-hidden="true" />
                            <h3>Classification</h3>
                          </div>

                          <div className="cg-proj-form-grid is-three">
                            <div className="cg-proj-field">
                              <ClassificationSelect
                                kind="projectCategory"
                                label="Category"
                                value={draft.category}
                                onChange={(v) => {
                                  onFieldChange("category", v);
                                  markTouched("category");
                                }}
                                required
                                disabled={locked}
                                modalEditor
                                className="cg-proj-form-classification"
                                onOptionAdded={(lbl) =>
                                  onNotifyOption("Category", lbl)
                                }
                                onOptionError={onNotifyOptionError}
                              />
                              {showErr("category") && (
                                <span className="cg-proj-field-error" role="alert">
                                  {showErr("category")}
                                </span>
                              )}
                            </div>

                            <label className="cg-proj-field">
                              <span className="cg-proj-field-label">
                                Priority <span className="cg-proj-req-star">*</span>
                              </span>
                              <select
                                className="cg-proj-select"
                                required
                                value={draft.priority}
                                onChange={(e) =>
                                  onFieldChange("priority", e.target.value)
                                }
                              >
                                {toOptions(PROJECT_PRIORITIES).map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <div className="cg-proj-field">
                              <ClassificationSelect
                                kind="fundingSource"
                                label="Funding Source"
                                value={draft.fundingSource}
                                onChange={(v) =>
                                  onFieldChange("fundingSource", v)
                                }
                                disabled={locked}
                                modalEditor
                                className="cg-proj-form-classification"
                                onOptionAdded={(lbl) =>
                                  onNotifyOption("Funding Source", lbl)
                                }
                                onOptionError={onNotifyOptionError}
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* SECTION 5 — Ownership & Branch */}
                      <div className="cg-proj-form-section">
                        <div className="cg-proj-section-head">
                          <Users size={15} aria-hidden="true" />
                          <h3>Ownership &amp; Branch</h3>
                        </div>

                        <div className="cg-proj-form-grid">
                          {mode !== "edit" && (
                            <label className="cg-proj-field is-full">
                              <span className="cg-proj-field-label">
                                Branch / Foundation
                              </span>
                              <select
                                className={`cg-proj-select ${
                                  showErr("branchRef") ? "has-error" : ""
                                }`}
                                value={draft.branchRef}
                                onChange={(e) =>
                                  onFieldChange("branchRef", e.target.value)
                                }
                                onBlur={() => markTouched("branchRef")}
                              >
                                {renderSelectOptions(
                                  [
                                    ...(options?.canManageFoundation
                                      ? [{ value: "", label: "Foundation-wide" }]
                                      : []),
                                    ...(options?.branches ?? []),
                                  ],
                                  options?.canManageFoundation
                                    ? ""
                                    : "Choose branch"
                                )}
                              </select>
                              {showErr("branchRef") && (
                                <span className="cg-proj-field-error" role="alert">
                                  {showErr("branchRef")}
                                </span>
                              )}
                            </label>
                          )}

                          <label className="cg-proj-field">
                            <span className="cg-proj-field-label">
                              Find Project Manager / Director
                            </span>
                            <div className="cg-proj-input-icon-wrap is-left">
                              <Search
                                size={14}
                                className="cg-proj-input-lead-icon"
                                aria-hidden="true"
                              />
                              <input
                                type="text"
                                className="cg-proj-input"
                                value={ownerSearch}
                                placeholder="Filter coordinators by name..."
                                onChange={(e) =>
                                  onOwnerSearchChange(e.target.value)
                                }
                              />
                            </div>
                          </label>

                          <label className="cg-proj-field">
                            <span className="cg-proj-field-label">
                              Project Manager / Director{" "}
                              <span className="cg-proj-req-star">*</span>
                            </span>
                            <select
                              className={`cg-proj-select ${
                                showErr("ownerRef") ? "has-error" : ""
                              }`}
                              required
                              value={draft.ownerRef}
                              onChange={(e) =>
                                onFieldChange("ownerRef", e.target.value)
                              }
                              onBlur={() => markTouched("ownerRef")}
                            >
                              {renderSelectOptions(
                                options?.owners ?? [],
                                "Choose eligible coordinator"
                              )}
                            </select>
                            {showErr("ownerRef") && (
                              <span className="cg-proj-field-error" role="alert">
                                {showErr("ownerRef")}
                              </span>
                            )}
                          </label>

                          {mode !== "move" && (
                            <label className="cg-proj-field is-full">
                              <span className="cg-proj-field-label">
                                Department / Committee
                              </span>
                              <select
                                className="cg-proj-select"
                                value={draft.departmentRef}
                                onChange={(e) =>
                                  onFieldChange("departmentRef", e.target.value)
                                }
                              >
                                {renderSelectOptions(
                                  options?.departments ?? [],
                                  "No department / General"
                                )}
                              </select>
                            </label>
                          )}

                          {optsBusy && (
                            <div className="cg-proj-inline-status is-full" role="status">
                              <Loader2
                                size={13}
                                className="cg-proj-spin"
                                aria-hidden="true"
                              />
                              <span>Loading permitted choices…</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* SECTION 6 — Timeline & Additional Details */}
                      {mode !== "move" && (
                        <div className="cg-proj-form-section">
                          <div className="cg-proj-section-head">
                            <Calendar size={15} aria-hidden="true" />
                            <h3>Timeline &amp; Additional Details</h3>
                          </div>

                          <div className="cg-proj-form-grid">
                            <label className="cg-proj-field">
                              <span className="cg-proj-field-label">
                                Planned Start Date
                              </span>
                              <input
                                type="date"
                                className="cg-proj-input"
                                value={draft.plannedStart}
                                onChange={(e) =>
                                  onFieldChange("plannedStart", e.target.value)
                                }
                              />
                            </label>

                            <label className="cg-proj-field">
                              <span className="cg-proj-field-label">
                                Planned End Date
                              </span>
                              <input
                                type="date"
                                className={`cg-proj-input ${
                                  showErr("plannedEnd") ? "has-error" : ""
                                }`}
                                value={draft.plannedEnd}
                                onChange={(e) =>
                                  onFieldChange("plannedEnd", e.target.value)
                                }
                                onBlur={() => markTouched("plannedEnd")}
                              />
                              {showErr("plannedEnd") && (
                                <span className="cg-proj-field-error" role="alert">
                                  {showErr("plannedEnd")}
                                </span>
                              )}
                            </label>

                            <label className="cg-proj-field is-full">
                              <span className="cg-proj-field-label">Objectives</span>
                              <textarea
                                ref={objectivesInputRef}
                                className="cg-proj-textarea"
                                rows={3}
                                maxLength={4000}
                                value={draft.objectives}
                                placeholder="Outline measurable goals, target beneficiaries, and execution milestones..."
                                onChange={(e) =>
                                  onFieldChange("objectives", e.target.value)
                                }
                              />
                            </label>

                            <label className="cg-proj-field is-full">
                              <span className="cg-proj-field-label">
                                Expected Outcomes
                              </span>
                              <textarea
                                ref={objectivesInputRef}
                                className="cg-proj-textarea"
                                rows={3}
                                maxLength={4000}
                                value={draft.expectedOutcomes}
                                placeholder="Describe expected community impact and measurable outcomes..."
                                onChange={(e) =>
                                  onFieldChange(
                                    "expectedOutcomes",
                                    e.target.value
                                  )
                                }
                              />
                            </label>
                          </div>

                          <p className="cg-proj-drawer-footnote">
                            Optional private preview only. After saving, verify any selected
                            cover image with the original scanner in Project Details. Saving
                            does not publish publicly or post money.
                          </p>
                        </div>
                      )}

                      {mode === "move" && (
                        <div className="cg-proj-form-section">
                          <div className="cg-proj-section-head">
                            <FileText size={15} aria-hidden="true" />
                            <h3>Transfer Audit Reason</h3>
                          </div>
                          <div className="cg-proj-form-grid is-single">
                            <label className="cg-proj-field">
                              <span className="cg-proj-field-label">
                                Reason <span className="cg-proj-req-star">*</span>
                              </span>
                              <textarea
                                className="cg-proj-textarea"
                                rows={4}
                                required
                                minLength={3}
                                maxLength={500}
                                value={reason}
                                placeholder="Explain why this project is moving to the selected branch (minimum 3 characters)..."
                                onChange={(e) => onReasonChange(e.target.value)}
                                onBlur={() => markTouched("reason")}
                              />
                              {showErr("reason") && (
                                <span className="cg-proj-field-error" role="alert">
                                  {showErr("reason")}
                                </span>
                              )}
                            </label>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </fieldset>

                {formError && (
                  <div className="cg-proj-alert-box is-error" role="alert">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>{formError}</span>
                  </div>
                )}

                {uncertain && (
                  <div className="cg-proj-alert-box is-warning" role="status">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>
                      Result unconfirmed. Retry the original request; form fields remain
                      locked to protect idempotency.
                    </span>
                  </div>
                )}
              </div>

              {/* Sticky Drawer Footer */}
              <footer className="cg-proj-drawer-footer">
                <button
                  type="button"
                  className="cg-proj-btn cg-proj-btn-secondary"
                  onClick={onClose}
                  disabled={locked}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`cg-proj-btn ${
                    mode === "create"
                      ? "cg-proj-btn-indigo"
                      : "cg-proj-btn-primary"
                  }`}
                  disabled={isSubmitDisabled}
                >
                  {busy ? (
                    <>
                      <Loader2
                        size={15}
                        className="cg-proj-spin"
                        aria-hidden="true"
                      />
                      <span>Saving…</span>
                    </>
                  ) : uncertain ? (
                    <span>Retry Original Request</span>
                  ) : mode === "create" ? (
                    <span>Create Project</span>
                  ) : mode === "edit" ? (
                    <span>Save Changes</span>
                  ) : (
                    <span>Update Project</span>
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
