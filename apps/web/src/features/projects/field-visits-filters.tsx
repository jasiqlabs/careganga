"use client";

import type { FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronUp, Filter, Loader2, RotateCcw, Search } from "lucide-react";
import type { CG05Option, CG05VisitList } from "@careganga/api-contracts";
import { ClassificationSelect } from "./classification-select";
import {
  niceLabel,
  VISIT_STATUSES,
  type VisitFilterState,
} from "./field-visits-types";

type Props = {
  filters: VisitFilterState;
  applied: VisitFilterState;
  canManage: boolean;
  showFilters: boolean;
  locked: boolean;
  loading: boolean;
  applying: boolean;
  states: CG05Option[];
  districts: CG05Option[];
  filterOptions: CG05VisitList["filterOptions"] | undefined;
  onToggleShow: () => void;
  onChange: (key: keyof VisitFilterState, value: string) => void;
  onApply: (e?: FormEvent) => void;
  onReset: () => void;
};

export function FieldVisitsFilters({
  filters,
  applied,
  canManage,
  showFilters,
  locked,
  loading,
  applying,
  states,
  districts,
  filterOptions,
  onToggleShow,
  onChange,
  onApply,
  onReset,
}: Props) {
  const reduceMotion = useReducedMotion();

  const dateRangeInvalid = Boolean(
    filters.from && filters.to && filters.from > filters.to
  );

  const hasActiveFilters = Boolean(
    applied.q ||
      applied.projectRef ||
      applied.visitType ||
      applied.status !== "ALL" ||
      applied.stateRef ||
      applied.districtRef ||
      applied.branchRef ||
      applied.actorRef ||
      applied.from ||
      applied.to ||
      (canManage && applied.tab === "MY")
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (dateRangeInvalid) return;
    onApply(e);
  };

  return (
    <section
      className="cg-fv-card cg-fv-filters-card"
      aria-label="Advanced Search and Filters"
    >
      <div className="cg-fv-card-header">
        <div className="cg-fv-card-title-group">
          <span className="cg-fv-title-icon" aria-hidden="true">
            <Filter size={15} />
          </span>
          <h2>Advanced Search &amp; Filters</h2>
          {hasActiveFilters && (
            <span className="cg-fv-active-pill" title="Filters active">
              Active
            </span>
          )}
        </div>

        <button
          type="button"
          className="cg-fv-collapse-btn"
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
            key="fv-filters-body"
            initial={reduceMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
            style={{ overflow: "hidden" }}
          >
            <form onSubmit={handleSubmit} className="cg-fv-filters-form">
              <div className="cg-fv-filters-grid">
                {/* 1. Search Keyword */}
                <label className="cg-fv-filter-field">
                  <span>Search Keyword</span>
                  <div className="cg-fv-input-icon-wrap is-right">
                    <input
                      type="text"
                      className="cg-fv-input"
                      placeholder="Visit ID, Location, Project"
                      value={filters.q}
                      maxLength={100}
                      disabled={locked}
                      onChange={(e) => onChange("q", e.target.value)}
                    />
                    <Search
                      size={14}
                      className="cg-fv-input-trail-icon"
                      aria-hidden="true"
                    />
                  </div>
                </label>

                {/* 2. Project */}
                <label className="cg-fv-filter-field">
                  <span>Project</span>
                  <select
                    className="cg-fv-select"
                    value={filters.projectRef}
                    disabled={locked}
                    onChange={(e) => onChange("projectRef", e.target.value)}
                  >
                    <option value="">All Projects</option>
                    {(filterOptions?.projects ?? []).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 3. Visit Status */}
                <label className="cg-fv-filter-field">
                  <span>Visit Status</span>
                  <select
                    className="cg-fv-select"
                    value={filters.status}
                    disabled={locked}
                    onChange={(e) =>
                      onChange("status", e.target.value || "ALL")
                    }
                  >
                    <option value="ALL">All Status</option>
                    {VISIT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {niceLabel(s)}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 4. Visit Type */}
                <ClassificationSelect
                  kind="visitType"
                  label="Visit Type"
                  value={filters.visitType}
                  onChange={(v) => onChange("visitType", v)}
                  filter
                  hideLegacyFilter
                  placeholder="All Types"
                  existing={filterOptions?.types}
                  disabled={locked}
                  className="cg-fv-filter-classification"
                />

                {/* 5. State */}
                <label className="cg-fv-filter-field">
                  <span>State</span>
                  <select
                    className="cg-fv-select"
                    value={filters.stateRef}
                    disabled={locked}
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

                {/* 6. District */}
                <label className="cg-fv-filter-field">
                  <span>District</span>
                  <select
                    className="cg-fv-select"
                    value={filters.districtRef}
                    disabled={locked || !filters.stateRef}
                    onChange={(e) => onChange("districtRef", e.target.value)}
                  >
                    <option value="">
                      {filters.stateRef ? "All Districts" : "Select state first"}
                    </option>
                    {districts.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 7. Branch / Location */}
                <label className="cg-fv-filter-field">
                  <span>Branch / Location</span>
                  <select
                    className="cg-fv-select"
                    value={filters.branchRef}
                    disabled={locked}
                    onChange={(e) => onChange("branchRef", e.target.value)}
                  >
                    <option value="">All Branches</option>
                    {(filterOptions?.branches ?? []).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 8. Volunteer / Assigned Staff */}
                <label className="cg-fv-filter-field">
                  <span>Volunteer / Assigned Staff</span>
                  <select
                    className="cg-fv-select"
                    value={filters.actorRef}
                    disabled={locked}
                    onChange={(e) => onChange("actorRef", e.target.value)}
                  >
                    <option value="">All Volunteers &amp; Staff</option>
                    {(filterOptions?.actors ?? []).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 9. Visit Date From */}
                <label className="cg-fv-filter-field">
                  <span>Visit Date From</span>
                  <input
                    type="date"
                    className={`cg-fv-input ${dateRangeInvalid ? "has-error" : ""}`}
                    value={filters.from}
                    disabled={locked}
                    onChange={(e) => onChange("from", e.target.value)}
                  />
                </label>

                {/* 10. Visit Date To */}
                <label className="cg-fv-filter-field">
                  <span>Visit Date To</span>
                  <input
                    type="date"
                    className={`cg-fv-input ${dateRangeInvalid ? "has-error" : ""}`}
                    value={filters.to}
                    disabled={locked}
                    onChange={(e) => onChange("to", e.target.value)}
                  />
                </label>
              </div>

              {dateRangeInvalid && (
                <p className="cg-fv-field-error" role="alert">
                  Visit Date To must be on or after Visit Date From.
                </p>
              )}

              <div className="cg-fv-filters-actions">
                <button
                  type="button"
                  className="cg-fv-btn cg-fv-btn-secondary"
                  disabled={locked}
                  onClick={onReset}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Reset</span>
                </button>
                <button
                  type="submit"
                  className="cg-fv-btn cg-fv-btn-indigo"
                  disabled={locked || dateRangeInvalid}
                >
                  {applying && loading ? (
                    <>
                      <Loader2
                        size={14}
                        className="cg-fv-spin"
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
