"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type {
  CG05Option,
  CG05Project,
  CG05ProjectDetail,
  CG05ProjectList,
  CG05ProjectOptions,
} from "@careganga/api-contracts";
import "./projects.css";
import { ProjectDetailView } from "./project-detail-view";
import { ProjectFormDrawer } from "./project-form-drawer";
import { ProjectStatusModal } from "./project-status-modal";
import {
  ProjectOverviewDonut,
  ProjectsBudgetOverview,
  ProjectsKpiGrid,
  RecentActivitiesCard,
  TopCategoriesCard,
} from "./projects-analytics";
import { ProjectsFilters } from "./projects-filters";
import {
  ProjectDetailSkeleton,
  ProjectsAnalyticsSkeleton,
  ProjectsKpisSkeleton,
} from "./projects-skeletons";
import { ProjectsTable } from "./projects-table";
import { ProjectsToastContainer } from "./projects-toast";
import {
  emptyDraft,
  emptyFilters,
  fromProject,
  niceLabel,
  STATUS_TRANSITIONS,
  type ProjectCommand,
  type ProjectDraft,
  type ProjectFilterState,
  type ProjectFormMode,
  type ProjectToastItem,
  type StatusTransitionTarget,
} from "./projects-types";

const BACKEND_PAGE_SIZE = 25;

