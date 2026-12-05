"use client";

import type { FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronUp, Filter, Loader2, RotateCcw, Search } from "lucide-react";
import type { CG05ActivityList, CG05Option } from "@careganga/api-contracts";
import { ClassificationSelect } from "./classification-select";
import {
  ACTIVITY_KINDS,
  ACTIVITY_STATUSES,
  niceActivityLabel,
  toNamedOptions,
  type ActivityFilterState,
} from "./activities-types";

type Props = {
  filters: ActivityFilterState;
  applied: ActivityFilterState;
  showFilters: boolean;
  locked: boolean;
  loading: boolean;
  applying: boolean;
  states: CG05Option[];
  districts: CG05Option[];
  filterOptions: CG05ActivityList["filterOptions"] | undefined;
  onToggleShow: () => void;
  onChange: (key: keyof ActivityFilterState, value: string) => void;
  onApply: (e?: FormEvent) => void;
  onReset: () => void;
};

export function ActivitiesFilters({
  filters,
  applied,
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
      applied.kind !== "ALL" ||
      applied.activityType ||
      applied.category ||
      applied.status !== "ALL" ||
      applied.stateRef ||
      applied.districtRef ||
      applied.branchRef ||
      applied.owner ||
      applied.location ||
      applied.from ||
      applied.to
  );

  const ownerOptions = toNamedOptions(filterOptions?.owners);
  const locationOptions = toNamedOptions(filterOptions?.locations);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (dateRangeInvalid) return;
    onApply(e);
  };

  return (
    <section
      className="cg-act-card cg-act-filters-card"
      aria-label="Advanced Search and Filters"
    >
      <div className="cg-act-card-header">
        <div className="cg-act-card-title-group">
          <span className="cg-act-title-icon" aria-hidden="true">
            <Filter size={15} />
          </span>
          <h2>Advanced Search &amp; Filters</h2>
          {hasActiveFilters && (
            <span className="cg-act-active-pill" title="Filters active">
              Active
            </span>
          )}
        </div>

        <button
          type="button"
          className="cg-act-collapse-btn"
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
            key="act-filters-body"
            initial={reduceMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
            style={{ overflow: "hidden" }}
          >
            <form onSubmit={handleSubmit} className="cg-act-filters-form">
              <div className="cg-act-filters-grid">
                {/* 1. Search Activity */}
                <label className="cg-act-filter-field">
                  <span>Search Activity</span>
                  <div className="cg-act-input-icon-wrap is-right">
                    <input
                      type="text"
                      className="cg-act-input"
                      placeholder="Activity Name, ID, Program..."
                      value={filters.q}
                      maxLength={100}
                      disabled={locked}
                      onChange={(e) => onChange("q", e.target.value)}
                    />
                    <Search
                      size={14}
                      className="cg-act-input-trail-icon"
                      aria-hidden="true"
                    />
                  </div>
                </label>

                {/* 2. Project */}
                <label className="cg-act-filter-field">
                  <span>Project</span>
                  <select
                    className="cg-act-select"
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

                {/* 3. Kind */}
                <label className="cg-act-filter-field">
                  <span>Kind</span>
                  <select
                    className="cg-act-select"
                    value={filters.kind}
                    disabled={locked}
                    onChange={(e) => onChange("kind", e.target.value || "ALL")}
                  >
                    <option value="ALL">All Kinds</option>
                    {ACTIVITY_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {niceActivityLabel(k)}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 4. Activity Type */}
                <ClassificationSelect
                  kind="activityType"
                  label="Activity Type"
                  value={filters.activityType}
                  onChange={(v) => onChange("activityType", v)}
                  filter
                  hideLegacyFilter
                  placeholder="All Types"
                  existing={filterOptions?.types}
                  disabled={locked}
                  className="cg-act-filter-classification"
                />

                {/* 5. Category */}
                <ClassificationSelect
                  kind="activityCategory"
                  label="Category"
                  value={filters.category}
                  onChange={(v) => onChange("category", v)}
                  filter
                  hideLegacyFilter
                  placeholder="All Categories"
                  existing={filterOptions?.categories}
                  disabled={locked}
                  className="cg-act-filter-classification"
                />

                {/* 6. Status */}
                <label className="cg-act-filter-field">
                  <span>Status</span>
                  <select
                    className="cg-act-select"
                    value={filters.status}
                    disabled={locked}
                    onChange={(e) =>
                      onChange("status", e.target.value || "ALL")
                    }
                  >
                    <option value="ALL">All Status</option>
                    {ACTIVITY_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {niceActivityLabel(s)}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 7. State */}
                <label className="cg-act-filter-field">
                  <span>State</span>
                  <select
                    className="cg-act-select"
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

                {/* 8. District */}
                <label className="cg-act-filter-field">
                  <span>District</span>
                  <select
                    className="cg-act-select"
                    value={filters.districtRef}
                    disabled={locked || !filters.stateRef}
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

                {/* 9. Branch */}
                <label className="cg-act-filter-field">
                  <span>Branch</span>
                  <select
                    className="cg-act-select"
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

                {/* 10. Assigned Staff */}
                <label className="cg-act-filter-field">
                  <span>Assigned Staff</span>
                  <select
                    className="cg-act-select"
                    value={filters.owner}
                    disabled={locked}
                    onChange={(e) => onChange("owner", e.target.value)}
                  >
                    <option value="">All Users</option>
                    {ownerOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 11. Location */}
                <label className="cg-act-filter-field">
                  <span>Location</span>
                  <select
                    className="cg-act-select"
                    value={filters.location}
                    disabled={locked}
                    onChange={(e) => onChange("location", e.target.value)}
                  >
                    <option value="">All Locations</option>
                    {locationOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* 12. Date From */}
                <label className="cg-act-filter-field">
                  <span>Date From</span>
                  <input
                    type="date"
                    className={`cg-act-input cg-act-date-input ${
                      dateRangeInvalid ? "has-error" : ""
                    }`}
                    value={filters.from}
                    disabled={locked}
                    onChange={(e) => onChange("from", e.target.value)}
                  />
                </label>

                {/* 13. Date To */}
                <label className="cg-act-filter-field">
                  <span>Date To</span>
                  <input
                    type="date"
                    className={`cg-act-input cg-act-date-input ${
                      dateRangeInvalid ? "has-error" : ""
                    }`}
                    value={filters.to}
                    disabled={locked}
                    onChange={(e) => onChange("to", e.target.value)}
                  />
                </label>
              </div>

              {dateRangeInvalid && (
                <p className="cg-act-field-error" role="alert">
                  Date To must be on or after Date From.
                </p>
              )}

              <div className="cg-act-filters-actions">
                <button
                  type="button"
                  className="cg-act-btn cg-act-btn-secondary"
                  disabled={locked}
                  onClick={onReset}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Reset</span>
                </button>
                <button
                  type="submit"
                  className="cg-act-btn cg-act-btn-indigo"
                  disabled={locked || dateRangeInvalid || (applying && loading)}
                >
                  {applying && loading ? (
                    <>
                      <Loader2
                        size={14}
                        className="cg-act-spin"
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
