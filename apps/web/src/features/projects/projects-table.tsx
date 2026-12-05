"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FolderOpen,
  Loader2,
  MoreVertical,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Trash2,
  UserCheck,
  XCircle,
} from "lucide-react";
import type { CG05Project, CG05ProjectList } from "@careganga/api-contracts";
import {
  formatMoney,
  formatProjectDate,
  getInitials,
  niceLabel,
  PRIORITY_META,
  STATUS_META,
  STATUS_TABS,
  STATUS_TRANSITIONS,
  type StatusTransitionTarget,
} from "./projects-types";
import { ProjectsTableRowsSkeleton } from "./projects-skeletons";

type Props = {
  data: CG05ProjectList | null;
  items: CG05Project[];
  loading: boolean;
  exporting: boolean;
  appliedStatus: string;
  mine: boolean;
  canManage: boolean;
  canExport: boolean;
  page: number;
  pageSize: number;
  totalEntries: number;
  onSelectTab: (status: string) => void;
  onToggleMine: () => void;
  onExport: () => void;
  onCreateNew: () => void;
  onEditProject: (project: CG05Project) => void;
  onRequestStatusChange: (target: StatusTransitionTarget) => void;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  onRefresh: () => void;
};

type MenuAnchor = {
  project: CG05Project;
  top: number;
  left: number;
  openUp: boolean;
};

function buildPageNumbers(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | "ellipsis")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("ellipsis");
  for (let i = start; i <= end; i++) pages.push(i);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

