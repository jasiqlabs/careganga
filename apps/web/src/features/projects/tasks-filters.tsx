"use client";

import type { FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronUp, Filter, Loader2, RotateCcw, Search } from "lucide-react";
import type { CG05TaskList, CG05TaskOptions } from "@careganga/api-contracts";
import { ClassificationSelect } from "./classification-select";
import {
  niceTaskLabel,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskFilterState,
} from "./tasks-types";

type Props = {
  filters: TaskFilterState;
  applied: TaskFilterState;
  showFilters: boolean;
  locked: boolean;
  loading: boolean;
  applying: boolean;
  projectChoices: CG05TaskOptions["projects"];
  filterOptions: CG05TaskList["filterOptions"] | undefined;
  onToggleShow: () => void;
  onChange: (key: keyof TaskFilterState, value: string) => void;
  onApply: (e?: FormEvent) => void;
  onReset: () => void;
};

export function TasksFilters({
  filters,
  applied,
  showFilters,
  locked,
  loading,
  applying,
  projectChoices,
  filterOptions,
  onToggleShow,
  onChange,
  onApply,
  onReset,
}: Props) {
  const reduceMotion = useReducedMotion();

  const mergedProjects = Array.from(
    new Map(
      [...projectChoices, ...(filterOptions?.projects ?? [])].map((v) => [
        v.value,
        v,
      ])
    ).values()
  );

  const startRangeInvalid = Boolean(
    filters.startFrom && filters.startTo && filters.startFrom > filters.startTo
  );
  const dueRangeInvalid = Boolean(
    filters.from && filters.to && filters.from > filters.to
  );
  const dateRangeInvalid = startRangeInvalid || dueRangeInvalid;

  const hasActiveFilters = Boolean(
    applied.q ||
      applied.projectRef ||
      applied.taskType ||
      applied.priority !== "ALL" ||
      applied.assignee ||
      applied.status !== "ALL" ||
      applied.location ||
      applied.startFrom ||
      applied.startTo ||
      applied.from ||
      applied.to
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (dateRangeInvalid) return;
    onApply(e);
  };

  return (
    <section
      className="cg-tasks-card cg-tasks-filters-card"
      aria-label="Search and Filters"
    >
      <div className="cg-tasks-card-header">
        <div className="cg-tasks-card-title-group">
          <span className="cg-tasks-title-icon" aria-hidden="true">
            <Filter size={15} />
          </span>
          <h2>Search &amp; Filters</h2>
          {hasActiveFilters && (
            <span className="cg-tasks-active-pill" title="Filters active">
              Active
            </span>
          )}
        </div>

        <button
          type="button"
          className="cg-tasks-collapse-btn"
          aria-expanded={showFilters}
          onClick={onToggleShow}
        >
          <span>{showFilters ? "Hide Filters" : "Show Filters"}</span>
          <ChevronUp
            size={14}
            aria-hidden="true"
            style={{
              transform: showFilters ? "rotate(0deg)" : "rotate(180deg)",
              transition: reduceMotion ? "none" : "transform 0.18s ease",
            }}
          />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {showFilters && (
          <motion.div
            key="tasks-filters-body"
            initial={reduceMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
            style={{ overflow: "hidden" }}
          >
            <form onSubmit={handleSubmit} className="cg-tasks-filters-form">
              <div className="cg-tasks-filters-grid">
                {/* 1. Search Task */}
                <label className="cg-tasks-filter-field">
                  <span>Search Task</span>
                  <div className="cg-tasks-input-icon-wrap is-right">
                    <input
                      type="text"
                      className="cg-tasks-input"
                      placeholder="Task Title, Description"
                      value={filters.q}
                      maxLength={100}
                      disabled={locked}
                      onChange={(e) => onChange("q", e.target.value)}
                    />
                    <Search
                      size={14}
                      className="cg-tasks-input-trail-icon"
                      aria-hidden="true"
                    />
                  </div>
                </label>

                {/* 2. Project */}
                <label className="cg-tasks-filter-field">
                  <span>Project</span>
                  <select
                    className="cg-tasks-select"
                    value={filters.projectRef}
                    disabled={locked}
                    onChange={(e) => onChange("projectRef", e.target.value)}
                  >
                    <option value="">All Projects</option>
                    {mergedProjects.map((v) => (
                      <option key={v.value} value={v.value}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 3. Task Type */}
                <ClassificationSelect
                  kind="taskType"
                  label="Task Type"
                  value={filters.taskType}
                  onChange={(v) => onChange("taskType", v)}
                  filter
                  hideLegacyFilter
                  placeholder="All Types"
                  existing={filterOptions?.types}
                  disabled={locked}
                  className="cg-tasks-filter-classification"
                />

                {/* 4. Priority */}
                <label className="cg-tasks-filter-field">
                  <span>Priority</span>
                  <select
                    className="cg-tasks-select"
                    value={filters.priority}
                    disabled={locked}
                    onChange={(e) => onChange("priority", e.target.value)}
                  >
                    <option value="ALL">All Priorities</option>
                    {TASK_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {niceTaskLabel(p)}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 5. Assigned To */}
                <label className="cg-tasks-filter-field">
                  <span>Assigned To</span>
                  <input
                    list="cg05-task-filter-assignee"
                    className="cg-tasks-input"
                    value={filters.assignee}
                    placeholder="All Users"
                    maxLength={100}
                    disabled={locked}
                    onChange={(e) => onChange("assignee", e.target.value)}
                  />
                  <datalist id="cg05-task-filter-assignee">
                    {(filterOptions?.assignees ?? []).map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                </label>

                {/* 6. Status */}
                <label className="cg-tasks-filter-field">
                  <span>Status</span>
                  <select
                    className="cg-tasks-select"
                    value={filters.status}
                    disabled={locked}
                    onChange={(e) => onChange("status", e.target.value)}
                  >
                    <option value="ALL">All Status</option>
                    {TASK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {niceTaskLabel(s)}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 7. Location */}
                <label className="cg-tasks-filter-field">
                  <span>Location</span>
                  <input
                    list="cg05-task-filter-location"
                    className="cg-tasks-input"
                    value={filters.location}
                    placeholder="All Locations"
                    maxLength={100}
                    disabled={locked}
                    onChange={(e) => onChange("location", e.target.value)}
                  />
                  <datalist id="cg05-task-filter-location">
                    {(filterOptions?.locations ?? []).map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                </label>

                {/* 8. Start Date From */}
                <label className="cg-tasks-filter-field">
                  <span>Start Date From</span>
                  <input
                    type="date"
                    className={`cg-tasks-input ${startRangeInvalid ? "has-error" : ""}`}
                    value={filters.startFrom}
                    disabled={locked}
                    onChange={(e) => onChange("startFrom", e.target.value)}
                  />
                </label>

                {/* 9. Start Date To */}
                <label className="cg-tasks-filter-field">
                  <span>Start Date To</span>
                  <input
                    type="date"
                    className={`cg-tasks-input ${startRangeInvalid ? "has-error" : ""}`}
                    value={filters.startTo}
                    disabled={locked}
                    onChange={(e) => onChange("startTo", e.target.value)}
                  />
                </label>

                {/* 10. Due Date From */}
                <label className="cg-tasks-filter-field">
                  <span>Due Date From</span>
                  <input
                    type="date"
                    className={`cg-tasks-input ${dueRangeInvalid ? "has-error" : ""}`}
                    value={filters.from}
                    disabled={locked}
                    onChange={(e) => onChange("from", e.target.value)}
                  />
                </label>

                {/* 11. Due Date To */}
                <label className="cg-tasks-filter-field">
                  <span>Due Date To</span>
                  <input
                    type="date"
                    className={`cg-tasks-input ${dueRangeInvalid ? "has-error" : ""}`}
                    value={filters.to}
                    disabled={locked}
                    onChange={(e) => onChange("to", e.target.value)}
                  />
                </label>
              </div>

              {startRangeInvalid && (
                <p className="cg-tasks-field-error" role="alert">
                  Start Date To must be on or after Start Date From.
                </p>
              )}
              {dueRangeInvalid && (
                <p className="cg-tasks-field-error" role="alert">
                  Due Date To must be on or after Due Date From.
                </p>
              )}

              <div className="cg-tasks-filters-actions">
                <button
                  type="button"
                  className="cg-tasks-btn cg-tasks-btn-secondary"
                  disabled={locked}
                  onClick={onReset}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Reset</span>
                </button>
                <button
                  type="submit"
                  className="cg-tasks-btn cg-tasks-btn-indigo"
                  disabled={locked || loading || dateRangeInvalid}
                >
                  {applying && loading ? (
                    <>
                      <Loader2
                        size={14}
                        className="cg-tasks-spin"
                        aria-hidden="true"
                      />
                      <span>Applying…</span>
                    </>
                  ) : (
                    <span>Apply Filters</span>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
