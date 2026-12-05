"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  ChevronRight,
  Download,
  ExternalLink,
  Plus,
} from "lucide-react";
import {
  nice,
  STATUS_TABS,
  statusTone,
  type BeneficiaryItem,
  type Page,
  type RecentActivityItem,
  type SortDirection,
  type SortField,
} from "./beneficiaries-types";

type Props = {
  tab: string;
  onTabChange: (key: string) => void;
  page: Page | null;
  busyList: boolean;
  onRetry: () => void;
  selectedRef: string | null;
  onSelectRow: (ref: string) => void;
  canManage: boolean;
  canExportReports: boolean;
  canViewAssistance: boolean;
  onAddBeneficiary: () => void;
  exportBusy: boolean;
  onExportCsv: (aidHistory: boolean) => void;
  seen: string[];
  cursor: string;
  onPreviousPage: () => void;
  onNextPage: () => void;
  activities: RecentActivityItem[];
  activitiesLoading: boolean;
  showAllActivities: boolean;
  onToggleShowAllActivities: () => void;
};

export function BeneficiariesTableSection(props: Props) {
  const {
    tab,
    onTabChange,
    page,
    busyList,
    onRetry,
    selectedRef,
    onSelectRow,
    canManage,
    canExportReports,
    canViewAssistance,
    onAddBeneficiary,
    exportBusy,
    onExportCsv,
    seen,
    onPreviousPage,
    onNextPage,
    activities,
    activitiesLoading,
    showAllActivities,
    onToggleShowAllActivities,
  } = props;

  const [sortField, setSortField] = useState<SortField>("createdAt");
  const [sortDir, setSortDir] = useState<SortDirection>("desc");
  const [exportOpen, setExportOpen] = useState(false);
  const exportWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (exportWrapRef.current && !exportWrapRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExportOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [exportOpen]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const sortedItems = useMemo<BeneficiaryItem[]>(() => {
    const items = [...(page?.items ?? [])];
    if (sortField === "createdAt" && sortDir === "desc") return items;
    items.sort((a, b) => {
      const av = String(a[sortField] ?? "");
      const bv = String(b[sortField] ?? "");
      const cmp = av.localeCompare(bv, "en-IN", { numeric: true, sensitivity: "base" });
      return sortDir === "asc" ? cmp : -cmp;
    });
    return items;
  }, [page?.items, sortField, sortDir]);

  return (
    <>
      <section className="cg-ben-card cg-ben-list-card" aria-label="Beneficiaries listing">
        <div className="cg-ben-list-topbar">
          <div className="cg-ben-tabs" role="tablist" aria-label="Beneficiary status">
            {STATUS_TABS.map((t) => {
              const count = page?.tabCounts ? page.tabCounts[t.countKey] : undefined;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.key}
                  className={`cg-ben-tab${tab === t.key ? " is-active" : ""}`}
                  onClick={() => onTabChange(t.key)}
                >
                  {t.label}
                  {typeof count === "number" ? ` (${count})` : ""}
                </button>
              );
            })}
          </div>

          <div className="cg-ben-list-actions">
            {canExportReports && (
              <div className="cg-ben-export-wrap" ref={exportWrapRef}>
                <button
                  type="button"
                  className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                  aria-expanded={exportOpen}
                  aria-haspopup="menu"
                  disabled={exportBusy}
                  onClick={() => setExportOpen((v) => !v)}
                >
                  <Download size={14} aria-hidden="true" />
                  <span>{exportBusy ? "Exporting…" : "Export"}</span>
                </button>
                {exportOpen && (
                  <div className="cg-ben-export-menu" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      disabled={exportBusy}
                      onClick={() => {
                        setExportOpen(false);
                        onExportCsv(false);
                      }}
                    >
                      Filtered Register (CSV)
                    </button>
                    {canViewAssistance && (
                      <button
                        type="button"
                        role="menuitem"
                        disabled={exportBusy}
                        onClick={() => {
                          setExportOpen(false);
                          onExportCsv(true);
                        }}
                      >
                        Verified Aid History (CSV)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {canManage && (
              <button
                type="button"
                className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
                onClick={onAddBeneficiary}
              >
                <Plus size={15} strokeWidth={2.3} aria-hidden="true" />
                <span>Add Beneficiary</span>
              </button>
            )}
          </div>
        </div>

        {busyList ? (
          <div style={{ padding: 16, display: "grid", gap: 10 }} aria-label="Loading authorized beneficiaries">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="cg-ben-skeleton" style={{ height: 42, width: "100%" }} />
            ))}
          </div>
        ) : !page ? (
          <div className="cg-ben-empty-box">
            <p style={{ margin: 0 }}>Beneficiary records unavailable.</p>
            <button type="button" className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm" onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : !sortedItems.length ? (
          <div className="cg-ben-empty-box">
            <p style={{ margin: 0 }}>No beneficiaries match the current filters.</p>
          </div>
        ) : (
          <>
            <div className="cg-ben-table-wrap">
              <table className="cg-ben-table">
                <thead>
                  <tr>
                    <th>
                      <button type="button" className="cg-ben-sort-btn" onClick={() => toggleSort("reference")}>
                        <span>Beneficiary ID</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                    <th>
                      <button type="button" className="cg-ben-sort-btn" onClick={() => toggleSort("name")}>
                        <span>Full Name</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                    <th>
                      <button type="button" className="cg-ben-sort-btn" onClick={() => toggleSort("beneficiaryCategory")}>
                        <span>Category</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                    <th>
                      <button type="button" className="cg-ben-sort-btn" onClick={() => toggleSort("beneficiaryType")}>
                        <span>Beneficiary Type</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                    <th>
                      <button type="button" className="cg-ben-sort-btn" onClick={() => toggleSort("gender")}>
                        <span>Gender</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                    <th>
                      <button type="button" className="cg-ben-sort-btn" onClick={() => toggleSort("verification")}>
                        <span>Verification</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                    <th>
                      <button type="button" className="cg-ben-sort-btn" onClick={() => toggleSort("lifecycle")}>
                        <span>Status</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedItems.map((x) => {
                    const isSelected = selectedRef === x.ref;
                    return (
                      <tr
                        key={x.ref}
                        className={isSelected ? "is-selected" : undefined}
                        onClick={() => onSelectRow(x.ref)}
                      >
                        <td>
                          <span className="cg-ben-ref-code">{x.reference}</span>
                        </td>
                        <td>
                          <div className="cg-ben-name-cell">
                            <strong>{x.name}</strong>
                            <small>{nice(x.ageGroup)} · Rev {x.revision}</small>
                          </div>
                        </td>
                        <td>{x.beneficiaryCategory ?? "—"}</td>
                        <td>{x.beneficiaryType}</td>
                        <td>{nice(x.gender)}</td>
                        <td>
                          <span className={`cg-ben-badge cg-ben-badge-${statusTone(x.verification)}`}>
                            {nice(x.verification)}
                          </span>
                        </td>
                        <td>
                          <span className={`cg-ben-badge cg-ben-badge-${statusTone(x.lifecycle)}`}>
                            {nice(x.lifecycle)}
                          </span>
                        </td>
                        <td>
                          <div className="cg-ben-row-actions">
                            <a
                              className="cg-ben-view-link"
                              href={"/admin/beneficiaries/" + x.ref}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span>View</span>
                              <ExternalLink size={12} aria-hidden="true" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="cg-ben-mobile-list" aria-label="Beneficiary cards">
              {sortedItems.map((x) => {
                const isSelected = selectedRef === x.ref;
                return (
                  <article
                    key={x.ref}
                    className={`cg-ben-mobile-card${isSelected ? " is-selected" : ""}`}
                    onClick={() => onSelectRow(x.ref)}
                  >
                    <div className="cg-ben-mobile-card-top">
                      <div>
                        <span className="cg-ben-ref-code">{x.reference}</span>
                        <h3 style={{ margin: "2px 0 0", fontSize: 14, fontWeight: 700 }}>{x.name}</h3>
                      </div>
                      <a
                        className="cg-ben-view-link"
                        href={"/admin/beneficiaries/" + x.ref}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span>View</span>
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <span className={`cg-ben-badge cg-ben-badge-${statusTone(x.verification)}`}>
                        {nice(x.verification)}
                      </span>
                      <span className={`cg-ben-badge cg-ben-badge-${statusTone(x.lifecycle)}`}>
                        {nice(x.lifecycle)}
                      </span>
                    </div>
                    <div className="cg-ben-mobile-card-meta">
                      <div>
                        <span>Type</span>
                        <strong>{x.beneficiaryType}</strong>
                      </div>
                      <div>
                        <span>Category</span>
                        <strong>{x.beneficiaryCategory ?? "—"}</strong>
                      </div>
                      <div>
                        <span>Gender</span>
                        <strong>{nice(x.gender)}</strong>
                      </div>
                      <div>
                        <span>Age Group</span>
                        <strong>{nice(x.ageGroup)}</strong>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}

        {(seen.length > 0 || (page?.hasMore && page.nextCursor)) && (
          <div className="cg-ben-pagination">
            <span>Showing {sortedItems.length} records on current page</span>
            <div style={{ display: "flex", gap: 8 }}>
              {seen.length > 0 && (
                <button
                  type="button"
                  className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                  onClick={onPreviousPage}
                >
                  Previous
                </button>
              )}
              {page?.hasMore && page.nextCursor && (
                <button
                  type="button"
                  className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                  onClick={onNextPage}
                >
                  Next
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="cg-ben-card" aria-label="Recent Beneficiary Activities">
        <div className="cg-ben-activity-head">
          <h2>Recent Beneficiary Activities</h2>
          <button
            type="button"
            className="cg-ben-text-link"
            onClick={onToggleShowAllActivities}
          >
            <span>{showAllActivities ? "Show Recent" : "View All Activities"}</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>

        {activitiesLoading ? (
          <div style={{ display: "grid", gap: 8 }}>
            <div className="cg-ben-skeleton" style={{ height: 34 }} />
            <div className="cg-ben-skeleton" style={{ height: 34 }} />
          </div>
        ) : activities.length === 0 ? (
          <p style={{ margin: 0, fontSize: 12.5, color: "#64748b" }}>
            No beneficiary activity yet.
          </p>
        ) : (
          <div className="cg-ben-activity-list">
            {activities.map((item, idx) => (
              <div key={`${item.beneficiaryRef}-${item.revision}-${idx}`} className="cg-ben-activity-item">
                <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                  <div>
                    <a href={"/admin/beneficiaries/" + item.beneficiaryRef}>
                      {item.beneficiaryName}
                    </a>{" "}
                    <span className="cg-ben-ref-code">({item.reference})</span>
                  </div>
                  <div style={{ fontSize: 12, color: "#475569" }}>
                    <strong>{nice(item.action)}</strong> by {item.actorName} · Rev {item.revision}
                    {item.reason ? ` — ${item.reason}` : ""}
                  </div>
                </div>
                <span style={{ fontSize: 11.5, color: "#64748b", whiteSpace: "nowrap" }}>
                  {new Date(item.at).toLocaleString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
