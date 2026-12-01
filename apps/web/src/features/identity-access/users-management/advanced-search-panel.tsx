"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import {
  SearchIcon,
  SlidersHorizontalIcon,
  RotateCcwIcon,
  DownloadIcon,
  CalendarIcon
} from "./users-management-icons";
import type { AdvancedFilterState } from "./users-management-types";
import { initialFilters } from "./users-management-types";

interface AdvancedSearchPanelProps {
  loading: boolean;
  exporting?: boolean;
  canViewEmployeeDirectory?: boolean;
  roles: {value:string;label:string}[];
  rolesTruncated?:boolean;
  onSearch: (keyword: string, status: string,role:string) => void;
  onClear: () => void;
  onExport: () => void;
  initialQuery?: string;
  initialStatus?: string;
  initialRole?:string;
}

export function AdvancedSearchPanel({
  loading, exporting = false, canViewEmployeeDirectory = false,
  roles,rolesTruncated=false,
  onSearch,
  onClear,
  onExport,
  initialQuery = "",
  initialStatus = "all",initialRole="all"
}: AdvancedSearchPanelProps) {
  const [filters, setFilters] = useState<AdvancedFilterState>({
    ...initialFilters,
    keyword: initialQuery,
    status: initialStatus,roleLevel:initialRole
  });

  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSearch(filters.keyword.trim(), filters.status,filters.roleLevel);
  };

  const handleClear = () => {
    setFilters(initialFilters);
    onClear();
  };

  const updateField = (key: keyof AdvancedFilterState, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  return (
    <section className="cg-um-search-panel" aria-label="Advanced Employee Search">
      <form onSubmit={handleSubmit} className="cg-um-search-form">
        <div className="cg-um-search-header">
          <div className="cg-um-search-title">
            <span className="cg-um-search-title-icon" aria-hidden="true">
              <SearchIcon size={16} />
            </span>
            <h2>Advanced Digital Search</h2>
          </div>
        </div>

        {/* Row 1: Primary Search Criteria */}
        <div className="cg-um-filter-grid">
          {/* 1. Keyword */}
          <div className="cg-um-form-group">
            <label htmlFor="um-filter-keyword">Search By Keyword</label>
            <div className="cg-um-input-with-icon">
              <SearchIcon size={15} className="cg-um-input-icon" />
              <input
                id="um-filter-keyword"
                type="text"
                value={filters.keyword}
                onChange={e => updateField("keyword", e.target.value)}
                placeholder="Search by name, email, mobile..."
                autoComplete="off"
                disabled={loading}
              />
            </div>
          </div>

          {/* 2. Employee ID */}
          <div className="cg-um-form-group">
            <label htmlFor="um-filter-empid">Employee ID</label>
            <input
              id="um-filter-empid"
              type="text"
              value={filters.employeeId}
              onChange={e => updateField("employeeId", e.target.value)}
              placeholder="Enter Employee ID"
              autoComplete="off"
              disabled aria-describedby="um-owner-filter-note"
            />
          </div>

          {/* 3. Employee Type */}
          <div className="cg-um-form-group">
            <label htmlFor="um-filter-emptype">Employee Type</label>
            <select
              id="um-filter-emptype"
              value={filters.employeeType}
              onChange={e => updateField("employeeType", e.target.value)}
              disabled aria-describedby="um-owner-filter-note"
            >
              <option value="all">All Types</option></select>
          </div>

          {/* 4. Employment Type */}
          <div className="cg-um-form-group">
            <label htmlFor="um-filter-employment">Employment Type</label>
            <select
              id="um-filter-employment"
              value={filters.employmentType}
              onChange={e => updateField("employmentType", e.target.value)}
              disabled aria-describedby="um-owner-filter-note"
            >
              <option value="all">All Employment Types</option></select>
          </div>

          {/* 5. Department */}
          <div className="cg-um-form-group">
            <label htmlFor="um-filter-dept">Department</label>
            <select
              id="um-filter-dept"
              value={filters.department}
              onChange={e => updateField("department", e.target.value)}
              disabled aria-describedby="um-owner-filter-note"
            >
              <option value="all">All Departments</option></select>
          </div>

          {/* 6. Designation */}
          <div className="cg-um-form-group">
            <label htmlFor="um-filter-designation">Designation</label>
            <select
              id="um-filter-designation"
              value={filters.designation}
              onChange={e => updateField("designation", e.target.value)}
              disabled aria-describedby="um-owner-filter-note"
            >
              <option value="all">All Designations</option></select>
          </div>
        </div>

        {/* Row 2: Secondary / Geographic Criteria */}
        <div className={`cg-um-filter-grid secondary ${showMoreFilters ? "is-expanded" : ""}`}>
          {/* 7. State */}
          <div className="cg-um-form-group">
            <label htmlFor="um-filter-state">State</label>
            <select
              id="um-filter-state"
              value={filters.state}
              onChange={e => updateField("state", e.target.value)}
              disabled aria-describedby="um-owner-filter-note"
            >
              <option value="all">All States</option></select>
          </div>

          {/* 8. District */}
          <div className="cg-um-form-group">
            <label htmlFor="um-filter-district">District</label>
            <select
              id="um-filter-district"
              value={filters.district}
              onChange={e => updateField("district", e.target.value)}
              disabled aria-describedby="um-owner-filter-note"
            >
              <option value="all">All Districts</option></select>
          </div>

          {/* 9. Branch / Office */}
          <div className="cg-um-form-group">
            <label htmlFor="um-filter-branch">Branch / Office</label>
            <select
              id="um-filter-branch"
              value={filters.branch}
              onChange={e => updateField("branch", e.target.value)}
              disabled aria-describedby="um-owner-filter-note"
            >
              <option value="all">All Branches</option></select>
          </div>

          {/* 10. Role / Designation Level */}
          <div className="cg-um-form-group">
            <label htmlFor="um-filter-role">Role / Designation Level</label>
            <select
              id="um-filter-role"
              value={filters.roleLevel}
              onChange={e => updateField("roleLevel", e.target.value)}
              disabled={loading}
            >
              <option value="all">All Roles</option>
              {filters.roleLevel!=="all"&&!roles.some(r=>r.value===filters.roleLevel)&&<option value={filters.roleLevel}>Previously selected role</option>}
              {roles.map(r => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          {/* 11. Status */}
          <div className="cg-um-form-group">
            <label htmlFor="um-filter-status">Status</label>
            <select
              id="um-filter-status"
              value={filters.status}
              onChange={e => updateField("status", e.target.value)}
              disabled={loading}
            >
              <option value="all">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="DEACTIVATED">Deactivated</option>
            </select>
          </div>

          {/* 12. Joined Between */}
          <div className="cg-um-form-group">
            <label htmlFor="um-filter-joined-from">Joined Between</label>
            <div className="cg-um-date-range">
              <div className="cg-um-date-input-wrap">
                <input
                  id="um-filter-joined-from"
                  type="date"
                  value={filters.joinedFrom}
                  onChange={e => updateField("joinedFrom", e.target.value)}
                  placeholder="dd-mm-yyyy"
                  disabled aria-describedby="um-owner-filter-note"
                  aria-label="Joined From Date"
                />
              </div>
              <span className="cg-um-date-separator">to</span>
              <div className="cg-um-date-input-wrap">
                <input
                  id="um-filter-joined-to"
                  type="date"
                  value={filters.joinedTo}
                  onChange={e => updateField("joinedTo", e.target.value)}
                  placeholder="dd-mm-yyyy"
                  disabled aria-describedby="um-owner-filter-note"
                  aria-label="Joined To Date"
                />
              </div>
            </div>
          </div>
        </div>

        {rolesTruncated&&<p className="cg-um-owner-filter-note">First 200 assigned roles shown.</p>}
        <p id="um-owner-filter-note" className="cg-um-owner-filter-note">Search by name, email, mobile, role or account status. Employment and location filters use the authorized Employee Directory. {canViewEmployeeDirectory&&<a href="/admin/hr?view=directory">Open Employee Directory to use these filters</a>}</p>
        {/* Action Row */}
        <div className="cg-um-search-actions">
          <div className="cg-um-search-actions-left">
            <button
              type="button"
              className="cg-um-btn cg-um-btn-outline"
              onClick={() => setShowMoreFilters(v => !v)}
              aria-expanded={showMoreFilters}
            >
              <SlidersHorizontalIcon size={15} />
              <span>{showMoreFilters ? "Less Filters" : "More Filters"}</span>
            </button>
            <button
              type="button"
              className="cg-um-btn cg-um-btn-ghost"
              onClick={handleClear}
              disabled={loading}
            >
              <RotateCcwIcon size={14} />
              <span>Clear All</span>
            </button>
          </div>

          <div className="cg-um-search-actions-right">
            <button
              type="submit"
              className="cg-um-btn cg-um-btn-primary"
              disabled={loading}
            >
              <SearchIcon size={15} />
              <span>Search</span>
            </button>
            <button
              type="button"
              className="cg-um-btn cg-um-btn-outline"
              onClick={onExport}
              disabled={loading || exporting}
              title="Export matching staff accounts as CSV"
            >
              <DownloadIcon size={15} />
              <span>{exporting ? "Exporting…" : "Export"}</span>
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
