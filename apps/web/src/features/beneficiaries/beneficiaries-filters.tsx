"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronUp, Filter, RotateCcw, Search } from "lucide-react";
import { ClassificationSelect } from "../projects/classification-select";
import { nice, STATUS_TABS, type Option, type Options } from "./beneficiaries-types";

type Props = {
  showFilters: boolean;
  onToggleShow: () => void;
  opts: Options | null;
  canViewAssistance: boolean;
  busyList: boolean;
  q: string;
  onQChange: (v: string) => void;
  branch: string;
  onBranchChange: (v: string) => void;
  projectFilter: string;
  onProjectFilterChange: (v: string) => void;
  filterProjects: Option[];
  projectSearch: string;
  onProjectSearchChange: (v: string) => void;
  onLoadProjectFilters: () => void;
  categoryFilter: string;
  onCategoryFilterChange: (v: string) => void;
  typeFilter: string;
  onTypeFilterChange: (v: string) => void;
  statusFilter: string;
  onStatusFilterChange: (v: string) => void;
  stateFilter: string;
  onStateFilterChange: (v: string) => void;
  districtFilter: string;
  onDistrictFilterChange: (v: string) => void;
  blockFilter: string;
  onBlockFilterChange: (v: string) => void;
  filterDistricts: Option[];
  filterBlocks: Option[];
  genderFilter: string;
  onGenderFilterChange: (v: string) => void;
  ageFilter: string;
  onAgeFilterChange: (v: string) => void;
  fromFilter: string;
  onFromFilterChange: (v: string) => void;
  toFilter: string;
  onToFilterChange: (v: string) => void;
  campaignFilter: string;
  onCampaignFilterChange: (v: string) => void;
  filterCampaigns: Option[];
  onLoadCampaignFilters: () => void;
  activeFilterCount: number;
  onApply: () => void;
  onReset: () => void;
};

