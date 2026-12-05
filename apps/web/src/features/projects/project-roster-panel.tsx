"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  HeartHandshake,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { acquireBodyScrollLock, getInitials } from "./projects-types";

export type RosterKind = "ACCOUNT" | "EMPLOYEE" | "VOLUNTEER";

export type RosterItem = {
  ref: string;
  kind: RosterKind;
  sourceRef: string;
  name: string;
  personCode: string | null;
  role: string;
  active: boolean;
};

export type RosterPage = {
  items: RosterItem[];
  hasMore: boolean;
};

type Option = { value: string; label: string; kind: RosterKind };

type Command = {
  requestKey: string;
  action: "ASSIGN" | "REMOVE";
  kind?: RosterKind;
  sourceRef?: string;
  role?: string;
  assignmentRef?: string;
};

function parseOptionLabel(opt: Option): { name: string; code: string | null } {
  const parts = opt.label.split(" · ");
  if (parts.length >= 2) {
    const code = parts[parts.length - 1]?.trim() || null;
    const name = parts.slice(0, -1).join(" · ").trim();
    return { name: name || opt.label, code };
  }
  return { name: opt.label, code: null };
}

function kindDisplay(kind: RosterKind): string {
  if (kind === "EMPLOYEE") return "Employee";
  if (kind === "VOLUNTEER") return "Volunteer";
  return "Operator";
}

/* ==========================================================================
   ASSIGN TEAM MEMBER / VOLUNTEER MODAL (Matches reference bottom-left modal)
   ========================================================================== */

