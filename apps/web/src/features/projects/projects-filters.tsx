"use client";

import type { FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronUp, Filter, Loader2, RotateCcw, Search } from "lucide-react";
import type { CG05Option } from "@careganga/api-contracts";
import { ClassificationSelect } from "./classification-select";
import {
  PROJECT_PRIORITIES,
  PROJECT_STATUSES,
  toOptions,
  type ProjectFilterState,
} from "./projects-types";

type Props = {
  filters: ProjectFilterState;
  showFilters: boolean;
  loading: boolean;
  applying: boolean;
  states: CG05Option[];
  districts: CG05Option[];
  owners: CG05Option[];
  categories: { label: string; count: number }[];
  onToggleShow: () => void;
  onChange: (key: keyof ProjectFilterState, value: string) => void;
  onApply: (e?: FormEvent) => void;
  onReset: () => void;
};

export function ProjectsFilters({
  filters,
  showFilters,
  loading,
  applying,
  states,
  districts,
  owners,
  categories,
  onToggleShow,
  onChange,
  onApply,
  onReset,
}: Props) {
  const reduceMotion = useReducedMotion();
  const statusOptions = toOptions(PROJECT_STATUSES);
  const priorityOptions = toOptions(PROJECT_PRIORITIES);

  const hasActiveFilters = Boolean(
    filters.q ||
      filters.category ||
      filters.status !== "ALL" ||
      filters.priority !== "ALL" ||
      filters.fundingSource ||
      filters.stateRef ||
      filters.districtRef ||
      filters.ownerRef ||
      filters.from ||
      filters.to
  );

  return (
    <section
      className="cg-proj-card cg-proj-filters-card"
      aria-label="Advanced Search and Filters"
    >
      <div className="cg-proj-filters-header">
        <div className="cg-proj-filters-title">
          <span className="cg-proj-filters-icon" aria-hidden="true">
            <Filter size={15} />
          </span>
          <h2>Advanced Search &amp; Filters</h2>
          {hasActiveFilters && (
            <span className="cg-proj-active-dot" title="Filters active">
              Active
            </span>
          )}
        </div>

        <button
          type="button"
          className="cg-proj-collapse-btn"
          aria-expanded={showFilters}
          onClick={onToggleShow}
        >
          <span>{showFilters ? "Hide Filters" : "Show Filters"}</span>
          <ChevronUp
            size={14}
            aria-hidden="true"
            style={{
              transform: showFilters ? "rotate(0deg)" : "rotate(180deg)",
              transition: "transform 0.18s ease",
            }}
          />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {showFilters && (
          <motion.div
            key="filters-body"
            initial={reduceMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
            style={{ overflow: "hidden" }}
          >
            <form onSubmit={onApply} className="cg-proj-filters-form">
              <div className="cg-proj-filters-grid">
                {/* 1. Search Keyword */}
                <label className="cg-proj-filter-field">
                  <span>Search Keyword</span>
                  <div className="cg-proj-input-icon-wrap is-right">
                    <input
                      type="text"
                      className="cg-proj-input"
                      placeholder="Project Name, Code, Location"
                      value={filters.q}
                      maxLength={100}
                      onChange={(e) => onChange("q", e.target.value)}
                    />
                    <Search
                      size={14}
                      className="cg-proj-input-trail-icon"
                      aria-hidden="true"
                    />
                  </div>
                </label>

                {/* 2. Project Category */}
                <ClassificationSelect
                  kind="projectCategory"
                  label="Project Category"
                  value={filters.category}
                  onChange={(v) => onChange("category", v)}
                  filter
                  hideLegacyFilter
                  placeholder="All Categories"
                  existing={categories.map((c) => c.label)}
                  className="cg-proj-filter-classification"
                />

                {/* 3. Project Status */}
                <label className="cg-proj-filter-field">
                  <span>Project Status</span>
                  <select
                    className="cg-proj-select"
                    value={filters.status}
                    onChange={(e) => onChange("status", e.target.value)}
                  >
                    <option value="ALL">All Status</option>
                    {statusOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 4. Funding Source */}
                <ClassificationSelect
                  kind="fundingSource"
                  label="Funding Source"
                  value={filters.fundingSource}
                  onChange={(v) => onChange("fundingSource", v)}
                  filter
                  hideLegacyFilter
                  placeholder="All Sources"
                  className="cg-proj-filter-classification"
                />

                {/* 5. Priority */}
                <label className="cg-proj-filter-field">
                  <span>Priority</span>
                  <select
                    className="cg-proj-select"
                    value={filters.priority}
                    onChange={(e) => onChange("priority", e.target.value)}
                  >
                    <option value="ALL">All Priority</option>
                    {priorityOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 6. State */}
                <label className="cg-proj-filter-field">
                  <span>State</span>
                  <select
                    className="cg-proj-select"
                    value={filters.stateRef}
                    onChange={(e) => onChange("stateRef", e.target.value)}
                  >
                    <option value="">All States</option>
                    {states.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 7. District */}
                <label className="cg-proj-filter-field">
                  <span>District</span>
                  <select
                    className="cg-proj-select"
                    value={filters.districtRef}
                    disabled={!filters.stateRef}
                    onChange={(e) => onChange("districtRef", e.target.value)}
                  >
                    <option value="">
                      {filters.stateRef
                        ? "All Districts"
                        : "Select a state first"}
                    </option>
                    {districts.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 8. Project Director */}
                <label className="cg-proj-filter-field">
                  <span>Project Director</span>
                  <select
                    className="cg-proj-select"
                    value={filters.ownerRef}
                    onChange={(e) => onChange("ownerRef", e.target.value)}
                  >
                    <option value="">All Project Directors</option>
                    {owners.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 9. Start Date From */}
                <label className="cg-proj-filter-field">
                  <span>Start Date From</span>
                  <input
                    type="date"
                    className="cg-proj-input"
                    value={filters.from}
                    onChange={(e) => onChange("from", e.target.value)}
                  />
                </label>

                {/* 10. Start Date To */}
                <label className="cg-proj-filter-field">
                  <span>Start Date To</span>
                  <input
                    type="date"
                    className="cg-proj-input"
                    value={filters.to}
                    onChange={(e) => onChange("to", e.target.value)}
                  />
                </label>
              </div>

              <div className="cg-proj-filters-actions">
                <button
                  type="button"
                  className="cg-proj-btn cg-proj-btn-secondary"
                  disabled={loading}
                  onClick={onReset}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Reset</span>
                </button>
                <button
                  type="submit"
                  className="cg-proj-btn cg-proj-btn-indigo"
                  disabled={loading}
                >
                  {applying && loading ? (
                    <>
                      <Loader2
                        size={14}
                        className="cg-proj-spin"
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
