"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  CalendarClock,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  HeartHandshake,
  Info,
  Lock,
  MapPin,
  RefreshCw,
  Search,
  SearchX,
} from "lucide-react";
import type {
  CG05Activity,
  CG05ActivityList,
  CG05Task,
  CG05TaskList,
  CG05Visit,
  CG05VisitList,
} from "@careganga/api-contracts";
import { niceLabel, PRIORITY_META } from "./projects-types";

export type RelatedKind = "Tasks" | "Field Visits" | "Activities" | "Beneficiaries";

export type BeneficiaryRow = {
  ref: string;
  reference: string;
  name: string;
  beneficiaryCategory: string | null;
  beneficiaryType: string;
  gender: string;
  ageGroup: string;
  consentRevoked: boolean;
  verification: string;
  lifecycle: string;
};

export type BeneficiariesResponse = {
  summary: { total: number; active?: number; verified?: number };
  items: BeneficiaryRow[];
  hasMore: boolean;
  nextCursor: string | null;
};

export type BeneficiariesErrorKind =
  | "auth"
  | "forbidden"
  | "network"
  | "malformed"
  | "server";

export type BeneficiariesFetchState = {
  loading: boolean;
  error: string;
  errorStatus?: number | null;
  errorKind?: BeneficiariesErrorKind | null;
  data: BeneficiariesResponse | null;
};

export class RelatedFetchError extends Error {
  status: number | null;
  kind: BeneficiariesErrorKind;

  constructor(
    message: string,
    kind: BeneficiariesErrorKind,
    status: number | null = null
  ) {
    super(message);
    this.name = "RelatedFetchError";
    this.kind = kind;
    this.status = status;
  }
}

export function isValidBeneficiariesResponse(
  raw: unknown
): raw is BeneficiariesResponse {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const x = raw as Record<string, unknown>;
  if (!Array.isArray(x.items) || typeof x.hasMore !== "boolean") return false;
  if (!x.summary || typeof x.summary !== "object" || Array.isArray(x.summary)) {
    return false;
  }
  const total = (x.summary as Record<string, unknown>).total;
  if (typeof total !== "number" || !Number.isFinite(total) || total < 0) {
    return false;
  }
  if (x.items.length === 0 && total > 0) {
    return false;
  }
  return x.items.every((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    const row = item as Record<string, unknown>;
    return (
      typeof row.ref === "string" &&
      typeof row.reference === "string" &&
      typeof row.name === "string" &&
      typeof row.beneficiaryType === "string" &&
      typeof row.verification === "string" &&
      typeof row.lifecycle === "string" &&
      typeof row.consentRevoked === "boolean"
    );
  });
}

export async function fetchRelatedJson<T>(
  url: string,
  signal: AbortSignal,
  fallbackMessage: string,
  validator?: (raw: unknown) => raw is T
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new RelatedFetchError(fallbackMessage, "network", null);
  }

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const serverMsg =
      json &&
      typeof json === "object" &&
      "message" in json &&
      typeof (json as { message?: unknown }).message === "string" &&
      (json as { message: string }).message.trim()
        ? (json as { message: string }).message.trim()
        : null;

    if (res.status === 401) {
      throw new RelatedFetchError(
        serverMsg || "Sign in again to view these records.",
        "auth",
        401
      );
    }
    if (res.status === 403) {
      throw new RelatedFetchError(
        serverMsg ||
          "Your current role or branch scope does not allow viewing these records.",
        "forbidden",
        403
      );
    }
    throw new RelatedFetchError(
      serverMsg || fallbackMessage,
      "server",
      res.status
    );
  }

  if (json === null || (validator && !validator(json))) {
    throw new RelatedFetchError(
      "Unexpected response received. Retry or check the module directly.",
      "malformed",
      res.status
    );
  }
  return json as T;
}

type CachedTabState = {
  loading: boolean;
  error: string;
  errorStatus?: number | null;
  errorKind?: BeneficiariesErrorKind | null;
  data: unknown;
};

const TAB_CONFIG: Record<
  RelatedKind,
  {
    permission: string;
    path: string;
    href: string;
    title: string;
    subtitle: string;
  }