export function ProjectAssignRosterModal({
  open,
  projectRef,
  projectCode,
  projectTitle,
  initialFilter = "ALL",
  onClose,
  onAssigned,
}: {
  open: boolean;
  projectRef: string;
  projectCode: string;
  projectTitle: string;
  initialFilter?: "ALL" | RosterKind;
  onClose: () => void;
  onAssigned: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [filterKind, setFilterKind] = useState<"ALL" | RosterKind>(initialFilter);
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState<Option[]>([]);
  const [optsBusy, setOptsBusy] = useState(false);
  const [optsError, setOptsError] = useState("");
  const [selectedOpt, setSelectedOpt] = useState<Option | null>(null);
  const [role, setRole] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");

  const command = useRef<Command | null>(null);
  const running = useRef(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const locked = busy || uncertain;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      setSearch("");
      setSelectedOpt(null);
      setRole("");
      setError("");
      setOptsError("");
      setUncertain(false);
      command.current = null;
      return;
    }
    setFilterKind(initialFilter);
    setSelectedOpt(null);
    setRole("");
    setError("");
    setUncertain(false);
    command.current = null;

    const releaseLock = acquireBodyScrollLock();
    const raf = requestAnimationFrame(() => searchInputRef.current?.focus());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !locked) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [open, initialFilter, locked, onClose]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setOptsBusy(true);
    setOptsError("");
    const timer = setTimeout(() => {
      void fetch(
        "/api/project-tasks/options?" +
          new URLSearchParams({ projectRef, q: search }),
        { cache: "no-store" }
      )
        .then(async (r) => {
          if (!r.ok) throw Error();
          return (await r.json()) as { assignees: Option[] };
        })
        .then((v) => {
          if (live) setOptions(v.assignees ?? []);
        })
        .catch(() => {
          if (live) setOptsError("Eligible directory unavailable.");
        })
        .finally(() => {
          if (live) setOptsBusy(false);
        });
    }, 180);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [open, projectRef, search]);

  const filteredOptions = useMemo(() => {
    if (filterKind === "ALL") return options;
    return options.filter((o) => o.kind === filterKind);
  }, [options, filterKind]);

  const submitAssign = async () => {
    if (running.current) return;
    if (!command.current) {
      if (!selectedOpt || !role.trim()) return;
      command.current = {
        requestKey: crypto.randomUUID(),
        action: "ASSIGN",
        kind: selectedOpt.kind,
        sourceRef: selectedOpt.value,
        role: role.trim(),
      };
    }
    running.current = true;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/projects/${projectRef}/roster`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(command.current),
      });
      if (!r.ok) {
        if (r.status < 500) {
          command.current = null;
          setUncertain(false);
        }
        throw Error(
          r.status >= 500
            ? "Result unconfirmed. Retry original action."
            : "Assignment not accepted. Refresh and check eligibility."
        );
      }
      command.current = null;
      setUncertain(false);
      onAssigned();
      onClose();
    } catch (e) {
      if (command.current) setUncertain(true);
      setError(e instanceof Error ? e.message : "Assignment unavailable.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="cg-proj-modal-backdrop"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.16 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !locked) onClose();
          }}
        >
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="cg-pd-roster-modal-title"
            className="cg-proj-modal-card cg-pd-modal-xl"
            initial={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }
            }
            animate={
              reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }
            }
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
          >
            <header className="cg-proj-modal-header">
              <div className="cg-proj-modal-title-group">
                <span className="cg-proj-modal-icon" aria-hidden="true">
                  <UserPlus size={18} />
                </span>
                <div>
                  <h3 id="cg-pd-roster-modal-title">
                    {filterKind === "VOLUNTEER"
                      ? `Assign Volunteer — ${projectTitle} (${projectCode})`
                      : `Add Team Member — ${projectTitle} (${projectCode})`}
                  </h3>
                  <p>
                    Search and select eligible staff, operators, or volunteers to
                    assign to this project. Project roles do not grant login or
                    system permissions.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="cg-proj-icon-close"
                disabled={locked}
                onClick={onClose}
                aria-label="Close assignment modal"
              >
                <X size={16} />
              </button>
            </header>

            <div className="cg-proj-modal-body cg-pd-roster-modal-body">
              <div className="cg-proj-input-icon-wrap is-left">
                <Search
                  size={14}
                  className="cg-proj-input-lead-icon"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  className="cg-proj-input"
                  maxLength={80}
                  disabled={locked}
                  value={search}
                  placeholder="Search eligible person by Name or ID..."
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setSelectedOpt(null);
                  }}
                />
              </div>

              <div
                className="cg-pd-pill-tabs"
                role="tablist"
                aria-label="Filter eligible directory by type"
              >
                {(
                  [
                    { key: "ALL", label: "All" },
                    { key: "EMPLOYEE", label: "Employees" },
                    { key: "VOLUNTEER", label: "Volunteers" },
                    { key: "ACCOUNT", label: "Foundation Operators" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={filterKind === t.key}
                    disabled={locked}
                    className={`cg-pd-pill-tab ${
                      filterKind === t.key ? "is-active" : ""
                    }`}
                    onClick={() => {
                      setFilterKind(t.key);
                      if (
                        selectedOpt &&
                        t.key !== "ALL" &&
                        selectedOpt.kind !== t.key
                      ) {
                        setSelectedOpt(null);
                      }
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {optsBusy ? (
                <div className="cg-proj-inline-status" role="status">
                  <Loader2
                    size={14}
                    className="cg-proj-spin"
                    aria-hidden="true"
                  />
                  <span>Loading eligible directory…</span>
                </div>
              ) : optsError ? (
                <div className="cg-proj-alert-box is-error" role="alert">
                  <AlertCircle size={15} aria-hidden="true" />
                  <span>{optsError}</span>
                </div>
              ) : filteredOptions.length === 0 ? (
                <div className="cg-pd-empty-inline">
                  <Users size={20} aria-hidden="true" />
                  <span>No eligible people match this search and filter.</span>
                </div>
              ) : (
                <div className="cg-pd-directory-list" role="listbox" aria-label="Eligible people">
                  {filteredOptions.map((opt) => {
                    const parsed = parseOptionLabel(opt);
                    const isSelected =
                      selectedOpt?.value === opt.value &&
                      selectedOpt?.kind === opt.kind;
                    return (
                      <button
                        key={`${opt.kind}:${opt.value}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={locked}
                        className={`cg-pd-directory-row ${
                          isSelected ? "is-selected" : ""
                        }`}
                        onClick={() => setSelectedOpt(opt)}
                      >
                        <span className="cg-pd-dir-check" aria-hidden="true">
                          {isSelected && <Check size={12} />}
                        </span>
                        <span className="cg-pd-dir-code">
                          {parsed.code ?? "—"}
                        </span>
                        <span className="cg-pd-dir-name">{parsed.name}</span>
                        <span
                          className={`cg-pd-kind-pill is-${opt.kind.toLowerCase()}`}
                        >
                          {kindDisplay(opt.kind)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <label className="cg-proj-field">
                <span className="cg-proj-field-label">
                  Project Role <span className="cg-proj-req-star">*</span>
                </span>
                <input
                  type="text"
                  className="cg-proj-input"
                  maxLength={80}
                  disabled={locked}
                  value={role}
                  placeholder="e.g., Field Coordinator, Medical Lead, Community Volunteer"
                  onChange={(e) => setRole(e.target.value)}
                />
              </label>

              {error && (
                <div className="cg-proj-alert-box is-error" role="alert">
                  <AlertCircle size={15} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <footer className="cg-proj-modal-footer">
              <button
                type="button"
                className="cg-proj-btn cg-proj-btn-secondary"
                disabled={locked}
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="button"
                className="cg-proj-btn cg-proj-btn-indigo"
                disabled={
                  busy ||
                  (!uncertain && (!selectedOpt || !role.trim()))
                }
                onClick={() => void submitAssign()}
              >
                {busy ? (
                  <>
                    <Loader2
                      size={14}
                      className="cg-proj-spin"
                      aria-hidden="true"
                    />
                    <span>Assigning…</span>
                  </>
                ) : uncertain ? (
                  <span>Retry Original Assignment</span>
                ) : (
                  <span>
                    Assign{" "}
                    {selectedOpt?.kind === "VOLUNTEER" ||
                    filterKind === "VOLUNTEER"
                      ? "Volunteer"
                      : "Member"}
                  </span>
                )}
              </button>
            </footer>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/* ==========================================================================
   PROJECT ROSTER PANEL (Team & Roles / Volunteers — Overview & Full Tabs)
   ========================================================================== */

export function ProjectRosterPanel({
  projectRef,
  projectCode = "",
  projectTitle = "",
  canEdit,
  mode = "both",
  viewVariant = "full",
  externalPage,
  externalError,
  externalLoading,
  offset: externalOffset,
  onOffsetChange,
  onRefreshExternal,
  onViewAll,
  onRequestAssign,
}: {
  projectRef: string;
  projectCode?: string;
  projectTitle?: string;
  canEdit: boolean;
  mode?: "both" | "team" | "volunteers";
  viewVariant?: "overview" | "full";
  externalPage?: RosterPage | null;
  externalError?: string;
  externalLoading?: boolean;
  offset?: number;
  onOffsetChange?: (nextOffset: number) => void;
  onRefreshExternal?: () => void;
  onViewAll?: (tab: "team" | "volunteers") => void;
  onRequestAssign?: (kind: RosterKind) => void;
}) {
  const hasExternal = externalPage !== undefined;

  const [internalPage, setInternalPage] = useState<RosterPage | null>(null);
  const [internalOffset, setInternalOffset] = useState(0);
  const [internalEpoch, setInternalEpoch] = useState(0);
  const [internalError, setInternalError] = useState("");
  const [internalLoading, setInternalLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const [removeBusyRef, setRemoveBusyRef] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState("");
  const [uncertainRemove, setUncertainRemove] = useState(false);
  const removeCmd = useRef<Command | null>(null);
  const removeRunning = useRef(false);

  const [localAssignModal, setLocalAssignModal] = useState<RosterKind | null>(
    null
  );

  const path = `/api/projects/${projectRef}/roster`;
  const activeOffset = hasExternal ? externalOffset ?? 0 : internalOffset;

  useEffect(() => {
    if (hasExternal) return;
    let live = true;
    setInternalLoading(true);
    setInternalError("");
    void fetch(`${path}?offset=${internalOffset}`, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return (await r.json()) as RosterPage;
      })
      .then((v) => {
        if (live) setInternalPage(v);
      })
      .catch(() => {
        if (live) setInternalError("Project roster unavailable.");
      })
      .finally(() => {
        if (live) setInternalLoading(false);
      });
    return () => {
      live = false;
    };
  }, [hasExternal, path, internalOffset, internalEpoch]);

  const page = hasExternal ? externalPage : internalPage;
  const loading = hasExternal ? Boolean(externalLoading) : internalLoading;
  const loadError = hasExternal ? externalError ?? "" : internalError;

  const triggerRefresh = useCallback(() => {
    setRemoveError("");
    if (hasExternal) {
      onRefreshExternal?.();
    } else {
      setInternalEpoch((n) => n + 1);
    }
  }, [hasExternal, onRefreshExternal]);

  const handleOffset = (next: number) => {
    if (hasExternal) {
      onOffsetChange?.(next);
    } else {
      setInternalOffset(next);
    }
  };

  const executeRemove = async (assignmentRef?: string) => {
    if (!canEdit || removeRunning.current) return;
    if (!removeCmd.current && !assignmentRef) return;
    removeRunning.current = true;
    setRemoveBusyRef(assignmentRef ?? removeCmd.current?.assignmentRef ?? null);
    setRemoveError("");
    if (!removeCmd.current && assignmentRef) {
      removeCmd.current = {
        requestKey: crypto.randomUUID(),
        action: "REMOVE",
        assignmentRef,
      };
    }
    try {
      const r = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(removeCmd.current),
      });
      if (!r.ok) {
        if (r.status < 500) {
          removeCmd.current = null;
          setUncertainRemove(false);
        }
        throw Error(
          r.status >= 500
            ? "Result unconfirmed. Retry removal."
            : "Removal not accepted. Refresh and check eligibility."
        );
      }
      removeCmd.current = null;
      setUncertainRemove(false);
      triggerRefresh();
    } catch (e) {
      if (removeCmd.current) setUncertainRemove(true);
      setRemoveError(
        e instanceof Error ? e.message : "Removal unavailable."
      );
    } finally {
      removeRunning.current = false;
      setRemoveBusyRef(null);
    }
  };

  const locked = Boolean(removeBusyRef) || uncertainRemove;

  const openAssign = (kind: RosterKind) => {
    if (onRequestAssign) {
      onRequestAssign(kind);
    } else {
      setLocalAssignModal(kind);
    }
  };

  const sections =
    mode === "team"
      ? (["team"] as const)
      : mode === "volunteers"
      ? (["volunteers"] as const)
      : (["team", "volunteers"] as const);

  return (
    <>
      {sections.map((sec) => {
        const isVol = sec === "volunteers";
        const allForSec = (page?.items ?? []).filter(
          (r) => (r.kind === "VOLUNTEER") === isVol
        );
        const filtered =
          viewVariant === "full" && searchTerm.trim()
            ? allForSec.filter((r) => {
                const q = searchTerm.trim().toLowerCase();
                return (
                  r.name.toLowerCase().includes(q) ||
                  r.role.toLowerCase().includes(q) ||
                  (r.personCode ?? "").toLowerCase().includes(q)
                );
              })
            : allForSec;
        const rows =
          viewVariant === "overview" ? filtered.slice(0, 5) : filtered;

        return (
          <section
            key={sec}
            id={isVol ? "cg05-volunteers" : "cg05-team"}
            className="cg-proj-card cg-pd-card"
          >
            <div className="cg-pd-card-head">
              <div className="cg-pd-card-title-group">
                <span className="cg-pd-card-icon" aria-hidden="true">
                  {isVol ? <HeartHandshake size={16} /> : <Users size={16} />}
                </span>
                <div>
                  <h3>
                    {isVol
                      ? `Volunteers Assigned${
                          page ? ` (${allForSec.length})` : ""
                        }`
                      : `Team & Roles${page ? ` (${allForSec.length})` : ""}`}
                  </h3>
                  {viewVariant === "full" && (
                    <p className="cg-pd-card-sub">
                      Project roster roles do not grant login or system
                      permissions.
                    </p>
                  )}
                </div>
              </div>

              <div className="cg-pd-card-actions">
                {canEdit && (
                  <button
                    type="button"
                    className="cg-proj-btn cg-proj-btn-indigo cg-proj-btn-sm"
                    disabled={locked}
                    onClick={() => openAssign(isVol ? "VOLUNTEER" : "EMPLOYEE")}
                  >
                    <UserPlus size={13} aria-hidden="true" />
                    <span>{isVol ? "Assign Volunteer" : "Assign Member"}</span>
                  </button>
                )}
                {viewVariant === "overview" && onViewAll && (
                  <button
                    type="button"
                    className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                    onClick={() => onViewAll(isVol ? "volunteers" : "team")}
                  >
                    <span>View All</span>
                  </button>
                )}
                {viewVariant === "full" && (
                  <button
                    type="button"
                    className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                    disabled={loading || locked}
                    onClick={triggerRefresh}
                  >
                    <RefreshCw
                      size={13}
                      className={loading ? "cg-cov-spin" : ""}
                      aria-hidden="true"
                    />
                    <span>Refresh</span>
                  </button>
                )}
              </div>
            </div>

            {viewVariant === "full" && (
              <div className="cg-pd-tab-toolbar">
                <div className="cg-proj-input-icon-wrap is-left" style={{ maxWidth: 320 }}>
                  <Search
                    size={14}
                    className="cg-proj-input-lead-icon"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    className="cg-proj-input"
                    value={searchTerm}
                    placeholder={
                      isVol
                        ? "Filter volunteers by name, ID, or role..."
                        : "Filter team members by name, ID, or role..."
                    }
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <span className="cg-pd-count-pill">
                  {filtered.length}{" "}
                  {filtered.length === 1 ? "record" : "records"}
                  {page?.hasMore ? " (page)" : ""}
                </span>
              </div>
            )}

            {(loadError || removeError) && (
              <div className="cg-proj-alert-box is-error" role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{removeError || loadError}</span>
                {uncertainRemove && (
                  <button
                    type="button"
                    className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                    disabled={Boolean(removeBusyRef)}
                    onClick={() => void executeRemove()}
                  >
                    Retry Removal
                  </button>
                )}
              </div>
            )}

            {loading && !page ? (
              <div
                className="cg-pd-ben-skeleton"
                role="status"
                aria-label={`Loading ${isVol ? "volunteers" : "team members"}`}
                aria-busy="true"
              >
                {Array.from({ length: viewVariant === "full" ? 3 : 2 }).map((_, idx) => (
                  <div key={idx} className="cg-pd-ben-skel-row">
                    <div className="cg-proj-skeleton" style={{ width: "22%", height: 18, borderRadius: 6 }} />
                    <div className="cg-proj-skeleton" style={{ width: "30%", height: 14, borderRadius: 6 }} />
                    <div className="cg-proj-skeleton" style={{ width: "20%", height: 14, borderRadius: 6 }} />
                    <div className="cg-proj-skeleton" style={{ width: "16%", height: 20, borderRadius: 999 }} />
                  </div>
                ))}
              </div>
            ) : !page ? (
              <div className="cg-pd-empty-inline">
                <span>Roster not loaded.</span>
                <button
                  type="button"
                  className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                  onClick={triggerRefresh}
                >
                  Retry
                </button>
              </div>
            ) : rows.length === 0 ? (
              <div className="cg-pd-empty-inline">
                {isVol ? (
                  <HeartHandshake size={20} aria-hidden="true" />
                ) : (
                  <Users size={20} aria-hidden="true" />
                )}
                <span>
                  {searchTerm.trim()
                    ? "No matching records on this page."
                    : isVol
                    ? "No volunteers assigned to this project."
                    : "No team members assigned yet."}
                </span>
              </div>
            ) : (
              <>
                <div className="cg-proj-table-wrap cg-pd-desktop-table">
                  <table className="cg-proj-table">
                    <thead>
                      <tr>
                        <th style={{ width: 42 }}>#</th>
                        <th>{isVol ? "Volunteer ID" : "Member / Employee ID"}</th>
                        <th>Name</th>
                        {!isVol && <th>Type</th>}
                        <th>{isVol ? "Assigned Role" : "Project Role"}</th>
                        <th>Status</th>
                        {canEdit && (
                          <th style={{ textAlign: "right" }}>Action</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr key={r.ref}>
                          <td className="cg-pd-muted-num">{i + 1}</td>
                          <td>
                            <span className="cg-proj-code-chip">
                              {r.personCode ?? "—"}
                            </span>
                          </td>
                          <td>
                            <div className="cg-proj-director-cell">
                              <span
                                className="cg-proj-director-avatar"
                                aria-hidden="true"
                              >
                                {getInitials(r.name)}
                              </span>
                              <span className="cg-proj-director-name">
                                {r.name}
                              </span>
                            </div>
                          </td>
                          {!isVol && (
                            <td>
                              <span
                                className={`cg-pd-kind-pill is-${r.kind.toLowerCase()}`}
                              >
                                {kindDisplay(r.kind)}
                              </span>
                            </td>
                          )}
                          <td>
                            <span style={{ fontWeight: 600, color: "#0f172a" }}>
                              {r.role}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`cg-proj-status-badge ${
                                r.active
                                  ? "cg-pd-badge-green"
                                  : "cg-pd-badge-amber"
                              }`}
                            >
                              {r.active ? "Current" : "No longer eligible"}
                            </span>
                          </td>
                          {canEdit && (
                            <td style={{ textAlign: "right" }}>
                              <button
                                type="button"
                                className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                                disabled={locked}
                                onClick={() => void executeRemove(r.ref)}
                                title={`Remove ${r.name}`}
                              >
                                {removeBusyRef === r.ref ? (
                                  <Loader2
                                    size={12}
                                    className="cg-cov-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Trash2 size={12} aria-hidden="true" />
                                )}
                                <span>Remove</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Entity Cards */}
                <div className="cg-pd-mobile-cards">
                  {rows.map((r) => (
                    <article key={r.ref} className="cg-pd-mobile-entity-card">
                      <div className="cg-pd-mobile-entity-top">
                        <span className="cg-proj-code-chip">
                          {r.personCode ?? "—"}
                        </span>
                        <span
                          className={`cg-proj-status-badge ${
                            r.active ? "cg-pd-badge-green" : "cg-pd-badge-amber"
                          }`}
                        >
                          {r.active ? "Current" : "No longer eligible"}
                        </span>
                      </div>
                      <div className="cg-proj-director-cell">
                        <span
                          className="cg-proj-director-avatar"
                          aria-hidden="true"
                        >
                          {getInitials(r.name)}
                        </span>
                        <div>
                          <strong style={{ display: "block", fontSize: 13 }}>
                            {r.name}
                          </strong>
                          <small style={{ color: "#64748b", fontSize: 11.5 }}>
                            {r.role}
                            {!isVol ? ` · ${kindDisplay(r.kind)}` : ""}
                          </small>
                        </div>
                      </div>
                      {canEdit && (
                        <div className="cg-pd-mobile-entity-foot">
                          <button
                            type="button"
                            className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                            disabled={locked}
                            onClick={() => void executeRemove(r.ref)}
                          >
                            <Trash2 size={12} aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </>
            )}

            {viewVariant === "full" && (page?.hasMore || activeOffset > 0) && (
              <div className="cg-pd-pager">
                <button
                  type="button"
                  className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                  disabled={!activeOffset || locked || loading}
                  onClick={() => handleOffset(Math.max(0, activeOffset - 50))}
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                  <span>Previous</span>
                </button>
                <span className="cg-pd-muted-sm">
                  Page {Math.floor(activeOffset / 50) + 1}
                </span>
                <button
                  type="button"
                  className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                  disabled={!page?.hasMore || locked || loading}
                  onClick={() => handleOffset(activeOffset + 50)}
                >
                  <span>Next</span>
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </div>
            )}
          </section>
        );
      })}

      {!onRequestAssign && (
        <ProjectAssignRosterModal
          open={localAssignModal !== null}
          projectRef={projectRef}
          projectCode={projectCode}
          projectTitle={projectTitle}
          initialFilter={localAssignModal ?? "ALL"}
          onClose={() => setLocalAssignModal(null)}
          onAssigned={triggerRefresh}
        />
      )}
    </>
  );
}