export function BeneficiariesFilters(props: Props) {
  const reduceMotion = useReducedMotion();
  const {
    showFilters,
    onToggleShow,
    opts,
    canViewAssistance,
    busyList,
    q,
    onQChange,
    branch,
    onBranchChange,
    projectFilter,
    onProjectFilterChange,
    filterProjects,
    projectSearch,
    onProjectSearchChange,
    onLoadProjectFilters,
    categoryFilter,
    onCategoryFilterChange,
    typeFilter,
    onTypeFilterChange,
    statusFilter,
    onStatusFilterChange,
    stateFilter,
    onStateFilterChange,
    districtFilter,
    onDistrictFilterChange,
    blockFilter,
    onBlockFilterChange,
    filterDistricts,
    filterBlocks,
    genderFilter,
    onGenderFilterChange,
    ageFilter,
    onAgeFilterChange,
    fromFilter,
    onFromFilterChange,
    toFilter,
    onToFilterChange,
    campaignFilter,
    onCampaignFilterChange,
    filterCampaigns,
    onLoadCampaignFilters,
    activeFilterCount,
    onApply,
    onReset,
  } = props;

  return (
    <section className="cg-ben-card" aria-label="Advanced Search and Filters">
      <div className="cg-ben-filter-head">
        <h2 className="cg-ben-filter-title">
          <Filter size={15} strokeWidth={2.2} style={{ color: "#475569" }} aria-hidden="true" />
          <span>Advanced Search &amp; Filters</span>
          {activeFilterCount > 0 && (
            <span className="cg-ben-filter-count-pill">
              {activeFilterCount} active
            </span>
          )}
        </h2>

        <button
          type="button"
          className="cg-ben-filter-toggle"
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
            initial={reduceMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
            animate={reduceMotion ? { opacity: 1 } : { height: "auto", opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            style={{ overflow: "hidden" }}
          >
            <div className="cg-ben-filter-grid">
              <label className="cg-ben-field">
                <span className="cg-ben-field-label">Search Keyword</span>
                <div className="cg-ben-input-with-icon">
                  <input
                    className="cg-ben-input"
                    value={q}
                    maxLength={80}
                    placeholder="Name, ID, Mobile, Address..."
                    onChange={(e) => onQChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        onApply();
                      }
                    }}
                  />
                  <span className="cg-ben-input-icon-right" aria-hidden="true">
                    <Search size={14} />
                  </span>
                </div>
              </label>

              {opts?.canFilterProjects && (
                <label className="cg-ben-field">
                  <span className="cg-ben-field-label">Project</span>
                  <select
                    className="cg-ben-select"
                    value={projectFilter}
                    onChange={(e) => onProjectFilterChange(e.target.value)}
                  >
                    <option value="">All Projects</option>
                    {filterProjects.map((x) => (
                      <option key={x.value} value={x.value}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <ClassificationSelect
                kind="beneficiaryCategory"
                label="Category"
                value={categoryFilter}
                onChange={onCategoryFilterChange}
                filter
                hideLegacyFilter
                placeholder="All Categories"
              />

              <ClassificationSelect
                kind="beneficiaryType"
                label="Beneficiary Type"
                value={typeFilter}
                onChange={onTypeFilterChange}
                filter
                hideLegacyFilter
                placeholder="All Types"
              />

              <label className="cg-ben-field">
                <span className="cg-ben-field-label">Status</span>
                <select
                  className="cg-ben-select"
                  value={statusFilter}
                  onChange={(e) => onStatusFilterChange(e.target.value)}
                >
                  {STATUS_TABS.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.key === "ALL" ? "All Status" : t.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="cg-ben-field">
                <span className="cg-ben-field-label">State</span>
                <select
                  className="cg-ben-select"
                  value={stateFilter}
                  onChange={(e) => onStateFilterChange(e.target.value)}
                >
                  <option value="">All States</option>
                  {opts?.states.map((x) => (
                    <option key={x.value} value={x.value}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="cg-ben-field">
                <span className="cg-ben-field-label">District</span>
                <select
                  className="cg-ben-select"
                  disabled={!stateFilter}
                  value={districtFilter}
                  onChange={(e) => onDistrictFilterChange(e.target.value)}
                >
                  <option value="">
                    {stateFilter ? "All Districts" : "Select a state first"}
                  </option>
                  {filterDistricts.map((x) => (
                    <option key={x.value} value={x.value}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="cg-ben-field">
                <span className="cg-ben-field-label">Block / Location</span>
                <select
                  className="cg-ben-select"
                  disabled={!districtFilter}
                  value={blockFilter}
                  onChange={(e) => onBlockFilterChange(e.target.value)}
                >
                  <option value="">
                    {districtFilter ? "All Blocks" : "Select a district first"}
                  </option>
                  {filterBlocks.map((x) => (
                    <option key={x.value} value={x.value}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="cg-ben-field">
                <span className="cg-ben-field-label">Gender</span>
                <select
                  className="cg-ben-select"
                  value={genderFilter}
                  onChange={(e) => onGenderFilterChange(e.target.value)}
                >
                  <option value="">All Gender</option>
                  {["MALE", "FEMALE", "OTHER", "NOT_SPECIFIED"].map((x) => (
                    <option key={x} value={x}>
                      {nice(x)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="cg-ben-field">
                <span className="cg-ben-field-label">Age Group</span>
                <select
                  className="cg-ben-select"
                  value={ageFilter}
                  onChange={(e) => onAgeFilterChange(e.target.value)}
                >
                  <option value="">All Age Group</option>
                  {["CHILD", "ADULT", "SENIOR", "NOT_SPECIFIED"].map((x) => (
                    <option key={x} value={x}>
                      {nice(x)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="cg-ben-field">
                <span className="cg-ben-field-label">Registration Date From</span>
                <input
                  type="date"
                  className="cg-ben-input"
                  value={fromFilter}
                  max={toFilter || undefined}
                  onChange={(e) => onFromFilterChange(e.target.value)}
                />
              </label>

              <label className="cg-ben-field">
                <span className="cg-ben-field-label">Registration Date To</span>
                <input
                  type="date"
                  className="cg-ben-input"
                  value={toFilter}
                  min={fromFilter || undefined}
                  onChange={(e) => onToFilterChange(e.target.value)}
                />
              </label>

              {opts && opts.branches.length > 0 && (
                <label className="cg-ben-field">
                  <span className="cg-ben-field-label">Branch</span>
                  <select
                    className="cg-ben-select"
                    value={branch}
                    onChange={(e) => onBranchChange(e.target.value)}
                  >
                    <option value="">Current authorized scope</option>
                    {opts.branches.map((x) => (
                      <option key={x.value} value={x.value}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {opts?.canFilterProjects && (
                <div className="cg-ben-field">
                  <span className="cg-ben-field-label">Filter Project List</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      className="cg-ben-input"
                      maxLength={80}
                      value={projectSearch}
                      placeholder="Code or name"
                      onChange={(e) => onProjectSearchChange(e.target.value)}
                    />
                    <button
                      type="button"
                      className="cg-ben-btn cg-ben-btn-secondary"
                      onClick={onLoadProjectFilters}
                    >
                      Find
                    </button>
                  </div>
                </div>
              )}

              {canViewAssistance && (
                <div className="cg-ben-field">
                  <span className="cg-ben-field-label">Campaign (Delivery Impact)</span>
                  {filterCampaigns.length > 0 ? (
                    <select
                      className="cg-ben-select"
                      value={campaignFilter}
                      onChange={(e) => onCampaignFilterChange(e.target.value)}
                    >
                      <option value="">All Campaigns</option>
                      {filterCampaigns.map((x) => (
                        <option key={x.value} value={x.value}>
                          {x.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <button
                      type="button"
                      className="cg-ben-btn cg-ben-btn-secondary"
                      onClick={onLoadCampaignFilters}
                    >
                      Find permitted campaigns
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="cg-ben-filter-actions">
              <button
                type="button"
                className="cg-ben-btn cg-ben-btn-secondary"
                onClick={onReset}
                disabled={busyList}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                className="cg-ben-btn cg-ben-btn-primary"
                onClick={onApply}
                disabled={busyList}
              >
                <span>{busyList ? "Applying…" : "Apply Filters"}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