> = {
  Beneficiaries: {
    permission: "beneficiaries.view",
    path: "/api/beneficiaries",
    href: "/admin/beneficiaries",
    title: "Project Beneficiaries",
    subtitle:
      "Authorized beneficiaries linked to this project. Consent withdrawal and privacy restrictions are strictly enforced.",
  },
  "Field Visits": {
    permission: "projects.visits.view",
    path: "/api/field-visits",
    href: "/admin/field-visits",
    title: "Project Field Visits",
    subtitle: "Scheduled, active, and completed field visits linked to this project.",
  },
  Tasks: {
    permission: "projects.tasks.view",
    path: "/api/project-tasks",
    href: "/admin/tasks",
    title: "Project Tasks",
    subtitle:
      "Task assignments and measured progress contributing to overall project completion.",
  },
  Activities: {
    permission: "projects.activities.view",
    path: "/api/activities",
    href: "/admin/activities",
    title: "Project Activities & Events",
    subtitle: "Operational activities and foundation events linked to this project.",
  },
};

function badgeTone(status: string): string {
  if (
    ["COMPLETED", "VERIFIED", "ACTIVE", "APPROVED"].includes(status)
  ) {
    return "cg-pd-badge-green";
  }
  if (
    ["IN_PROGRESS", "ONGOING", "ASSIGNED", "SCHEDULED", "PLANNED"].includes(
      status
    )
  ) {
    return "cg-pd-badge-blue";
  }
  if (
    ["PENDING_APPROVAL", "PENDING_PROOF", "SUBMITTED", "RETURNED", "UNDER_REVIEW"].includes(
      status
    )
  ) {
    return "cg-pd-badge-amber";
  }
  if (["CANCELLED", "REJECTED"].includes(status)) {
    return "cg-pd-badge-red";
  }
  return "cg-pd-badge-slate";
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
}