export function ProjectsTable({
  data,
  items,
  loading,
  exporting,
  appliedStatus,
  mine,
  canManage,
  canExport,
  page,
  pageSize,
  totalEntries,
  onSelectTab,
  onToggleMine,
  onExport,
  onCreateNew,
  onEditProject,
  onRequestStatusChange,
  onPageChange,
  onPageSizeChange,
  onRefresh,
}: Props) {
  const reduceMotion = useReducedMotion();
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);
  const [portalMounted, setPortalMounted] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerMapRef = useRef<Map<string, HTMLButtonElement>>(new Map());

  useEffect(() => {
    setPortalMounted(true);
  }, []);

  const closeMenu = useCallback(() => {
    setMenuAnchor((prev) => {
      if (prev) {
        const trigger = triggerMapRef.current.get(prev.project.ref);
        requestAnimationFrame(() => {
          if (trigger?.isConnected && document.activeElement?.closest(".cg-proj-row-popover")) {
            trigger.focus();
          }
        });
      }
      return null;
    });
  }, []);

  useEffect(() => {
    if (!menuAnchor) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        !target?.closest(`[data-proj-menu-trigger="${menuAnchor.project.ref}"]`)
      ) {
        setMenuAnchor(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu();
      }
    };
    const handleScrollOrResize = () => {
      setMenuAnchor(null);
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [menuAnchor, closeMenu]);

  const toggleMenu = (project: CG05Project, btn: HTMLButtonElement) => {
    if (menuAnchor?.project.ref === project.ref) {
      setMenuAnchor(null);
      return;
    }
    const rect = btn.getBoundingClientRect();
    const menuEstimatedHeight = 228;
    const menuWidth = 224;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < menuEstimatedHeight && rect.top > menuEstimatedHeight;
    const top = openUp ? rect.top - 6 : rect.bottom + 6;
    const left = Math.max(
      12,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)
    );
    setMenuAnchor({ project, top, left, openUp });
  };

  const getTabCount = (val: string): number | null => {
    if (!data || appliedStatus !== "ALL") return null;
    if (val === "ALL") return data.counts.total;
    if (val === "ACTIVE") return data.counts.active;
    if (val === "ON_HOLD") return data.counts.hold;
    if (val === "COMPLETED") return data.counts.completed;
    if (val === "CANCELLED") return data.counts.cancelled;
    return null;
  };

  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startEntry = totalEntries === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endEntry =
    totalEntries === 0
      ? 0
      : Math.min((safePage - 1) * pageSize + items.length, totalEntries);
  const pageNumbers = useMemo(
    () => buildPageNumbers(safePage, totalPages),
    [safePage, totalPages]
  );

  const openTransition = (
    project: CG05Project,
    targetStatus: "ACTIVE" | "ON_HOLD" | "COMPLETED" | "CANCELLED"
  ) => {
    setMenuAnchor(null);
    const meta = {
      ACTIVE: {
        title: "Mark Project Active",
        description:
          "Transition this project to Active status so field operations and tracking can proceed.",
        confirmLabel: "Mark Active",
        tone: "success" as const,
      },
      ON_HOLD: {
        title: "Put Project On Hold",
        description:
          "Temporarily pause this active project. You can resume it to Active whenever ready.",
        confirmLabel: "Mark Hold",
        tone: "warning" as const,
      },
      COMPLETED: {
        title: "Mark Project Completed",
        description:
          "Finalize this project as Completed. Completed projects cannot be edited or reopened.",
        confirmLabel: "Mark Complete",
        tone: "primary" as const,
      },
      CANCELLED: {
        title: "Cancel Project",
        description:
          "Permanently mark this project as Cancelled while preserving its full audit history.",
        confirmLabel: "Mark Cancel",
        tone: "danger" as const,
      },
    }[targetStatus];

    onRequestStatusChange({
      project,
      targetStatus,
      ...meta,
    });
  };

  const renderActionButtons = (p: CG05Project) => {
    const isTerminal = ["COMPLETED", "CANCELLED"].includes(p.status);
    const editDisabled = !canManage || isTerminal;
    const editTitle = !canManage
      ? "You do not have permission to edit projects"
      : isTerminal
      ? "Completed or cancelled projects cannot be edited"
      : `Edit ${p.title}`;
    const isMenuOpen = menuAnchor?.project.ref === p.ref;

    return (
      <div className="cg-proj-row-actions">
        {/* 1. Eye Icon — View Details */}
        <a
          href={`/admin/projects/${p.ref}`}
          className="cg-proj-icon-action is-view"
          title={`View details for ${p.title}`}
          aria-label={`View details for ${p.title}`}
        >
          <Eye size={15} aria-hidden="true" />
        </a>

        {/* 2. Edit Icon — Edit Sidebar/Drawer */}
        <button
          type="button"
          className="cg-proj-icon-action is-edit"
          disabled={editDisabled}
          title={editTitle}
          aria-label={editTitle}
          onClick={() => onEditProject(p)}
        >
          <Pencil size={15} aria-hidden="true" />
        </button>

        {/* 3. Three-Dot Menu Icon — Project Actions */}
        <button
          type="button"
          ref={(el) => {
            if (el) triggerMapRef.current.set(p.ref, el);
            else triggerMapRef.current.delete(p.ref);
          }}
          data-proj-menu-trigger={p.ref}
          className={`cg-proj-icon-action is-more ${isMenuOpen ? "is-open" : ""}`}
          title="More project actions"
          aria-label={`More actions for ${p.title}`}
          aria-haspopup="menu"
          aria-expanded={isMenuOpen}
          onClick={(e) => toggleMenu(p, e.currentTarget)}
        >
          <MoreVertical size={15} aria-hidden="true" />
        </button>
      </div>
    );
  };

  return (
    <section className="cg-proj-card cg-proj-list-card" aria-label="Projects directory">
      {/* Top Tabs & Primary Actions Bar */}
      <div className="cg-proj-list-toolbar">
        <div className="cg-proj-tabs-scroller">
          <div className="cg-proj-tabs" role="tablist" aria-label="Project status filter tabs">
            {STATUS_TABS.map((t) => {
              const count = getTabCount(t.value);
              const isSelected = appliedStatus === t.value;
              return (
                <button
                  key={t.value}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`cg-proj-tab ${isSelected ? "is-active" : ""}`}
                  onClick={() => onSelectTab(t.value)}
                >
                  <span>{t.label}</span>
                  {count !== null && (
                    <span className="cg-proj-tab-count">({count})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="cg-proj-toolbar-actions">
          <button
            type="button"
            className={`cg-proj-btn cg-proj-btn-chip ${mine ? "is-active" : ""}`}
            aria-pressed={mine}
            onClick={onToggleMine}
            title="Show only projects where you are the director"
          >
            <UserCheck size={14} aria-hidden="true" />
            <span>My Projects</span>
          </button>

          {canExport && (
            <button
              type="button"
              className="cg-proj-btn cg-proj-btn-secondary"
              disabled={loading || !data || mine || exporting}
              title={
                mine
                  ? "Export is available on permitted scope view"
                  : "Export matching projects as CSV"
              }
              onClick={onExport}
            >
              {exporting ? (
                <>
                  <Loader2 size={14} className="cg-proj-spin" aria-hidden="true" />
                  <span>Exporting…</span>
                </>
              ) : (
                <>
                  <Download size={14} aria-hidden="true" />
                  <span>Export</span>
                </>
              )}
            </button>
          )}

          {canManage && (
            <button
              type="button"
              className="cg-proj-btn cg-proj-btn-indigo"
              onClick={onCreateNew}
            >
              <Plus size={15} aria-hidden="true" />
              <span>Add New Project</span>
            </button>
          )}
        </div>
      </div>

      {/* Table / Mobile Cards / Loading / Empty */}
      {loading && !data ? (
        <ProjectsTableRowsSkeleton rows={Math.min(pageSize, 6)} />
      ) : !data ? (
        <div className="cg-proj-state-box">
          <p>Project results could not be confirmed.</p>
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-secondary"
            onClick={onRefresh}
          >
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="cg-proj-empty-state">
          <div className="cg-proj-empty-icon" aria-hidden="true">
            <FolderOpen size={24} />
          </div>
          <h3>No projects match your permitted scope and filters</h3>
          <p>
            Try adjusting your search criteria, clearing filters, or creating a new project.
          </p>
        </div>
      ) : (
        <>
          {loading && (
            <div className="cg-proj-refresh-bar" aria-label="Refreshing projects" />
          )}

          {/* Desktop & Tablet Table */}
          <div className="cg-proj-table-wrap cg-proj-desktop-table">
            <table className="cg-proj-table">
              <thead>
                <tr>
                  <th className="col-code">Project Code</th>
                  <th className="col-name">Project Name</th>
                  <th className="col-cat">Category</th>
                  <th className="col-loc">Location</th>
                  <th className="col-date">Start Date</th>
                  <th className="col-date">End Date</th>
                  <th className="col-budget">Budget (₹)</th>
                  <th className="col-prog">Progress</th>
                  <th className="col-status">Status</th>
                  <th className="col-dir">Project Director</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p, idx) => {
                  const statusMeta = STATUS_META[p.status] ?? STATUS_META.DRAFT;
                  const prioMeta =
                    PRIORITY_META[p.priority] ?? PRIORITY_META.NORMAL;
                  const locationText =
                    p.location || p.district || p.branch || "Foundation";

                  return (
                    <motion.tr
                      key={p.ref}
                      className="cg-proj-table-row"
                      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: reduceMotion ? 0 : 0.18,
                        delay: reduceMotion ? 0 : Math.min(idx * 0.02, 0.2),
                      }}
                    >
                      <td className="col-code">
                        <a
                          href={`/admin/projects/${p.ref}`}
                          className="cg-proj-code-link"
                        >
                          {p.code}
                        </a>
                      </td>

                      <td className="col-name">
                        <div className="cg-proj-name-cell">
                          <a
                            href={`/admin/projects/${p.ref}`}
                            className="cg-proj-name-link"
                          >
                            {p.title}
                          </a>
                          <span
                            className="cg-proj-prio-sub"
                            style={{ color: prioMeta.color }}
                          >
                            {prioMeta.label} priority
                          </span>
                        </div>
                      </td>

                      <td className="col-cat">
                        <span className="cg-proj-cell-text">
                          {p.category || "—"}
                        </span>
                      </td>

                      <td className="col-loc">
                        <span className="cg-proj-cell-text">{locationText}</span>
                      </td>

                      <td className="col-date">
                        <span className="cg-proj-date-val">
                          {formatProjectDate(p.plannedStart)}
                        </span>
                      </td>

                      <td className="col-date">
                        <span className="cg-proj-date-val">
                          {formatProjectDate(p.plannedEnd)}
                        </span>
                      </td>

                      <td className="col-budget">
                        <span className="cg-proj-budget-val">
                          {formatMoney(p.plannedBudgetMinor)}
                        </span>
                      </td>

                      <td className="col-prog">
                        {p.progressPercent != null ? (
                          <div className="cg-proj-progress-cell">
                            <span className="cg-proj-progress-pct">
                              {p.progressPercent}%
                            </span>
                            <div
                              className="cg-proj-progress-track"
                              role="progressbar"
                              aria-valuenow={p.progressPercent}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-label="Measured task progress"
                            >
                              <div
                                className="cg-proj-progress-fill"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.max(0, p.progressPercent)
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="cg-proj-muted-text">Not measured</span>
                        )}
                      </td>

                      <td className="col-status">
                        <motion.span
                          key={p.status}
                          initial={
                            reduceMotion ? false : { scale: 0.92, opacity: 0.7 }
                          }
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ duration: 0.16 }}
                          className="cg-proj-status-badge"
                          style={{
                            color: statusMeta.color,
                            backgroundColor: statusMeta.bg,
                            borderColor: statusMeta.border,
                          }}
                        >
                          {statusMeta.label}
                        </motion.span>
                      </td>

                      <td className="col-dir">
                        <div className="cg-proj-director-cell">
                          <span className="cg-proj-director-avatar" aria-hidden="true">
                            {getInitials(p.owner)}
                          </span>
                          <span className="cg-proj-director-name" title={p.owner}>
                            {p.owner}
                          </span>
                        </div>
                      </td>

                      <td className="col-actions">{renderActionButtons(p)}</td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Presentation (< 768px) */}
          <div className="cg-proj-mobile-cards">
            {items.map((p, idx) => {
              const statusMeta = STATUS_META[p.status] ?? STATUS_META.DRAFT;
              const prioMeta =
                PRIORITY_META[p.priority] ?? PRIORITY_META.NORMAL;
              const locationText =
                p.location || p.district || p.branch || "Foundation";

              return (
                <motion.article
                  key={p.ref}
                  className="cg-proj-mobile-card"
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: reduceMotion ? 0 : 0.18,
                    delay: reduceMotion ? 0 : Math.min(idx * 0.025, 0.15),
                  }}
                >
                  <div className="cg-proj-mcard-top">
                    <a
                      href={`/admin/projects/${p.ref}`}
                      className="cg-proj-code-link"
                    >
                      {p.code}
                    </a>
                    <span
                      className="cg-proj-status-badge"
                      style={{
                        color: statusMeta.color,
                        backgroundColor: statusMeta.bg,
                        borderColor: statusMeta.border,
                      }}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <div className="cg-proj-mcard-title-wrap">
                    <a
                      href={`/admin/projects/${p.ref}`}
                      className="cg-proj-name-link"
                    >
                      {p.title}
                    </a>
                    <span
                      className="cg-proj-prio-sub"
                      style={{ color: prioMeta.color }}
                    >
                      {prioMeta.label} priority
                    </span>
                  </div>

                  <div className="cg-proj-mcard-grid">
                    <div>
                      <small>Category</small>
                      <span>{p.category || "—"}</span>
                    </div>
                    <div>
                      <small>Location</small>
                      <span>{locationText}</span>
                    </div>
                    <div>
                      <small>Start Date</small>
                      <span>{formatProjectDate(p.plannedStart)}</span>
                    </div>
                    <div>
                      <small>End Date</small>
                      <span>{formatProjectDate(p.plannedEnd)}</span>
                    </div>
                    <div>
                      <small>Budget (₹)</small>
                      <span>{formatMoney(p.plannedBudgetMinor)}</span>
                    </div>
                    <div>
                      <small>Progress</small>
                      <span>
                        {p.progressPercent != null
                          ? `${p.progressPercent}%`
                          : "Not measured"}
                      </span>
                    </div>
                  </div>

                  {p.progressPercent != null && (
                    <div
                      className="cg-proj-progress-track"
                      role="progressbar"
                      aria-valuenow={p.progressPercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Measured task progress"
                    >
                      <div
                        className="cg-proj-progress-fill"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(0, p.progressPercent)
                          )}%`,
                        }}
                      />
                    </div>
                  )}

                  <div className="cg-proj-mcard-footer">
                    <div className="cg-proj-director-cell">
                      <span className="cg-proj-director-avatar" aria-hidden="true">
                        {getInitials(p.owner)}
                      </span>
                      <span className="cg-proj-director-name">{p.owner}</span>
                    </div>
                    {renderActionButtons(p)}
                  </div>
                </motion.article>
              );
            })}
          </div>
        </>
      )}

      {/* Centered Pagination Bar matching Reference Image 1 */}
      {data && (
        <div className="cg-proj-pagination-bar">
          <div className="cg-proj-entries-summary">
            {totalEntries > 0
              ? `Showing ${startEntry} to ${endEntry} of ${totalEntries.toLocaleString(
                  "en-IN"
                )} entries`
              : "Showing 0 entries"}
          </div>

          <nav
            className="cg-proj-pagination-controls"
            aria-label="Projects table pagination"
          >
            <button
              type="button"
              className="cg-proj-page-btn is-nav"
              disabled={loading || safePage <= 1}
              onClick={() => onPageChange(safePage - 1)}
              aria-label="Previous page"
              title="Previous page"
            >
              <ChevronLeft size={15} aria-hidden="true" />
            </button>

            {pageNumbers.map((num, idx) =>
              num === "ellipsis" ? (
                <span key={`e-${idx}`} className="cg-proj-page-ellipsis" aria-hidden="true">
                  …
                </span>
              ) : (
                <button
                  key={num}
                  type="button"
                  className={`cg-proj-page-btn ${
                    num === safePage ? "is-active" : ""
                  }`}
                  disabled={loading}
                  aria-current={num === safePage ? "page" : undefined}
                  onClick={() => num !== safePage && onPageChange(num)}
                >
                  {num}
                </button>
              )
            )}

            <button
              type="button"
              className="cg-proj-page-btn is-nav"
              disabled={loading || safePage >= totalPages}
              onClick={() => onPageChange(safePage + 1)}
              aria-label="Next page"
              title="Next page"
            >
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </nav>

          <div className="cg-proj-page-size-wrap">
            <label htmlFor="cg-proj-page-size" className="sr-only">
              Entries per page
            </label>
            <select
              id="cg-proj-page-size"
              className="cg-proj-page-size-select"
              value={pageSize}
              disabled={loading}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
            >
              <option value={10}>10 / page</option>
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
            </select>
          </div>
        </div>
      )}

      {/* Portaled Three-Dot Action Menu */}
      {portalMounted &&
        typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {menuAnchor &&
              (() => {
                const p = menuAnchor.project;
                const allowed = STATUS_TRANSITIONS[p.status] ?? [];
                const isActive = p.status === "ACTIVE";
                const firstActionStatus = isActive ? "ON_HOLD" : "ACTIVE";
                const firstActionLabel = isActive ? "Mark Hold" : "Mark Active";
                const canFirst =
                  canManage && allowed.includes(firstActionStatus);
                const canComplete =
                  canManage && allowed.includes("COMPLETED");
                const canCancel = canManage && allowed.includes("CANCELLED");

                return (
                  <motion.div
                    ref={menuRef}
                    role="menu"
                    aria-label={`Actions for ${p.title}`}
                    className="cg-proj-row-popover"
                    style={{
                      top: menuAnchor.top,
                      left: menuAnchor.left,
                      transform: menuAnchor.openUp
                        ? "translateY(-100%)"
                        : "translateY(0)",
                      transformOrigin: menuAnchor.openUp
                        ? "bottom right"
                        : "top right",
                    }}
                    initial={
                      reduceMotion
                        ? { opacity: 0 }
                        : {
                            opacity: 0,
                            scale: 0.95,
                            y: menuAnchor.openUp ? 4 : -4,
                          }
                    }
                    animate={
                      reduceMotion
                        ? { opacity: 1 }
                        : { opacity: 1, scale: 1, y: 0 }
                    }
                    exit={
                      reduceMotion
                        ? { opacity: 0 }
                        : {
                            opacity: 0,
                            scale: 0.95,
                            y: menuAnchor.openUp ? 4 : -4,
                          }
                    }
                    transition={{ duration: reduceMotion ? 0 : 0.14 }}
                  >
                    <div className="cg-proj-popover-head">
                      <span>{p.code}</span>
                      <small>{niceLabel(p.status)}</small>
                    </div>

                    {/* 1. Dynamic Mark Active / Mark Hold */}
                    <button
                      type="button"
                      role="menuitem"
                      className={`cg-proj-popover-item ${
                        isActive ? "is-warning" : "is-success"
                      }`}
                      disabled={!canFirst}
                      title={
                        !canManage
                          ? "Permission required"
                          : !allowed.includes(firstActionStatus)
                          ? `Cannot change from ${niceLabel(
                              p.status
                            )} to ${niceLabel(firstActionStatus)}`
                          : firstActionLabel
                      }
                      onClick={() => openTransition(p, firstActionStatus)}
                    >
                      {isActive ? (
                        <PauseCircle size={15} aria-hidden="true" />
                      ) : (
                        <PlayCircle size={15} aria-hidden="true" />
                      )}
                      <span>{firstActionLabel}</span>
                    </button>

                    {/* 2. Mark Complete */}
                    <button
                      type="button"
                      role="menuitem"
                      className="cg-proj-popover-item is-indigo"
                      disabled={!canComplete}
                      title={
                        !canManage
                          ? "Permission required"
                          : !allowed.includes("COMPLETED")
                          ? "Only Active or On Hold projects can be marked Complete"
                          : "Mark Complete"
                      }
                      onClick={() => openTransition(p, "COMPLETED")}
                    >
                      <CheckCircle2 size={15} aria-hidden="true" />
                      <span>Mark Complete</span>
                    </button>

                    {/* 3. Mark Cancel */}
                    <button
                      type="button"
                      role="menuitem"
                      className="cg-proj-popover-item is-danger"
                      disabled={!canCancel}
                      title={
                        !canManage
                          ? "Permission required"
                          : !allowed.includes("CANCELLED")
                          ? `Cannot cancel a ${niceLabel(p.status)} project`
                          : "Mark Cancel"
                      }
                      onClick={() => openTransition(p, "CANCELLED")}
                    >
                      <XCircle size={15} aria-hidden="true" />
                      <span>Mark Cancel</span>
                    </button>

                    <div className="cg-proj-popover-divider" role="separator" />

                    {/* 4. Delete Project — truthfully disabled per backend audit policy */}
                    <button
                      type="button"
                      role="menuitem"
                      className="cg-proj-popover-item is-disabled-delete"
                      disabled
                      aria-disabled="true"
                      title="Deletion is not supported by CareGanga audit & lifecycle rules. Use Mark Cancel instead."
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      <span className="cg-proj-delete-label">
                        <span>Delete Project</span>
                        <small>Audit-locked · Use Cancel</small>
                      </span>
                    </button>
                  </motion.div>
                );
              })()}
          </AnimatePresence>,
          document.body
        )}
    </section>
  );
}