async function api<T>(
  path = "",
  body?: Record<string, unknown>,
  method: "GET" | "POST" | "PATCH" = "POST"
): Promise<T> {
  const r = await fetch("/api/projects" + path, {
    cache: "no-store",
    ...(body
      ? {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const v = await r.json().catch(() => null);
  if (!r.ok || !v) {
    throw Object.assign(Error(v?.message ?? "Projects unavailable."), {
      status: r.status || 503,
    });
  }
  return v as T;
}

export function ProjectsWorkspace({
  initialRef,
  canManage,
  canExport,
  canReadCover,
  canUploadCover,
  relatedActions = [],
}: {
  initialRef?: string;
  canManage: boolean;
  canExport: boolean;
  canReadCover: boolean;
  canUploadCover: boolean;
  relatedActions?: string[];
}) {
  const router = useRouter();

  // List & filter state
  const [data, setData] = useState<CG05ProjectList | null>(null);
  const [visibleItems, setVisibleItems] = useState<CG05Project[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [applyingFilters, setApplyingFilters] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [f, setF] = useState<ProjectFilterState>(emptyFilters);
  const [applied, setApplied] = useState<ProjectFilterState>(emptyFilters);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [epoch, setEpoch] = useState(0);
  const [mine, setMine] = useState(false);
  const [showFilters, setShowFilters] = useState(true);

  // Geography filter options
  const [states, setStates] = useState<CG05Option[]>([]);
  const [districts, setDistricts] = useState<CG05Option[]>([]);

  // Detail state
  const [detail, setDetail] = useState<CG05ProjectDetail | null>(null);
  const [detailBusy, setDetailBusy] = useState(false);

  // Drawer (Create / Edit / Detail Status / Branch Move) state
  const [mode, setMode] = useState<ProjectFormMode | null>(null);
  const [drawerFocusSection, setDrawerFocusSection] = useState<
    "identity" | "objectives" | "location" | null
  >(null);
  const [drawerTarget, setDrawerTarget] = useState<CG05Project | null>(null);
  const [drawerVerifying, setDrawerVerifying] = useState(false);
  const [drawerCanManage, setDrawerCanManage] = useState<boolean | null>(null);
  const [draft, setDraft] = useState<ProjectDraft>(emptyDraft);
  const [options, setOptions] = useState<CG05ProjectOptions | null>(null);
  const [optsBusy, setOptsBusy] = useState(false);
  const [ownerSearch, setOwnerSearch] = useState("");
  const [reason, setReason] = useState("");
  const [nextStatus, setNextStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [formError, setFormError] = useState("");

  // Cover upload state
  const [draftCover, setDraftCover] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [pendingCover, setPendingCover] = useState<{
    ref: string;
    version: number;
    file: File;
  } | null>(null);

  // Row three-dot status modal state
  const [statusModalTarget, setStatusModalTarget] =
    useState<StatusTransitionTarget | null>(null);
  const [statusVerifying, setStatusVerifying] = useState(false);
  const [statusCanManage, setStatusCanManage] = useState<boolean | null>(null);
  const [statusModalVersion, setStatusModalVersion] = useState<number | null>(
    null
  );
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusUncertain, setStatusUncertain] = useState(false);
  const [statusError, setStatusError] = useState("");

  // Toast notification state
  const [toasts, setToasts] = useState<ProjectToastItem[]>([]);

  const running = useRef(false);
  const command = useRef<ProjectCommand | null>(null);
  const statusCommand = useRef<ProjectCommand | null>(null);
  const statusRunning = useRef(false);
  const seq = useRef(0);
  const detailSeq = useRef(0);
  const drawerVerifySeq = useRef(0);
  const statusVerifySeq = useRef(0);
  const draftDirtyRef = useRef(false);
  const toastTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  const dismissToast = useCallback((id: string) => {
    const existing = toastTimers.current.get(id);
    if (existing) {
      clearTimeout(existing);
      toastTimers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (item: Omit<ProjectToastItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const durationMs =
        item.durationMs ?? (item.type === "ERROR" ? 5500 : 4000);
      setToasts((prev) => [...prev.slice(-3), { ...item, id, durationMs }]);
      const timer = setTimeout(() => {
        toastTimers.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
      toastTimers.current.set(id, timer);
    },
    []
  );

  useEffect(() => {
    const timers = toastTimers.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (!draftCover) {
      setCoverPreview("");
      return;
    }
    const u = URL.createObjectURL(draftCover);
    setCoverPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [draftCover]);

  const locked = busy || uncertain;

  // Load projects list (supporting 10 / 25 / 50 entries per page via existing 25-item API offsets)
  useEffect(() => {
    if (initialRef) return;
    const n = ++seq.current;
    setLoading(true);
    setError("");

    const startIdx = (page - 1) * pageSize;
    const endIdx = startIdx + pageSize;
    const firstApiOffset =
      Math.floor(startIdx / BACKEND_PAGE_SIZE) * BACKEND_PAGE_SIZE;
    const lastApiOffset =
      Math.floor(Math.max(startIdx, endIdx - 1) / BACKEND_PAGE_SIZE) *
      BACKEND_PAGE_SIZE;

    const loadList = async () => {
      try {
        const collected: CG05Project[] = [];
        let latestPayload: CG05ProjectList | null = null;

        for (
          let apiOffset = firstApiOffset;
          apiOffset <= lastApiOffset;
          apiOffset += BACKEND_PAGE_SIZE
        ) {
          const p = new URLSearchParams({
            ...applied,
            offset: String(apiOffset),
          });
          const chunk = await api<CG05ProjectList>((mine ? "/me" : "") + "?" + p);
          if (n !== seq.current) return;
          latestPayload = chunk;
          collected.push(...chunk.items);
          if (!chunk.hasMore) break;
        }

        if (n !== seq.current || !latestPayload) return;

        const sliceStart = startIdx - firstApiOffset;
        const sliceEnd = sliceStart + pageSize;
        const sliced = collected.slice(sliceStart, sliceEnd);

        const totalCount = latestPayload.counts.total;
        const maxPages = Math.max(1, Math.ceil(totalCount / pageSize));
        if (page > maxPages && totalCount > 0) {
          setPage(maxPages);
          return;
        }

        setData(latestPayload);
        setVisibleItems(sliced);
      } catch (e) {
        if (n === seq.current) {
          setError(
            e instanceof Error ? e.message : "Projects could not be loaded."
          );
        }
      } finally {
        if (n === seq.current) {
          setLoading(false);
          setApplyingFilters(false);
        }
      }
    };

    void loadList();
    return () => {
      seq.current++;
    };
  }, [initialRef, applied, page, pageSize, epoch, mine]);

  // Geography states & districts for filters
  useEffect(() => {
    let live = true;
    void api<CG05Option[]>("/geography")
      .then((v) => {
        if (live) setStates(v);
      })
      .catch((e) => {
        if (live) setError(e instanceof Error ? e.message : "States unavailable.");
      });
    return () => {
      live = false;
    };
  }, []);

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
          if (live)
            setError(e instanceof Error ? e.message : "Districts unavailable.");
        });
    }
    return () => {
      live = false;
    };
  }, [f.stateRef]);

  // Form options for Create / Edit / Move (debounced search when typing)
  useEffect(() => {
    if (!mode || mode === "status") return;
    let live = true;
    setOptions(null);
    setOptsBusy(true);
    const delay = ownerSearch.trim() ? 180 : 0;
    const timer = setTimeout(() => {
      const p = new URLSearchParams({
        branchRef: draft.branchRef,
        stateRef: draft.stateRef,
        districtRef: draft.districtRef,
        q: ownerSearch,
      });
      void api<CG05ProjectOptions>("/options?" + p)
        .then((v) => {
          if (live) setOptions(v);
        })
        .catch((e) => {
          if (live)
            setFormError(
              e instanceof Error ? e.message : "Form options unavailable."
            );
        })
        .finally(() => {
          if (live) setOptsBusy(false);
        });
    }, delay);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [mode, draft.branchRef, draft.stateRef, draft.districtRef, ownerSearch]);

  const loadDetail = useCallback(async (ref: string, qr = false) => {
    const n = ++detailSeq.current;
    setDetail(null);
    setDetailBusy(true);
    setError("");
    try {
      const v = await api<CG05ProjectDetail>(
        qr ? "/qr?" + new URLSearchParams({ token: ref }) : "/" + ref
      );
      if (n === detailSeq.current) {
        setDetail(v);
      }
    } catch (e) {
      if (n === detailSeq.current) {
        setError(e instanceof Error ? e.message : "Project unavailable.");
      }
    } finally {
      if (n === detailSeq.current) setDetailBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!initialRef) return;
    void loadDetail(initialRef);
    return () => {
      detailSeq.current++;
    };
  }, [initialRef, loadDetail]);

  const closeDetail = () => {
    if (initialRef) {
      router.push("/admin/projects");
      return;
    }
    setPendingCover(null);
    detailSeq.current++;
    setDetail(null);
    setDetailBusy(false);
  };

  const handleFilterChange = (k: keyof ProjectFilterState, v: string) => {
    setF((x) => ({
      ...x,
      [k]: v,
      ...(k === "stateRef" ? { districtRef: "" } : {}),
    }));
  };

  const handleApplyFilters = (e?: FormEvent) => {
    e?.preventDefault();
    setApplyingFilters(true);
    setPage(1);
    setApplied({ ...f });
  };

  const handleResetFilters = () => {
    const clean = emptyFilters();
    setF(clean);
    setApplied(clean);
    setPage(1);
  };

  const handleSelectTab = (status: string) => {
    setF((v) => ({ ...v, status }));
    setApplied((v) => ({ ...v, status }));
    setPage(1);
  };

  const begin = useCallback(
    (
      m: ProjectFormMode,
      rowTarget?: CG05Project,
      focusSection?: "identity" | "objectives" | "location"
    ) => {
      if (locked) return;
      const source = rowTarget ?? detail;
      setDraftCover(null);
      setFormError("");
      setReason("");
      setNextStatus("");
      setOwnerSearch("");
      command.current = null;
      setOptions(null);
      draftDirtyRef.current = false;
      setDrawerTarget(m === "create" ? null : source ?? null);
      setDrawerCanManage(m === "create" ? canManage : detail && !rowTarget ? detail.canManage : null);
      setDraft(m === "create" || !source ? emptyDraft() : fromProject(source));
      setDrawerFocusSection(focusSection ?? null);
      setMode(m);

      // When opening Edit from a list row, verify fresh revision & branch-level canManage
      if (m === "edit" && rowTarget) {
        const vSeq = ++drawerVerifySeq.current;
        setDrawerVerifying(true);
        void api<CG05ProjectDetail>("/" + rowTarget.ref)
          .then((fresh) => {
            if (vSeq !== drawerVerifySeq.current) return;
            setDrawerTarget(fresh);
            setDrawerCanManage(fresh.canManage);
            if (!draftDirtyRef.current) {
              setDraft(fromProject(fresh));
            }
          })
          .catch((e) => {
            if (vSeq === drawerVerifySeq.current) {
              setFormError(
                e instanceof Error
                  ? e.message
                  : "Could not verify latest project revision."
              );
            }
          })
          .finally(() => {
            if (vSeq === drawerVerifySeq.current) {
              setDrawerVerifying(false);
            }
          });
      } else {
        setDrawerVerifying(false);
      }
    },
    [locked, detail, canManage]
  );

  const closeDrawer = useCallback(() => {
    if (locked) return;
    drawerVerifySeq.current++;
    setDraftCover(null);
    setMode(null);
    setDrawerFocusSection(null);
    setDrawerTarget(null);
    setDrawerVerifying(false);
    setDrawerCanManage(null);
    command.current = null;
    setOptions(null);
    setFormError("");
  }, [locked]);

  const handleDraftFieldChange = (k: keyof ProjectDraft, v: string) => {
    draftDirtyRef.current = true;
    setDraft((x) => ({
      ...x,
      [k]: v,
      ...(k === "stateRef"
        ? { districtRef: "", blockRef: "" }
        : k === "districtRef"
        ? { blockRef: "" }
        : k === "branchRef"
        ? { ownerRef: "", departmentRef: "" }
        : {}),
    }));
  };

  const sendDrawer = async (e?: FormEvent) => {
    e?.preventDefault();
    if (running.current || !mode) return;
    const activeTarget = drawerTarget ?? detail;

    if (!command.current) {
      const requestKey = crypto.randomUUID();
      const expectedVersion = activeTarget?.version;

      if (mode === "status") {
        if (!activeTarget || !nextStatus || reason.trim().length < 3) return;
        command.current = {
          path: "/" + activeTarget.ref + "/change-status",
          method: "POST",
          body: {
            requestKey,
            expectedVersion,
            status: nextStatus,
            reason: reason.trim(),
          },
        };
      } else if (mode === "move") {
        if (
          !activeTarget ||
          !draft.ownerRef ||
          draft.branchRef === (activeTarget.branchRef ?? "") ||
          reason.trim().length < 3
        )
          return;
        command.current = {
          path: "/" + activeTarget.ref + "/branch-change",
          method: "POST",
          body: {
            requestKey,
            expectedVersion,
            branchRef: draft.branchRef || null,
            ownerRef: draft.ownerRef,
            reason: reason.trim(),
          },
        };
      } else {
        if (
          !draft.ownerRef ||
          (mode === "create" && !draft.branchRef && !options?.canManageFoundation)
        )
          return;
        const { branchRef, status, ...values } = draft;
        command.current = {
          path: mode === "edit" && activeTarget ? "/" + activeTarget.ref : "",
          method: mode === "edit" ? "PATCH" : "POST",
          body: {
            ...values,
            requestKey,
            ...(mode === "edit"
              ? { expectedVersion }
              : { branchRef: branchRef || null, status }),
          },
        };
      }
    }

    const c = command.current;
    const currentMode = mode;
    const hadCover = Boolean(
      draftCover && (currentMode === "create" || currentMode === "edit")
    );
    const savedCoverFile = draftCover;

    running.current = true;
    setBusy(true);
    setFormError("");

    try {
      const v = await api<{ ref: string; version: number }>(
        c.path,
        c.body,
        c.method
      );
      command.current = null;
      setUncertain(false);
      setMode(null);
      setDrawerFocusSection(null);
      setDrawerTarget(null);
      setPendingCover(
        hadCover && savedCoverFile
          ? { ref: v.ref, version: v.version, file: savedCoverFile }
          : null
      );
      setDraftCover(null);

      const successTitle =
        currentMode === "create"
          ? "Project created"
          : currentMode === "edit"
          ? "Project updated"
          : currentMode === "status"
          ? "Status updated"
          : "Branch updated";
      const successMessage = hadCover
        ? "Project saved. Verify the selected private cover in Project Details."
        : currentMode === "create"
        ? "Project created successfully."
        : currentMode === "edit"
        ? "Project updated successfully."
        : "Project status updated successfully.";

      pushToast({
        type: "SUCCESS",
        title: successTitle,
        message: successMessage,
      });

      setEpoch((x) => x + 1);

      if (initialRef || detail) {
        void loadDetail(v.ref);
      } else if (hadCover) {
        void loadDetail(v.ref);
      } else if (currentMode === "create") {
        // Stay on dashboard or refresh list so user sees created project immediately
        setPage(1);
      }
    } catch (e) {
      const status = (e as { status?: number }).status;
      const msg =
        e instanceof Error ? e.message : "Could not confirm the result.";
      setFormError(msg);
      pushToast({
        type: "ERROR",
        title:
          currentMode === "create"
            ? "Unable to create project"
            : "This project could not be updated",
        message: msg,
      });
      if (!status || status >= 500 || status === 408 || status === 429) {
        setUncertain(true);
      } else {
        command.current = null;
        setUncertain(false);
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  // Three-dot status transition modal flow
  const handleRequestStatusChange = useCallback(
    (target: StatusTransitionTarget) => {
      if (statusBusy || statusUncertain) return;
      setStatusModalTarget(target);
      setStatusModalVersion(target.project.version);
      setStatusCanManage(canManage ? null : false);
      setStatusError("");
      statusCommand.current = null;

      const vSeq = ++statusVerifySeq.current;
      setStatusVerifying(true);
      void api<CG05ProjectDetail>("/" + target.project.ref)
        .then((fresh) => {
          if (vSeq !== statusVerifySeq.current) return;
          setStatusModalVersion(fresh.version);
          setStatusCanManage(fresh.canManage);
          const allowed = STATUS_TRANSITIONS[fresh.status] ?? [];
          if (!allowed.includes(target.targetStatus)) {
            setStatusError(
              `Status changed to ${niceLabel(
                fresh.status
              )}. This transition is no longer available.`
            );
          }
          setStatusModalTarget((prev) =>
            prev ? { ...prev, project: fresh } : null
          );
        })
        .catch((e) => {
          if (vSeq === statusVerifySeq.current) {
            setStatusError(
              e instanceof Error
                ? e.message
                : "Could not verify project permissions."
            );
          }
        })
        .finally(() => {
          if (vSeq === statusVerifySeq.current) {
            setStatusVerifying(false);
          }
        });
    },
    [statusBusy, statusUncertain, canManage]
  );

  const closeStatusModal = useCallback(() => {
    if (statusBusy || statusUncertain) return;
    statusVerifySeq.current++;
    setStatusModalTarget(null);
    setStatusVerifying(false);
    setStatusCanManage(null);
    setStatusModalVersion(null);
    setStatusError("");
    statusCommand.current = null;
  }, [statusBusy, statusUncertain]);

  const handleConfirmStatusTransition = async (transitionReason: string) => {
    if (statusRunning.current || !statusModalTarget) return;
    if (!statusCommand.current) {
      if (transitionReason.trim().length < 3) return;
      const expectedVersion =
        statusModalVersion ?? statusModalTarget.project.version;
      statusCommand.current = {
        path: "/" + statusModalTarget.project.ref + "/change-status",
        method: "POST",
        body: {
          requestKey: crypto.randomUUID(),
          expectedVersion,
          status: statusModalTarget.targetStatus,
          reason: transitionReason.trim(),
        },
      };
    }

    const cmd = statusCommand.current;
    const targetRef = statusModalTarget.project.ref;
    const nextSt = statusModalTarget.targetStatus;

    statusRunning.current = true;
    setStatusBusy(true);
    setStatusError("");

    try {
      const res = await api<{ ref: string; version: number }>(
        cmd.path,
        cmd.body,
        cmd.method
      );
      statusCommand.current = null;
      setStatusUncertain(false);
      setStatusModalTarget(null);

      // Optimistically reflect updated status and version in current rows while refreshing full dashboard
      setVisibleItems((prev) =>
        prev.map((item) =>
          item.ref === targetRef
            ? { ...item, status: nextSt, version: res.version }
            : item
        )
      );

      pushToast({
        type: "SUCCESS",
        title: "Status updated",
        message: "Project status updated successfully.",
      });

      setEpoch((x) => x + 1);
      if (detail && detail.ref === targetRef) {
        void loadDetail(targetRef);
      }
    } catch (e) {
      const st = (e as { status?: number }).status;
      const msg =
        e instanceof Error
          ? e.message
          : "Could not confirm project status update.";
      setStatusError(msg);
      pushToast({
        type: "ERROR",
        title: "Status update failed",
        message: msg,
      });
      if (!st || st >= 500 || st === 408 || st === 429) {
        setStatusUncertain(true);
      } else {
        statusCommand.current = null;
        setStatusUncertain(false);
      }
    } finally {
      statusRunning.current = false;
      setStatusBusy(false);
    }
  };

  const exportRows = async () => {
    if (running.current || !data) return;
    running.current = true;
    setExporting(true);
    setError("");
    try {
      const v = await api<{ csv: string; hasMore: boolean; rows: number }>(
        "/export?" + new URLSearchParams({ ...applied, offset: "0" })
      );
      const u = URL.createObjectURL(
        new Blob([v.csv], { type: "text/csv;charset=utf-8" })
      );
      const a = document.createElement("a");
      a.href = u;
      a.download = "projects.csv";
      a.click();
      URL.revokeObjectURL(u);
      pushToast({
        type: "SUCCESS",
        title: "Export ready",
        message:
          v.rows +
          " projects exported" +
          (v.hasMore ? " (limited to 500; refine filters)." : "."),
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Export unavailable.";
      setError(msg);
      pushToast({
        type: "ERROR",
        title: "Export failed",
        message: msg,
      });
    } finally {
      running.current = false;
      setExporting(false);
    }
  };

  const exportProjectReport = async (id: string, code: string) => {
    if (reportBusy) return;
    setReportBusy(true);
    setError("");
    try {
      const v = await api<{ csv: string; restricted: string[] }>(
        "/" + id + "/report"
      );
      const u = URL.createObjectURL(
        new Blob([v.csv], { type: "text/csv;charset=utf-8" })
      );
      const a = document.createElement("a");
      a.href = u;
      a.download = code.replace(/[^A-Za-z0-9._-]/g, "_") + "-report.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
      pushToast({
        type: "SUCCESS",
        title: "Report generated",
        message: v.restricted.length
          ? "Report generated; restricted sections were excluded."
          : "Project report generated successfully.",
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Report unavailable.";
      setError(msg);
      pushToast({
        type: "ERROR",
        title: "Report unavailable",
        message: msg,
      });
    } finally {
      setReportBusy(false);
    }
  };

  return (
    <div className="cg05-project-workspace cg-proj-root">
      <ProjectsToastContainer toasts={toasts} onDismiss={dismissToast} />

      {error && (
        <div className="cg-proj-error-banner" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
            onClick={() => setEpoch((x) => x + 1)}
          >
            Refresh
          </button>
        </div>
      )}

      {/* List / Dashboard View */}
      {!initialRef && !detail && !detailBusy && (
        <>
          {loading && !data ? (
            <ProjectsKpisSkeleton />
          ) : (
            <ProjectsKpiGrid
              counts={data?.counts ?? null}
              loading={loading}
            />
          )}

          <div className="cg-proj-workspace-grid">
            <div className="cg-proj-main-col">
              <ProjectsFilters
                filters={f}
                showFilters={showFilters}
                loading={loading}
                applying={applyingFilters}
                states={states}
                districts={districts}
                owners={data?.filterOptions?.owners ?? []}
                categories={data?.categories ?? []}
                onToggleShow={() => setShowFilters((v) => !v)}
                onChange={handleFilterChange}
                onApply={handleApplyFilters}
                onReset={handleResetFilters}
              />

              <ProjectsTable
                data={data}
                items={visibleItems}
                loading={loading}
                exporting={exporting}
                appliedStatus={applied.status}
                mine={mine}
                canManage={canManage}
                canExport={canExport}
                page={page}
                pageSize={pageSize}
                totalEntries={data?.counts.total ?? 0}
                onSelectTab={handleSelectTab}
                onToggleMine={() => {
                  setMine((x) => !x);
                  setPage(1);
                }}
                onExport={() => void exportRows()}
                onCreateNew={() => begin("create")}
                onEditProject={(project) => begin("edit", project)}
                onRequestStatusChange={handleRequestStatusChange}
                onPageChange={(nextPage) => setPage(nextPage)}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize);
                  setPage(1);
                }}
                onRefresh={() => setEpoch((x) => x + 1)}
              />
            </div>

            {loading && !data ? (
              <ProjectsAnalyticsSkeleton />
            ) : (
              <aside className="cg-proj-aside" aria-label="Project analytics">
                <ProjectOverviewDonut counts={data?.counts ?? null} />
                <ProjectsBudgetOverview
                  plannedBudgetMinor={data?.counts.plannedBudgetMinor}
                  finance={data?.finance}
                />
                <TopCategoriesCard
                  categories={data?.categories}
                  totalProjects={data?.counts.total ?? 0}
                />
                <RecentActivitiesCard recent={data?.recent} />
              </aside>
            )}
          </div>
        </>
      )}

      {/* Project Detail Loading Skeleton */}
      {!initialRef && detailBusy && <ProjectDetailSkeleton />}

      {initialRef && !detail && (
        error ? (
          <section className="cg-record-state">
            <h2>Project details</h2>
            <p role="alert">{error}</p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
              <button
                type="button"
                className="cg-record-view-link"
                onClick={() => void loadDetail(initialRef)}
              >
                Retry
              </button>
              <a className="cg-record-back" href="/admin/projects">
                ← Back to list
              </a>
            </div>
          </section>
        ) : (
          <ProjectDetailSkeleton />
        )
      )}

      {/* Redesigned Project Details View */}
      {detail && (
        <ProjectDetailView
          detail={detail}
          initialRef={initialRef}
          relatedActions={relatedActions}
          canManage={canManage}
          canExport={canExport}
          canReadCover={canReadCover}
          canUploadCover={canUploadCover}
          pendingCover={pendingCover}
          reportBusy={reportBusy}
          onClose={closeDetail}
          onBeginDrawer={(m, focusSec) => begin(m, undefined, focusSec)}
          onExportReport={(refId, code) => void exportProjectReport(refId, code)}
          onPushToast={pushToast}
          onQrLookupResolved={(resolved) => {
            if (initialRef && resolved.ref !== initialRef) {
              router.push("/admin/projects/" + resolved.ref);
            } else {
              setDetail(resolved);
            }
          }}
        />
      )}

      {/* Create / Edit / Status / Move Drawer */}
      <ProjectFormDrawer
        mode={mode}
        focusSection={drawerFocusSection}
        targetProject={drawerTarget ?? detail}
        draft={draft}
        options={options}
        optsBusy={optsBusy}
        verifyingTarget={drawerVerifying}
        canManageTarget={drawerCanManage}
        canUploadCover={canUploadCover}
        ownerSearch={ownerSearch}
        reason={reason}
        nextStatus={nextStatus}
        draftCover={draftCover}
        coverPreview={coverPreview}
        busy={busy}
        uncertain={uncertain}
        formError={formError}
        onClose={closeDrawer}
        onSubmit={sendDrawer}
        onFieldChange={handleDraftFieldChange}
        onOwnerSearchChange={setOwnerSearch}
        onReasonChange={setReason}
        onNextStatusChange={setNextStatus}
        onCoverSelect={(file, errMsg) => {
          setDraftCover(file);
          if (errMsg) setFormError(errMsg);
          else setFormError("");
        }}
        onNotifyOption={(kindLabel, addedLabel) => {
          pushToast({
            type: "SUCCESS",
            title: `${kindLabel} added`,
            message: `"${addedLabel}" has been saved and selected.`,
          });
        }}
        onNotifyOptionError={(message) => {
          pushToast({
            type: "ERROR",
            title: "Option could not be added",
            message,
          });
        }}
      />

      {/* Row Three-Dot Action Confirmation Modal */}
      <ProjectStatusModal
        target={statusModalTarget}
        verifying={statusVerifying}
        canManageRevision={statusCanManage}
        busy={statusBusy}
        uncertain={statusUncertain}
        error={statusError}
        onClose={closeStatusModal}
        onConfirm={(r) => void handleConfirmStatusTransition(r)}
      />
    </div>
  );
}