export function ProjectRelatedRecords({
  projectRef,
  projectStatus,
  actions,
  activeKind,
  beneficiariesState,
  onRefreshBeneficiaries,
}: {
  projectRef: string;
  projectStatus?: string;
  actions: string[];
  activeKind: RelatedKind;
  beneficiariesState?: BeneficiariesFetchState;
  onRefreshBeneficiaries?: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const cfg = TAB_CONFIG[activeKind];
  const hasPermission = actions.includes(cfg.permission);

  const [cache, setCache] = useState<Partial<Record<RelatedKind, CachedTabState>>>({});
  const [offsetByKind, setOffsetByKind] = useState<Record<RelatedKind, number>>({
    Beneficiaries: 0,
    "Field Visits": 0,
    Tasks: 0,
    Activities: 0,
  });
  const [searchByKind, setSearchByKind] = useState<Record<RelatedKind, string>>({
    Beneficiaries: "",
    "Field Visits": "",
    Tasks: "",
    Activities: "",
  });
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [revisionByKind, setRevisionByKind] = useState<Record<RelatedKind, number>>({
    Beneficiaries: 0,
    "Field Visits": 0,
    Tasks: 0,
    Activities: 0,
  });

  useEffect(() => {
    setStatusFilter("ALL");
  }, [activeKind]);

  // Reset local tab cache when projectRef changes
  useEffect(() => {
    setCache({});
    setOffsetByKind({
      Beneficiaries: 0,
      "Field Visits": 0,
      Tasks: 0,
      Activities: 0,
    });
  }, [projectRef]);

  const useExternalBeneficiaries =
    activeKind === "Beneficiaries" &&
    beneficiariesState !== undefined &&
    offsetByKind.Beneficiaries === 0;

  const currentOffset = offsetByKind[activeKind];
  const currentRevision = revisionByKind[activeKind];

  useEffect(() => {
    if (!hasPermission) return;
    if (useExternalBeneficiaries) return;

    const ac = new AbortController();
    setCache((prev) => ({
      ...prev,
      [activeKind]: {
        loading: true,
        error: "",
        errorStatus: null,
        errorKind: null,
        data: prev[activeKind]?.data ?? null,
      },
    }));

    const params = new URLSearchParams({ projectRef });
    if (activeKind !== "Beneficiaries" && currentOffset > 0) {
      params.set("offset", String(currentOffset));
    }

    const fallbackMsg = `Current ${activeKind.toLowerCase()} unavailable.`;
    const validator =
      activeKind === "Beneficiaries"
        ? isValidBeneficiariesResponse
        : (raw: unknown): raw is { items: unknown[] } =>
            Boolean(
              raw &&
                typeof raw === "object" &&
                !Array.isArray(raw) &&
                Array.isArray((raw as { items?: unknown }).items)
            );

    void fetchRelatedJson<unknown>(
      `${cfg.path}?${params}`,
      ac.signal,
      fallbackMsg,
      validator
    )
      .then((json) => {
        if (!ac.signal.aborted) {
          setCache((prev) => ({
            ...prev,
            [activeKind]: {
              loading: false,
              error: "",
              errorStatus: null,
              errorKind: null,
              data: json,
            },
          }));
        }
      })
      .catch((e) => {
        if (!ac.signal.aborted) {
          const errStatus =
            e instanceof RelatedFetchError ? e.status : null;
          const errKind =
            e instanceof RelatedFetchError ? e.kind : "network";
          setCache((prev) => ({
            ...prev,
            [activeKind]: {
              loading: false,
              error: e instanceof Error ? e.message : fallbackMsg,
              errorStatus: errStatus,
              errorKind: errKind,
              data: null,
            },
          }));
        }
      });

    return () => ac.abort();
  }, [
    hasPermission,
    useExternalBeneficiaries,
    activeKind,
    cfg.path,
    projectRef,
    currentOffset,
    currentRevision,
  ]);

  const activeState: CachedTabState = useExternalBeneficiaries
    ? {
        loading: beneficiariesState!.loading,
        error: beneficiariesState!.error,
        errorStatus: beneficiariesState!.errorStatus ?? null,
        errorKind: beneficiariesState!.errorKind ?? null,
        data: beneficiariesState!.data,
      }
    : cache[activeKind] ?? {
        loading: false,
        error: "",
        errorStatus: null,
        errorKind: null,
        data: null,
      };

  const triggerRefresh = useCallback(() => {
    if (activeState.loading) return;
    if (useExternalBeneficiaries && onRefreshBeneficiaries) {
      onRefreshBeneficiaries();
      return;
    }
    setRevisionByKind((prev) => ({
      ...prev,
      [activeKind]: prev[activeKind] + 1,
    }));
  }, [activeState.loading, useExternalBeneficiaries, onRefreshBeneficiaries, activeKind]);

  const query = searchByKind[activeKind].trim().toLowerCase();

  const Icon =
    activeKind === "Beneficiaries"
      ? HeartHandshake
      : activeKind === "Field Visits"
      ? MapPin
      : activeKind === "Tasks"
      ? CheckSquare
      : Activity;

  const { totalCount, hasMore, statusChoices, filteredRows } = useMemo(() => {
    const raw = activeState.data;
    if (!raw) {
      return {
        totalCount: null as number | null,
        hasMore: false,
        statusChoices: [] as string[],
        filteredRows: [] as unknown[],
      };
    }

    if (activeKind === "Beneficiaries") {
      const b = raw as BeneficiariesResponse;
      const statuses = Array.from(
        new Set(b.items.map((x) => x.verification))
      );
      const rows = b.items.filter((x) => {
        const matchStatus =
          statusFilter === "ALL" || x.verification === statusFilter;
        const matchQuery =
          !query ||
          x.reference.toLowerCase().includes(query) ||
          x.name.toLowerCase().includes(query) ||
          (x.beneficiaryCategory ?? "").toLowerCase().includes(query) ||
          x.beneficiaryType.toLowerCase().includes(query);
        return matchStatus && matchQuery;
      });
      return {
        totalCount: b.summary?.total ?? b.items.length,
        hasMore: b.hasMore,
        statusChoices: statuses,
        filteredRows: rows,
      };
    }

    if (activeKind === "Field Visits") {
      const v = raw as CG05VisitList;
      const statuses = Array.from(new Set(v.items.map((x) => x.status)));
      const rows = v.items.filter((x) => {
        const matchStatus = statusFilter === "ALL" || x.status === statusFilter;
        const matchQuery =
          !query ||
          x.code.toLowerCase().includes(query) ||
          x.visitType.toLowerCase().includes(query) ||
          x.actor.toLowerCase().includes(query) ||
          x.location.toLowerCase().includes(query);
        return matchStatus && matchQuery;
      });
      return {
        totalCount: v.total,
        hasMore: v.hasMore,
        statusChoices: statuses,
        filteredRows: rows,
      };
    }

    if (activeKind === "Tasks") {
      const t = raw as CG05TaskList;
      const statuses = Array.from(new Set(t.items.map((x) => x.status)));
      const rows = t.items.filter((x) => {
        const matchStatus = statusFilter === "ALL" || x.status === statusFilter;
        const matchQuery =
          !query ||
          x.code.toLowerCase().includes(query) ||
          x.title.toLowerCase().includes(query) ||
          x.taskType.toLowerCase().includes(query) ||
          (x.assignee ?? "").toLowerCase().includes(query);
        return matchStatus && matchQuery;
      });
      return {
        totalCount: t.counts.total,
        hasMore: t.hasMore,
        statusChoices: statuses,
        filteredRows: rows,
      };
    }

    const a = raw as CG05ActivityList;
    const statuses = Array.from(new Set(a.items.map((x) => x.status)));
    const rows = a.items.filter((x) => {
      const matchStatus = statusFilter === "ALL" || x.status === statusFilter;
      const matchQuery =
        !query ||
        x.code.toLowerCase().includes(query) ||
        x.title.toLowerCase().includes(query) ||
        x.category.toLowerCase().includes(query) ||
        x.owner.toLowerCase().includes(query);
      return matchStatus && matchQuery;
    });
    return {
      totalCount: a.counts.total,
      hasMore: a.hasMore,
      statusChoices: statuses,
      filteredRows: rows,
    };
  }, [activeState.data, activeKind, query, statusFilter]);

  if (!hasPermission) {
    return (
      <section id="cg05-related" className="cg-proj-card cg-pd-card">
        <div className="cg-pd-empty-inline">
          <AlertCircle size={20} aria-hidden="true" />
          <span>Your current role does not permit viewing {activeKind}.</span>
        </div>
      </section>
    );
  }

  return (
    <section id="cg05-related" className="cg-proj-card cg-pd-card">
      <div className="cg-pd-card-head">
        <div className="cg-pd-card-title-group">
          <span className="cg-pd-card-icon" aria-hidden="true">
            <Icon size={17} />
          </span>
          <div>
            <h3>
              {cfg.title}
              {totalCount !== null ? ` (${totalCount.toLocaleString("en-IN")})` : ""}
            </h3>
            <p className="cg-pd-card-sub">{cfg.subtitle}</p>
          </div>
        </div>

        <div className="cg-pd-card-actions">
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
            disabled={activeState.loading}
            onClick={triggerRefresh}
          >
            <RefreshCw
              size={13}
              className={activeState.loading ? "cg-cov-spin" : ""}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
          <a
            href={cfg.href}
            className="cg-proj-btn cg-proj-btn-indigo cg-proj-btn-sm"
            style={{ textDecoration: "none" }}
          >
            <span>Open {activeKind}</span>
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Filter Toolbar (only shown once non-empty records exist and no error) */}
      {!activeState.error && activeState.data !== null && (totalCount ?? 0) > 0 && (
        <div className="cg-pd-tab-toolbar">
          <div className="cg-pd-filter-inputs">
            <div className="cg-proj-input-icon-wrap is-left" style={{ minWidth: 220 }}>
              <Search
                size={14}
                className="cg-proj-input-lead-icon"
                aria-hidden="true"
              />
              <input
                type="text"
                className="cg-proj-input"
                value={searchByKind[activeKind]}
                placeholder={`Search ${activeKind.toLowerCase()}…`}
                onChange={(e) =>
                  setSearchByKind((prev) => ({
                    ...prev,
                    [activeKind]: e.target.value,
                  }))
                }
              />
            </div>

            {statusChoices.length > 0 && (
              <select
                aria-label={`Filter ${activeKind} by status`}
                className="cg-proj-select"
                style={{ width: "auto", minWidth: 160 }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                {statusChoices.map((st) => (
                  <option key={st} value={st}>
                    {niceLabel(st)}
                  </option>
                ))}
              </select>
            )}
          </div>

          <span className="cg-pd-count-pill">
            {filteredRows.length}{" "}
            {filteredRows.length === 1 ? "record" : "records"} shown
          </span>
        </div>
      )}

      {activeState.loading && !activeState.data ? (
        <div
          className="cg-pd-ben-skeleton"
          role="status"
          aria-label={`Loading ${activeKind.toLowerCase()}`}
          aria-busy="true"
        >
          <div className="cg-pd-ben-skel-bar">
            <div className="cg-proj-skeleton" style={{ width: 220, height: 34, borderRadius: 8 }} />
            <div className="cg-proj-skeleton" style={{ width: 96, height: 22, borderRadius: 999 }} />
          </div>
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="cg-pd-ben-skel-row">
              <div className="cg-proj-skeleton" style={{ width: "20%", height: 18, borderRadius: 6 }} />
              <div className="cg-proj-skeleton" style={{ width: "26%", height: 14, borderRadius: 6 }} />
              <div className="cg-proj-skeleton" style={{ width: "16%", height: 14, borderRadius: 6 }} />
              <div className="cg-proj-skeleton" style={{ width: "14%", height: 20, borderRadius: 999 }} />
            </div>
          ))}
        </div>
      ) : activeState.error ? (
        <div
          className={`cg-pd-error-panel ${
            activeState.errorKind === "forbidden"
              ? "is-forbidden"
              : activeState.errorKind === "auth"
              ? "is-auth"
              : ""
          }`}
          role="alert"
        >
          <div className="cg-pd-error-icon" aria-hidden="true">
            {activeState.errorKind === "forbidden" ? (
              <Lock size={20} />
            ) : (
              <AlertCircle size={20} />
            )}
          </div>
          <div className="cg-pd-error-copy">
            <strong>
              {activeState.errorKind === "auth"
                ? "Session Expired"
                : activeState.errorKind === "forbidden"
                ? "Access Restricted for This Project"
                : activeState.errorKind === "malformed"
                ? "Unexpected Response Format"
                : `Unable to Load ${activeKind}`}
            </strong>
            <p>{activeState.error}</p>
            {activeState.errorKind === "forbidden" && (
              <small>
                Requires active branch or Foundation scope plus{" "}
                <code>projects.view</code> and <code>beneficiaries.view</code>.
              </small>
            )}
          </div>
          <div className="cg-pd-error-actions">
            {activeState.errorKind === "auth" && (
              <a
                href="/admin/login"
                className="cg-proj-btn cg-proj-btn-primary cg-proj-btn-sm"
                style={{ textDecoration: "none" }}
              >
                Sign in again
              </a>
            )}
            <button
              type="button"
              className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
              disabled={activeState.loading}
              onClick={triggerRefresh}
            >
              <RefreshCw
                size={13}
                className={activeState.loading ? "cg-cov-spin" : ""}
                aria-hidden="true"
              />
              <span>Retry</span>
            </button>
          </div>
        </div>
      ) : activeState.data !== null && filteredRows.length === 0 ? (
        query || statusFilter !== "ALL" ? (
          <div className="cg-pd-empty-inline">
            <SearchX size={20} aria-hidden="true" />
            <strong>No matching {activeKind.toLowerCase()}</strong>
            <span>Try clearing your search or status filter.</span>
            <button
              type="button"
              className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
              onClick={() => {
                setSearchByKind((prev) => ({ ...prev, [activeKind]: "" }));
                setStatusFilter("ALL");
              }}
            >
              Clear Filters
            </button>
          </div>
        ) : activeKind === "Beneficiaries" ? (
          <motion.div
            className="cg-pd-empty-showcase"
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="cg-pd-empty-icon" aria-hidden="true">
              <HeartHandshake size={28} strokeWidth={1.75} />
            </div>
            <h4>No Beneficiaries Linked Yet</h4>
            <p>
              Beneficiaries associated with this project will appear here once they
              are linked.
            </p>
            <div className="cg-pd-empty-actions">
              {hasPermission && (
                <a
                  href={cfg.href}
                  className="cg-proj-btn cg-proj-btn-primary"
                  style={{ textDecoration: "none" }}
                >
                  <span>Open Beneficiaries</span>
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              )}
              <button
                type="button"
                className="cg-proj-btn cg-proj-btn-secondary"
                disabled={activeState.loading}
                onClick={triggerRefresh}
              >
                <RefreshCw
                  size={14}
                  className={activeState.loading ? "cg-cov-spin" : ""}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>
            </div>
            <div className="cg-pd-empty-guide">
              <Info size={14} aria-hidden="true" />
              <span>
                {projectStatus && projectStatus !== "ACTIVE"
                  ? `This project is currently ${niceLabel(
                      projectStatus
                    )}. Authorized staff can link consented beneficiaries from the Beneficiaries module (Profile → Project Links) once the project is Active in the permitted branch scope.`
                  : "Authorized staff can link consented beneficiaries to this Active project from the Beneficiaries module (Intake drawer or Beneficiary Profile → Project Links)."}
              </span>
            </div>
          </motion.div>
        ) : (
          <div className="cg-pd-empty-inline">
            <Icon size={22} aria-hidden="true" />
            <strong>No permitted {activeKind.toLowerCase()} found</strong>
            <span>
              No {activeKind.toLowerCase()} records are linked to this project yet.
            </span>
          </div>
        )
      ) : (
        <>
          {/* Contextual Desktop Table per Entity */}
          {activeKind === "Beneficiaries" && (
            <BeneficiariesTable
              rows={filteredRows as BeneficiaryRow[]}
              baseHref={cfg.href}
            />
          )}
          {activeKind === "Field Visits" && (
            <FieldVisitsTable
              rows={filteredRows as CG05Visit[]}
              baseHref={cfg.href}
            />
          )}
          {activeKind === "Tasks" && (
            <TasksTable
              rows={filteredRows as CG05Task[]}
              baseHref={cfg.href}
            />
          )}
          {activeKind === "Activities" && (
            <ActivitiesTable
              rows={filteredRows as CG05Activity[]}
              baseHref={cfg.href}
            />
          )}
        </>
      )}

      {/* Pagination (where offset pagination exists) */}
      {activeKind !== "Beneficiaries" && (hasMore || currentOffset > 0) && (
        <div className="cg-pd-pager">
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
            disabled={currentOffset === 0 || activeState.loading}
            onClick={() =>
              setOffsetByKind((prev) => ({
                ...prev,
                [activeKind]: Math.max(0, prev[activeKind] - (activeKind === "Field Visits" ? 50 : 25)),
              }))
            }
          >
            <ChevronLeft size={14} aria-hidden="true" />
            <span>Previous</span>
          </button>
          <span className="cg-pd-muted-sm">
            Page{" "}
            {Math.floor(
              currentOffset / (activeKind === "Field Visits" ? 50 : 25)
            ) + 1}
          </span>
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
            disabled={!hasMore || activeState.loading}
            onClick={() =>
              setOffsetByKind((prev) => ({
                ...prev,
                [activeKind]:
                  prev[activeKind] + (activeKind === "Field Visits" ? 50 : 25),
              }))
            }
          >
            <span>Next</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {activeKind === "Beneficiaries" && hasMore && (
        <p className="cg-pd-muted-sm">
          Showing most recent 30 beneficiaries. Open the Beneficiaries module for
          full directory pagination.
        </p>
      )}
    </section>
  );
}

