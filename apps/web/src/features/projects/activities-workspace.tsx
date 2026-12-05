"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useReducedMotion } from "framer-motion";
import { AlertCircle, ArrowLeft, CheckCircle2, RefreshCw } from "lucide-react";
import type {
  CG05ActivityDetail,
  CG05ActivityList,
  CG05ActivityOptions,
  CG05ActivityStatus,
  CG05Option,
} from "@careganga/api-contracts";
import "./activities.css";
import { ActivitiesFilters } from "./activities-filters";
import { ActivitiesKpiGrid } from "./activities-kpis";
import { ActivitiesAsideColumn } from "./activities-panels";
import { ActivityDetailSkeleton } from "./activities-skeletons";
import { ActivitiesTableCard } from "./activities-table";
import { ActivitiesToastContainer } from "./activities-toast";
import {
  emptyActivityDraft,
  emptyActivityFilters,
  fromActivityDetail,
  isActivityAssignmentValid,
  validActivityCount,
  type ActivityCommand,
  type ActivityDraft,
  type ActivityFilterState,
  type ActivityFormMode,
  type ActivityToastItem,
} from "./activities-types";
import { ActivityDetailView } from "./activity-detail-view";
import { ActivityFormDrawer } from "./activity-form-drawer";

async function api<T>(path: string, c?: ActivityCommand): Promise<T> {
  const r = await fetch("/api/activities" + path, {
    cache: "no-store",
    ...(c
      ? {
          method: c.method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(c.body),
        }
      : {}),
  });
  const v = await r.json().catch(() => null);
  if (!r.ok || !v) {
    throw Object.assign(
      Error(v?.message ?? "Activity result could not be confirmed."),
      {
        status: r.ok ? 503 : r.status,
        field: typeof v?.field === "string" ? v.field : undefined,
      }
    );
  }
  return v as T;
}