/* ==========================================================================
   TAB-SPECIFIC CONTEXTUAL TABLES & MOBILE ENTITY CARDS
   ========================================================================== */

function BeneficiariesTable({
  rows,
  baseHref,
}: {
  rows: BeneficiaryRow[];
  baseHref: string;
}) {
  return (
    <>
      <div className="cg-proj-table-wrap cg-pd-desktop-table">
        <table className="cg-proj-table">
          <thead>
            <tr>
              <th>Beneficiary ID</th>
              <th>Display Identity</th>
              <th>Category</th>
              <th>Type</th>
              <th>Verification</th>
              <th>Lifecycle</th>
              <th style={{ textAlign: "right" }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.ref}>
                <td>
                  <span className="cg-proj-code-chip">{r.reference}</span>
                </td>
                <td>
                  <strong style={{ color: r.consentRevoked ? "#64748b" : "#0f172a" }}>
                    {r.name}
                  </strong>
                </td>
                <td>{r.consentRevoked ? "Restricted" : r.beneficiaryCategory || "—"}</td>
                <td>{niceLabel(r.beneficiaryType)}</td>
                <td>
                  <span
                    className={`cg-proj-status-badge ${badgeTone(r.verification)}`}
                  >
                    {niceLabel(r.verification)}
                  </span>
                </td>
                <td>
                  <span
                    className={`cg-proj-status-badge ${badgeTone(r.lifecycle)}`}
                  >
                    {niceLabel(r.lifecycle)}
                  </span>
                </td>
                <td style={{ textAlign: "right" }}>
                  <a
                    href={`${baseHref}/${encodeURIComponent(r.ref)}`}
                    className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                    style={{ textDecoration: "none" }}
                  >
                    <Eye size={13} aria-hidden="true" />
                    <span>View</span>
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cg-pd-mobile-cards">
        {rows.map((r) => (
          <article key={r.ref} className="cg-pd-mobile-entity-card">
            <div className="cg-pd-mobile-entity-top">
              <span className="cg-proj-code-chip">{r.reference}</span>
              <span
                className={`cg-proj-status-badge ${badgeTone(r.verification)}`}
              >
                {niceLabel(r.verification)}
              </span>
            </div>
            <strong style={{ fontSize: 13 }}>{r.name}</strong>
            <div className="cg-pd-mobile-kv">
              <span>
                <small>Category</small>
                {r.consentRevoked ? "Restricted" : r.beneficiaryCategory || "—"}
              </span>
              <span>
                <small>Lifecycle</small>
                {niceLabel(r.lifecycle)}
              </span>
            </div>
            <div className="cg-pd-mobile-entity-foot">
              <a
                href={`${baseHref}/${encodeURIComponent(r.ref)}`}
                className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                style={{ textDecoration: "none" }}
              >
                <Eye size={13} aria-hidden="true" />
                <span>View Profile</span>
              </a>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function FieldVisitsTable({
  rows,
  baseHref,
}: {
  rows: CG05Visit[];
  baseHref: string;
}) {
  return (
    <>
      <div className="cg-proj-table-wrap cg-pd-desktop-table">
        <table className="cg-proj-table">
          <thead>
            <tr>
              <th>Visit Reference</th>
              <th>Visit Type</th>
              <th>Location</th>
              <th>Assigned Visitor</th>
              <th>Scheduled Date</th>
              <th>Visit Status</th>
              <th style={{ textAlign: "right" }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.ref}>
                <td>
                  <a
                    href={`${baseHref}/${encodeURIComponent(v.ref)}`}
                    className="cg-proj-code-link"
                  >
                    {v.code}
                  </a>
                </td>
                <td>
                  <strong>{v.visitType}</strong>
                </td>
                <td>{v.location || "—"}</td>
                <td>{v.actor}</td>
                <td className="cg-proj-date-val">
                  {formatDateTime(v.plannedAt)}
                </td>
                <td>
                  <span
                    className={`cg-proj-status-badge ${badgeTone(v.status)}`}
                  >
                    {niceLabel(v.status)}
                  </span>
                </td>
                <td style={{ textAlign: "right" }}>
                  <a
                    href={`${baseHref}/${encodeURIComponent(v.ref)}`}
                    className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                    style={{ textDecoration: "none" }}
                  >
                    <Eye size={13} aria-hidden="true" />
                    <span>View</span>
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cg-pd-mobile-cards">
        {rows.map((v) => (
          <article key={v.ref} className="cg-pd-mobile-entity-card">
            <div className="cg-pd-mobile-entity-top">
              <span className="cg-proj-code-chip">{v.code}</span>
              <span className={`cg-proj-status-badge ${badgeTone(v.status)}`}>
                {niceLabel(v.status)}
              </span>
            </div>
            <strong style={{ fontSize: 13 }}>{v.visitType}</strong>
            <div className="cg-pd-mobile-kv">
              <span>
                <small>Visitor</small>
                {v.actor}
              </span>
              <span>
                <small>Location</small>
                {v.location || "—"}
              </span>
              <span>
                <small>Scheduled</small>
                {formatDateTime(v.plannedAt)}
              </span>
            </div>
            <div className="cg-pd-mobile-entity-foot">
              <a
                href={`${baseHref}/${encodeURIComponent(v.ref)}`}
                className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                style={{ textDecoration: "none" }}
              >
                <Eye size={13} aria-hidden="true" />
                <span>View Visit</span>
              </a>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function TasksTable({
  rows,
  baseHref,
}: {
  rows: CG05Task[];
  baseHref: string;
}) {
  return (
    <>
      <div className="cg-proj-table-wrap cg-pd-desktop-table">
        <table className="cg-proj-table">
          <thead>
            <tr>
              <th>Task Reference</th>
              <th>Task Title</th>
              <th>Assigned Person</th>
              <th>Priority</th>
              <th>Due Date</th>
              <th>Task Status</th>
              <th>Progress</th>
              <th style={{ textAlign: "right" }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const prio = PRIORITY_META[t.priority] ?? PRIORITY_META.NORMAL;
              return (
                <tr key={t.ref}>
                  <td>
                    <a
                      href={`${baseHref}/${encodeURIComponent(t.ref)}`}
                      className="cg-proj-code-link"
                    >
                      {t.code}
                    </a>
                  </td>
                  <td>
                    <div className="cg-proj-name-cell">
                      <a
                        href={`${baseHref}/${encodeURIComponent(t.ref)}`}
                        className="cg-proj-name-link"
                      >
                        {t.title}
                      </a>
                      <small className="cg-proj-muted-text">{t.taskType}</small>
                    </div>
                  </td>
                  <td>
                    <span>{t.assignee ?? "Unassigned"}</span>
                    {t.assignee && !t.assignmentCurrent && (
                      <small
                        style={{
                          display: "block",
                          color: "#b45309",
                          fontSize: 10.5,
                        }}
                      >
                        Assignment not current
                      </small>
                    )}
                  </td>
                  <td>
                    <span
                      className="cg-proj-status-badge"
                      style={{ color: prio.color, backgroundColor: prio.bg }}
                    >
                      {prio.label}
                    </span>
                  </td>
                  <td className="cg-proj-date-val">
                    <span>{t.dueDate ?? "Not set"}</span>
                    {t.overdue && (
                      <small
                        style={{
                          display: "block",
                          color: "#dc2626",
                          fontWeight: 700,
                        }}
                      >
                        Overdue
                      </small>
                    )}
                  </td>
                  <td>
                    <span
                      className={`cg-proj-status-badge ${badgeTone(t.status)}`}
                    >
                      {niceLabel(t.status)}
                    </span>
                  </td>
                  <td>
                    {t.progressPercent != null ? (
                      <div className="cg-proj-progress-cell">
                        <span className="cg-proj-progress-pct">
                          {t.progressPercent}%
                        </span>
                        <div className="cg-proj-progress-track">
                          <div
                            className="cg-proj-progress-fill"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.max(0, t.progressPercent)
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    ) : (
                      <span className="cg-proj-muted-text">Not measured</span>
                    )}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <a
                      href={`${baseHref}/${encodeURIComponent(t.ref)}`}
                      className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                      style={{ textDecoration: "none" }}
                    >
                      <Eye size={13} aria-hidden="true" />
                      <span>View</span>
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="cg-pd-mobile-cards">
        {rows.map((t) => {
          const prio = PRIORITY_META[t.priority] ?? PRIORITY_META.NORMAL;
          return (
            <article key={t.ref} className="cg-pd-mobile-entity-card">
              <div className="cg-pd-mobile-entity-top">
                <span className="cg-proj-code-chip">{t.code}</span>
                <span className={`cg-proj-status-badge ${badgeTone(t.status)}`}>
                  {niceLabel(t.status)}
                </span>
              </div>
              <strong style={{ fontSize: 13 }}>{t.title}</strong>
              <div className="cg-pd-mobile-kv">
                <span>
                  <small>Assignee</small>
                  {t.assignee ?? "Unassigned"}
                </span>
                <span>
                  <small>Priority</small>
                  {prio.label}
                </span>
                <span>
                  <small>Due Date</small>
                  {t.dueDate ?? "Not set"}
                </span>
                <span>
                  <small>Progress</small>
                  {t.progressPercent != null
                    ? `${t.progressPercent}%`
                    : "Not measured"}
                </span>
              </div>
              <div className="cg-pd-mobile-entity-foot">
                <a
                  href={`${baseHref}/${encodeURIComponent(t.ref)}`}
                  className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                  style={{ textDecoration: "none" }}
                >
                  <Eye size={13} aria-hidden="true" />
                  <span>View Task</span>
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}

function ActivitiesTable({
  rows,
  baseHref,
}: {
  rows: CG05Activity[];
  baseHref: string;
}) {
  return (
    <>
      <div className="cg-proj-table-wrap cg-pd-desktop-table">
        <table className="cg-proj-table">
          <thead>
            <tr>
              <th>Activity Reference</th>
              <th>Activity Name</th>
              <th>Category</th>
              <th>Assigned Owner</th>
              <th>Scheduled Start</th>
              <th>Status</th>
              <th style={{ textAlign: "right" }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.ref}>
                <td>
                  <a
                    href={`${baseHref}/${encodeURIComponent(a.ref)}`}
                    className="cg-proj-code-link"
                  >
                    {a.code}
                  </a>
                </td>
                <td>
                  <div className="cg-proj-name-cell">
                    <a
                      href={`${baseHref}/${encodeURIComponent(a.ref)}`}
                      className="cg-proj-name-link"
                    >
                      {a.title}
                    </a>
                    <small className="cg-proj-muted-text">
                      {niceLabel(a.kind)} · {a.activityType}
                    </small>
                  </div>
                </td>
                <td>{a.category}</td>
                <td>
                  <span>{a.owner}</span>
                  {!a.ownerCurrent && (
                    <small
                      style={{
                        display: "block",
                        color: "#b45309",
                        fontSize: 10.5,
                      }}
                    >
                      Owner not current
                    </small>
                  )}
                </td>
                <td className="cg-proj-date-val">
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <CalendarClock size={12} aria-hidden="true" />
                    {formatDateTime(a.scheduledStart)}
                  </span>
                </td>
                <td>
                  <span
                    className={`cg-proj-status-badge ${badgeTone(a.status)}`}
                  >
                    {niceLabel(a.status)}
                  </span>
                </td>
                <td style={{ textAlign: "right" }}>
                  <a
                    href={`${baseHref}/${encodeURIComponent(a.ref)}`}
                    className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                    style={{ textDecoration: "none" }}
                  >
                    <Eye size={13} aria-hidden="true" />
                    <span>View</span>
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cg-pd-mobile-cards">
        {rows.map((a) => (
          <article key={a.ref} className="cg-pd-mobile-entity-card">
            <div className="cg-pd-mobile-entity-top">
              <span className="cg-proj-code-chip">{a.code}</span>
              <span className={`cg-proj-status-badge ${badgeTone(a.status)}`}>
                {niceLabel(a.status)}
              </span>
            </div>
            <strong style={{ fontSize: 13 }}>{a.title}</strong>
            <div className="cg-pd-mobile-kv">
              <span>
                <small>Category</small>
                {a.category}
              </span>
              <span>
                <small>Owner</small>
                {a.owner}
              </span>
              <span>
                <small>Scheduled</small>
                {formatDateTime(a.scheduledStart)}
              </span>
            </div>
            <div className="cg-pd-mobile-entity-foot">
              <a
                href={`${baseHref}/${encodeURIComponent(a.ref)}`}
                className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                style={{ textDecoration: "none" }}
              >
                <Eye size={13} aria-hidden="true" />
                <span>View Activity</span>
              </a>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