export function ActivitiesWorkspace({
  initialRef,
  canManage,
  canExport,
  canReadEvidence,
  canUploadEvidence,
}: {
  initialRef?: string;
  canManage: boolean;
  canExport: boolean;
  canReadEvidence: boolean;
  canUploadEvidence: boolean;
}) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  const [f, setF] = useState<ActivityFilterState>(emptyActivityFilters);
  const [applied, setApplied] = useState<ActivityFilterState>(
    emptyActivityFilters
  );
  const [tab, setTab] = useState("ALL");
  const [offset, setOffset] = useState(0);
  const [epoch, setEpoch] = useState(0);
  const [data, setData] = useState<CG05ActivityList | null>(null);
  const [loading, setLoading] = useState(true);
  const [applyingFilters, setApplyingFilters] = useState(false);
  const [paging, setPaging] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showFilters, setShowFilters] = useState(true);

  const [states, setStates] = useState<CG05Option[]>([]);
  const [districts, setDistricts] = useState<CG05Option[]>([]);

  const [detail, setDetail] = useState<CG05ActivityDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(Boolean(initialRef));
  const [mode, setMode] = useState<ActivityFormMode | null>(null);
  const [d, setD] = useState<ActivityDraft>(emptyActivityDraft);
  const [options, setOptions] = useState<CG05ActivityOptions | null>(null);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [ownerSearch, setOwnerSearch] = useState("");
  const [target, setTarget] = useState<CG05ActivityStatus>("DRAFT");
  const [reason, setReason] = useState("");
  const [outcome, setOutcome] = useState("");
  const [reached, setReached] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState("");
  const [formField, setFormField] = useState("");
  const [toasts, setToasts] = useState<ActivityToastItem[]>([]);

  const seq = useRef(0);
  const detailSeq = useRef(0);
  const cmd = useRef<ActivityCommand | null>(null);
  const running = useRef(false);
  const listSectionRef = useRef<HTMLElement | null>(null);
  const toastTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  const locked = busy || pending;

  const dismissToast = useCallback((id: string) => {
    const existing = toastTimers.current.get(id);
    if (existing) {
      clearTimeout(existing);
      toastTimers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((item: Omit<ActivityToastItem, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const durationMs =
      item.durationMs ?? (item.type === "ERROR" ? 5500 : 4000);
    setToasts((prev) => [...prev.slice(-3), { ...item, id, durationMs }]);
    const timer = setTimeout(() => {
      toastTimers.current.delete(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, durationMs);
    toastTimers.current.set(id, timer);
  }, []);

  useEffect(() => {
    const timers = toastTimers.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  const query = useCallback(
    () => new URLSearchParams({ ...applied, tab, offset: String(offset) }),
    [applied, tab, offset]
  );

  // List fetch (keeps previous data mounted during filter/tab/page transitions)
  useEffect(() => {
    if (initialRef) return;
    const n = ++seq.current;
    setLoading(true);
    setError("");
    void api<CG05ActivityList>("?" + query())
      .then((v) => {
        if (n === seq.current) setData(v);
      })
      .catch((e) => {
        if (n === seq.current) {
          const msg =
            e instanceof Error ? e.message : "Activities unavailable.";
          setError(msg);
          pushToast({
            type: "ERROR",
            title: "Could Not Load Activities",
            message: msg,
          });
        }
      })
      .finally(() => {
        if (n === seq.current) {
          setLoading(false);
          setApplyingFilters(false);
          setPaging(false);
        }
      });
    return () => {
      seq.current++;
    };
  }, [initialRef, query, epoch, pushToast]);

  // States geography list
  useEffect(() => {
    let live = true;
    void api<CG05Option[]>("/geography")
      .then((v) => {
        if (live) setStates(v);
      })
      .catch(() => {
        if (live) setStates([]);
      });
    return () => {
      live = false;
    };
  }, [epoch]);

  // Districts geography list for filter bar
  useEffect(() => {
    let live = true;
    setDistricts([]);
    if (f.stateRef) {
      void api<CG05Option[]>(
        "/geography?" + new URLSearchParams({ stateRef: f.stateRef })
      )
        .then((v) => {
          if (live) setDistricts(v);
        })
        .catch((e) => {
          if (live) {
            setError(
              e instanceof Error ? e.message : "District options unavailable."
            );
          }
        });
    }
    return () => {
      live = false;
    };
  }, [f.stateRef]);

  // Dynamic drawer options (preserves existing options while refreshing)
  useEffect(() => {
    if (mode !== "create" && mode !== "edit") {
      setOptionsLoading(false);
      return;
    }
    let live = true;
    setOptionsLoading(true);
    const timer = setTimeout(() => {
      void api<CG05ActivityOptions>(
        "/options?" +
          new URLSearchParams({
            projectRef: d.projectRef,
            branchRef: d.branchRef,
            stateRef: d.stateRef,
            districtRef: d.districtRef,
            q: ownerSearch,
          })
      )
        .then((v) => {
          if (live) setOptions(v);
        })
        .catch((e) => {
          if (live) {
            setFormError(
              e instanceof Error ? e.message : "Activity options unavailable."
            );
          }
        })
        .finally(() => {
          if (live) setOptionsLoading(false);
        });
    }, 180);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [
    mode,
    d.projectRef,
    d.branchRef,
    d.stateRef,
    d.districtRef,
    ownerSearch,
  ]);

  const load = useCallback(async (ref: string) => {
    const n = ++detailSeq.current;
    setDetail(null);
    setDetailLoading(true);
    setError("");
    try {
      const v = await api<CG05ActivityDetail>("/" + ref);
      if (n === detailSeq.current) setDetail(v);
    } catch (e) {
      if (n === detailSeq.current) {
        setError(e instanceof Error ? e.message : "Activity unavailable.");
      }
    } finally {
      if (n === detailSeq.current) setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialRef) return;
    void load(initialRef);
    return () => {
      detailSeq.current++;
    };
  }, [initialRef, load]);

  const openCalendar = () => {
    if (locked) return;
    const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
    const month = today.slice(0, 7);
    const end = new Date(
      Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)
    )
      .toISOString()
      .slice(0, 10);
    const dates = { ...emptyActivityFilters(), from: month + "-01", to: end };
    setF(dates);
    setApplied(dates);
    setTab("ALL");
    setOffset(0);
    setShowFilters(true);
    setNotice("");
    const msg =
      "Activity Calendar · " +
      month +
      " · Scheduled dates. Adjust the date filters for another month.";
    pushToast({
      type: "INFO",
      title: "Activity Calendar",
      message: msg,
    });
  };

  const begin = (
    m: ActivityFormMode,
    s: CG05ActivityStatus = "DRAFT"
  ) => {
    if (locked) return;
    setFormError("");
    setFormField("");
    setOwnerSearch("");
    setReason("");
    setOutcome("");
    setReached("");
    setTarget(s);
    cmd.current = null;
    setOptions(null);
    if (m === "create") {
      setD(emptyActivityDraft());
    } else if (detail) {
      setD(fromActivityDetail(detail));
    }
    setMode(m);
  };

  const close = () => {
    if (locked) return;
    setMode(null);
    cmd.current = null;
    setOptions(null);
    setFormError("");
    setFormField("");
  };

  const change = (k: keyof ActivityDraft, v: string) => {
    if (formField === k) setFormField("");
    setD((x) => ({
      ...x,
      [k]: v,
      ...(k === "projectRef"
        ? {
            branchRef:
              options?.projects.find((p) => p.value === v)?.branchRef ?? "",
            ownerRef: "",
            volunteerRef: "",
          }
        : k === "branchRef" || k === "ownerKind"
        ? { ownerRef: "", volunteerRef: "" }
        : k === "stateRef"
        ? { districtRef: "", blockRef: "" }
        : k === "districtRef"
        ? { blockRef: "" }
        : {}),
    }));
  };

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (running.current || !mode) return;

    if (!cmd.current) {
      const requestKey = crypto.randomUUID();
      if (mode === "status") {
        if (
          !detail ||
          (target === "CANCELLED" && reason.trim().length < 3) ||
          (target === "COMPLETED" && !validActivityCount(reached))
        ) {
          return;
        }
        cmd.current = {
          path: "/" + detail.ref + "/status",
          method: "POST",
          body: {
            requestKey,
            expectedVersion: detail.version,
            status: target,
            reason,
            outcome,
            ...(target === "COMPLETED"
              ? {
                  beneficiariesReached:
                    reached === "" ? null : Number(reached),
                }
              : {}),
          },
        };
      } else {
        if (
          !["ACTIVITY", "EVENT"].includes(d.kind) ||
          (mode === "create" && !["DRAFT", "SCHEDULED"].includes(d.status)) ||
          !options ||
          !isActivityAssignmentValid(d, options) ||
          !validActivityCount(d.beneficiaryTarget) ||
          d.title.trim().length < 2 ||
          !d.category.trim() ||
          !d.activityType.trim() ||
          d.venue.trim().length < 2 ||
          !d.scheduledStart ||
          !d.scheduledEnd ||
          d.scheduledStart > d.scheduledEnd
        ) {
          return;
        }
        const { status, ...v } = d;
        const values = {
          ...v,
          ownerRef: d.ownerKind === "STAFF" ? d.ownerRef : null,
          volunteerRef: d.ownerKind === "VOLUNTEER" ? d.volunteerRef : null,
          branchRef: d.branchRef || null,
          projectRef: d.projectRef || null,
          stateRef: d.stateRef || null,
          districtRef: d.districtRef || null,
          blockRef: d.blockRef || null,
          beneficiaryTarget:
            d.beneficiaryTarget === "" ? null : Number(d.beneficiaryTarget),
          scheduledStart: d.scheduledStart + ":00+05:30",
          scheduledEnd: d.scheduledEnd + ":00+05:30",
        };
        if (mode === "edit" && !detail) return;
        cmd.current = {
          path: mode === "create" ? "" : "/" + detail!.ref,
          method: mode === "create" ? "POST" : "PATCH",
          body: {
            ...values,
            requestKey,
            ...(mode === "create"
              ? { status }
              : { expectedVersion: detail!.version }),
          },
        };
      }
    }

    running.current = true;
    setBusy(true);
    setFormError("");
    setFormField("");
    setNotice("");
    try {
      const v = await api<{ ref: string; version: number }>(
        cmd.current.path,
        cmd.current
      );
      cmd.current = null;
      setPending(false);
      setMode(null);
      setOptions(null);
      pushToast({
        type: "SUCCESS",
        title:
          mode === "create"
            ? "Activity Created"
            : mode === "edit"
            ? "Activity Updated"
            : "Status Updated",
        message: "Activity action confirmed.",
      });
      setEpoch((x) => x + 1);
      if (initialRef) void load(v.ref);
      else router.push("/admin/activities/" + v.ref);
    } catch (err) {
      const code = (err as { status?: number }).status;
      const msg =
        err instanceof Error ? err.message : "Result unconfirmed.";
      setFormError(msg);
      setFormField((err as { field?: string }).field ?? "");
      pushToast({
        type: "ERROR",
        title: "Action Could Not Be Completed",
        message: msg,
      });
      if (!code || code >= 500 || code === 408 || code === 429) {
        setPending(true);
      } else {
        cmd.current = null;
        setPending(false);
        if (code === 409 || code === 403) {
          setMode(null);
          setOptions(null);
          const staleMsg =
            "Activity or permission changed. Review the current record.";
          setNotice(staleMsg);
          setEpoch((x) => x + 1);
          if (detail) void load(detail.ref);
        }
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    if (exporting || locked) return;
    setExporting(true);
    setError("");
    setNotice("");
    try {
      const p = query();
      p.set("offset", "0");
      const v = await api<{ csv: string; rows: number; hasMore: boolean }>(
        "/export?" + p
      );
      const url = URL.createObjectURL(
        new Blob([v.csv], { type: "text/csv;charset=utf-8" })
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "activity-report.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const msg = v.hasMore
        ? "First 500 permitted records exported. Narrow filters for more."
        : v.rows + " records exported.";
      pushToast({
        type: "SUCCESS",
        title: "Export Ready",
        message: msg,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Export unavailable.";
      setError(msg);
      pushToast({
        type: "ERROR",
        title: "Export Failed",
        message: msg,
      });
    } finally {
      setExporting(false);
    }
  };

  const handleFilterChange = (
    key: keyof ActivityFilterState,
    value: string
  ) => {
    setF((x) => ({
      ...x,
      [key]: value,
      ...(key === "stateRef" ? { districtRef: "" } : {}),
    }));
  };

  const handleApplyFilters = (e?: FormEvent) => {
    e?.preventDefault();
    if (locked) return;
    setApplyingFilters(true);
    setOffset(0);
    setApplied({ ...f });
  };

  const handleResetFilters = () => {
    if (locked) return;
    const clean = emptyActivityFilters();
    setF(clean);
    setApplied(clean);
    setTab("ALL");
    setOffset(0);
  };

  const handleSelectTab = (nextTab: string) => {
    if (locked) return;
    setTab(nextTab);
    setOffset(0);
  };

  const handlePageChange = (nextOffset: number) => {
    if (locked || loading) return;
    setPaging(true);
    setOffset(nextOffset);
  };

  const handleViewAll = () => {
    if (locked) return;
    const clean = emptyActivityFilters();
    setF(clean);
    setApplied(clean);
    setTab("ALL");
    setOffset(0);
    listSectionRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  return (
    <div className="cg-act-root">
      <ActivitiesToastContainer toasts={toasts} onDismiss={dismissToast} />

      {error && (
        <div className="cg-act-banner is-error" role="alert">
          <div className="cg-act-banner-inner">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{error}</span>
          </div>
          {!initialRef && (
            <button
              type="button"
              className="cg-act-btn cg-act-btn-secondary cg-act-btn-sm"
              onClick={() => setEpoch((x) => x + 1)}
            >
              <RefreshCw size={13} aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {!error && notice && (
        <div className="cg-act-banner is-notice" role="status">
          <div className="cg-act-banner-inner">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{notice}</span>
          </div>
        </div>
      )}

      {/* Main Dashboard View */}
      {!initialRef && !detail && (
        <>
          <ActivitiesKpiGrid
            counts={data?.counts ?? null}
            loading={loading}
          />

          <div className="cg-act-workspace-grid">
            <div className="cg-act-main-col">
              <ActivitiesFilters
                filters={f}
                applied={applied}
                showFilters={showFilters}
                locked={locked}
                loading={loading}
                applying={applyingFilters}
                states={states}
                districts={districts}
                filterOptions={data?.filterOptions}
                onToggleShow={() => setShowFilters((x) => !x)}
                onChange={handleFilterChange}
                onApply={handleApplyFilters}
                onReset={handleResetFilters}
              />

              <ActivitiesTableCard
                sectionRef={listSectionRef}
                data={data}
                loading={loading}
                paging={paging}
                exporting={exporting}
                locked={locked}
                tab={tab}
                offset={offset}
                canManage={canManage}
                canExport={canExport}
                onSelectTab={handleSelectTab}
                onExport={() => void exportCsv()}
                onCreateNew={() => begin("create")}
                onPageChange={handlePageChange}
                onRefresh={() => setEpoch((x) => x + 1)}
              />
            </div>

            <ActivitiesAsideColumn
              data={data}
              loading={loading}
              locked={locked}
              exporting={exporting}
              canManage={canManage}
              canExport={canExport}
              onOpenCreate={() => begin("create")}
              onExport={() => void exportCsv()}
              onOpenCalendar={openCalendar}
              onChooseTab={handleSelectTab}
              onViewAll={handleViewAll}
            />
          </div>
        </>
      )}

      {/* Detail Route Loading / Unavailable State */}
      {initialRef && !detail && (
        detailLoading ? (
          <ActivityDetailSkeleton />
        ) : (
          <section className="cg-act-card cg-act-empty-box">
            <strong>Activity details unavailable</strong>
            <p>{error || "The requested activity could not be loaded."}</p>
            <div className="cg-act-detail-actions" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="cg-act-btn cg-act-btn-secondary cg-act-btn-sm"
                onClick={() => void load(initialRef)}
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span>Retry</span>
              </button>
              <a
                className="cg-act-btn cg-act-btn-secondary cg-act-btn-sm"
                href="/admin/activities"
              >
                <ArrowLeft size={13} aria-hidden="true" />
                <span>Back to list</span>
              </a>
            </div>
          </section>
        )
      )}

      {/* Activity Detail View (/admin/activities/[ref]) */}
      {detail && (
        <ActivityDetailView
          detail={detail}
          locked={locked}
          busy={busy}
          canReadEvidence={canReadEvidence}
          canUploadEvidence={canUploadEvidence}
          onBack={() => router.push("/admin/activities")}
          onBegin={begin}
        />
      )}

      {/* Create / Edit / Status Drawer */}
      <ActivityFormDrawer
        mode={mode}
        detail={detail}
        draft={d}
        options={options}
        optionsLoading={optionsLoading}
        ownerSearch={ownerSearch}
        target={target}
        reason={reason}
        outcome={outcome}
        reached={reached}
        busy={busy}
        pending={pending}
        locked={locked}
        formError={formError}
        formField={formField}
        onClose={close}
        onSubmit={send}
        onDraftChange={change}
        onOwnerSearchChange={setOwnerSearch}
        onReasonChange={setReason}
        onOutcomeChange={setOutcome}
        onReachedChange={setReached}
        onOptionAdded={(kindLabel, addedLabel) =>
          pushToast({
            type: "SUCCESS",
            title: `${kindLabel} Added`,
            message: `"${addedLabel}" has been saved and selected.`,
          })
        }
        onOptionError={(msg) =>
          pushToast({
            type: "ERROR",
            title: "Could Not Add Option",
            message: msg,
          })
        }
      />
    </div>
  );
}
