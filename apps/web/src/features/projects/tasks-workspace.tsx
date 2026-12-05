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
  CG05TaskDetail,
  CG05TaskList,
  CG05TaskOptions,
} from "@careganga/api-contracts";
import "./tasks.css";
import { TaskDetailView } from "./task-detail-view";
import { TaskFormDrawer } from "./task-form-drawer";
import { TasksFilters } from "./tasks-filters";
import { TasksKpiGrid } from "./tasks-kpis";
import { TasksAsideColumn } from "./tasks-panels";
import { TaskDetailSkeleton } from "./tasks-skeletons";
import { TasksHistoryCard, TasksTableCard } from "./tasks-table";
import { TasksToastContainer } from "./tasks-toast";
import {
  emptyTaskDraft,
  emptyTaskFilters,
  type TaskCommand,
  type TaskDraft,
  type TaskFilterState,
  type TaskFormMode,
  type TaskToastItem,
} from "./tasks-types";

type PendingNavToast = {
  targetRef: string;
  item: TaskToastItem;
  expiresAt: number;
};

let pendingNavToast: PendingNavToast | null = null;

async function api<T>(path: string, command?: TaskCommand): Promise<T> {
  const r = await fetch("/api/project-tasks" + path, {
    cache: "no-store",
    ...(command
      ? {
          method: command.method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(command.body),
        }
      : {}),
  });
  const v = await r.json().catch(() => null);
  if (!r.ok || !v) {
    throw Object.assign(Error(v?.message ?? "Task result unavailable."), {
      status: r.ok ? 503 : r.status,
    });
  }
  return v as T;
}

export function TasksWorkspace({
  initialRef,
  canManage,
  canExport,
}: {
  initialRef?: string;
  canManage: boolean;
  canExport: boolean;
}) {
  const router = useRouter();

  const [f, setF] = useState<TaskFilterState>(emptyTaskFilters);
  const [applied, setApplied] = useState<TaskFilterState>(emptyTaskFilters);
  const [tab, setTab] = useState("ALL");
  const [offset, setOffset] = useState(0);
  const [epoch, setEpoch] = useState(0);
  const [data, setData] = useState<CG05TaskList | null>(null);
  const [loading, setLoading] = useState(true);
  const [applyingFilters, setApplyingFilters] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [showFilters, setShowFilters] = useState(true);

  const [detail, setDetail] = useState<CG05TaskDetail | null>(null);
  const [detailBusy, setDetailBusy] = useState(() => Boolean(initialRef));
  const [editingRowRef, setEditingRowRef] = useState<string | null>(null);

  const [mode, setMode] = useState<TaskFormMode | null>(null);
  const [draft, setDraft] = useState<TaskDraft>(emptyTaskDraft);
  const [options, setOptions] = useState<CG05TaskOptions | null>(null);
  const [projectChoices, setProjectChoices] = useState<
    CG05TaskOptions["projects"]
  >([]);
  const [search, setSearch] = useState("");
  const [optionsBusy, setOptionsBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [progress, setProgress] = useState("");
  const [percent, setPercent] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState("");

  const [toasts, setToasts] = useState<TaskToastItem[]>([]);

  const running = useRef(false);
  const command = useRef<TaskCommand | null>(null);
  const seq = useRef(0);
  const detailSeq = useRef(0);
  const consumedNavToastRef = useRef(false);

  const locked = busy || pending;
  const lockedRef = useRef(locked);
  const detailRef = useRef(detail);
  lockedRef.current = locked;
  detailRef.current = detail;

  const dismissToast = useCallback((id: string) => {
    if (pendingNavToast?.item.id === id) {
      pendingNavToast = null;
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (item: Omit<TaskToastItem, "id">, navTargetRef?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const durationMs =
        item.durationMs ?? (item.type === "ERROR" ? 5500 : 4000);
      const nextToast: TaskToastItem = { ...item, id, durationMs };
      if (navTargetRef) {
        pendingNavToast = {
          targetRef: navTargetRef,
          item: { ...nextToast, skipEnter: true },
          expiresAt: Date.now() + durationMs,
        };
      }
      setToasts((prev) => [...prev.slice(-3), nextToast]);
    },
    []
  );

  useEffect(() => {
    if (!initialRef || consumedNavToastRef.current) return;
    consumedNavToastRef.current = true;
    const pendingToast = pendingNavToast;
    pendingNavToast = null;
    if (!pendingToast || pendingToast.targetRef !== initialRef) return;
    const remainingMs = pendingToast.expiresAt - Date.now();
    if (remainingMs <= 300) return;
    setToasts((prev) => [
      ...prev.filter((t) => t.id !== pendingToast.item.id).slice(-3),
      { ...pendingToast.item, durationMs: remainingMs },
    ]);
  }, [initialRef]);

  const query = useCallback(
    () => new URLSearchParams({ ...applied, tab, offset: String(offset) }),
    [applied, tab, offset]
  );

  useEffect(() => {
    if (initialRef) return;
    const n = ++seq.current;
    setLoading(true);
    setError("");
    void api<CG05TaskList>("?" + query())
      .then((v) => {
        if (n === seq.current) setData(v);
      })
      .catch((e) => {
        if (n === seq.current) {
          setData(null);
          setError(e instanceof Error ? e.message : "Task result unavailable.");
        }
      })
      .finally(() => {
        if (n === seq.current) {
          setLoading(false);
          setApplyingFilters(false);
        }
      });
    return () => {
      seq.current++;
    };
  }, [initialRef, query, epoch]);

  useEffect(() => {
    if (!canManage) return;
    let live = true;
    void api<CG05TaskOptions>("/options")
      .then((v) => {
        if (live) setProjectChoices(v.projects);
      })
      .catch(() => {
        if (live) setProjectChoices([]);
      });
    return () => {
      live = false;
    };
  }, [canManage, epoch]);

  useEffect(() => {
    if (!mode || mode === "progress" || mode === "edit") return;
    let live = true;
    setOptions(null);
    setOptionsBusy(true);
    const timer = setTimeout(() => {
      void api<CG05TaskOptions>(
        "/options?" +
          new URLSearchParams({ projectRef: draft.projectRef, q: search })
      )
        .then((v) => {
          if (live) {
            setOptions(v);
            setProjectChoices(v.projects);
          }
        })
        .catch((e) => {
          if (live) {
            setFormError(
              e instanceof Error ? e.message : "Task options unavailable."
            );
          }
        })
        .finally(() => {
          if (live) setOptionsBusy(false);
        });
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [mode, draft.projectRef, search]);

  const begin = useCallback(
    (m: TaskFormMode, target = "", candidate: CG05TaskDetail | null = null) => {
      if (lockedRef.current) return;
      const source = candidate ?? detailRef.current;
      setFormError("");
      setReason("");
      setProgress(target);
      setPercent(
        source?.progressPercent == null ? "" : String(source.progressPercent)
      );
      setSearch("");
      setOptions(null);
      command.current = null;
      setDraft(
        m === "create" || !source
          ? emptyTaskDraft()
          : {
              ...emptyTaskDraft(),
              projectRef: source.projectRef,
              title: source.title,
              taskType: source.taskType,
              description: source.description,
              location: source.taskLocation ?? "",
              priority: source.priority,
              startDate: source.startDate ?? "",
              dueDate: source.dueDate ?? "",
            }
      );
      setMode(m);
    },
    []
  );

  const loadDetail = useCallback(
    async (ref: string, edit = false) => {
      const n = ++detailSeq.current;
      if (edit) {
        setEditingRowRef(ref);
      } else {
        setDetail(null);
        setDetailBusy(true);
      }
      setError("");
      try {
        const d = await api<CG05TaskDetail>("/" + ref);
        if (!d || typeof d.ref !== "string") {
          throw Error("Task details unavailable.");
        }
        if (n === detailSeq.current) {
          if (edit) {
            if (d.canManage) {
              setDetail(d);
              begin("edit", "", d);
            } else {
              const msg = "Task editing is not currently permitted.";
              setError(msg);
              pushToast({
                type: "ERROR",
                title: "Editing Unavailable",
                message: msg,
              });
            }
          } else {
            setDetail(d);
          }
        }
      } catch (e) {
        if (n === detailSeq.current) {
          const msg = e instanceof Error ? e.message : "Task unavailable.";
          setError(msg);
          if (edit) {
            pushToast({
              type: "ERROR",
              title: "Task Unavailable",
              message: msg,
            });
          }
        }
      } finally {
        if (n === detailSeq.current) {
          setDetailBusy(false);
          setEditingRowRef(null);
        }
      }
    },
    [begin, pushToast]
  );

  useEffect(() => {
    if (!initialRef) return;
    void loadDetail(initialRef);
    return () => {
      detailSeq.current++;
    };
  }, [initialRef, loadDetail]);

  const closeDetail = useCallback(() => {
    if (locked) return;
    if (initialRef) {
      router.push("/admin/tasks");
      return;
    }
    detailSeq.current++;
    setDetail(null);
    setDetailBusy(false);
  }, [locked, initialRef, router]);

  const closeDrawer = useCallback(() => {
    if (!locked) {
      setMode(null);
      command.current = null;
      setFormError("");
    }
  }, [locked]);

  const filter = (k: keyof TaskFilterState, v: string) =>
    setF((x) => ({ ...x, [k]: v }));

  const chooseTab = (next: string) => {
    if (locked) return;
    setTab(next);
    setOffset(0);
  };

  const apply = (e?: FormEvent) => {
    e?.preventDefault();
    const isSame =
      offset === 0 &&
      (Object.keys(f) as (keyof TaskFilterState)[]).every(
        (k) => f[k] === applied[k]
      );
    setApplyingFilters(true);
    setOffset(0);
    setApplied({ ...f });
    if (isSame) {
      setEpoch((x) => x + 1);
    }
  };

  const resetFilters = () => {
    const v = emptyTaskFilters();
    setF(v);
    setApplied(v);
    setOffset(0);
    setTab("ALL");
  };

  const change = (k: keyof TaskDraft, v: string) =>
    setDraft((x) => ({
      ...x,
      [k]: v,
      ...(k === "projectRef" || k === "assigneeKind"
        ? { assigneeRef: "" }
        : {}),
    }));

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (running.current || !mode) return;
    if (!command.current) {
      const key = crypto.randomUUID();
      const expectedVersion = detail?.version;
      const { projectRef, assigneeKind, assigneeRef, ...values } = draft;
      if (mode === "create" || mode === "edit") {
        if (
          !values.title.trim() ||
          !values.taskType.trim() ||
          !projectRef ||
          (mode === "edit" && !detail)
        )
          return;
        if (
          mode === "create" &&
          assigneeKind !== "UNASSIGNED" &&
          !options?.assignees.some(
            (a) => a.kind === assigneeKind && a.value === assigneeRef
          )
        )
          return;
        command.current = {
          path: mode === "create" ? "/project/" + projectRef : "/" + detail?.ref,
          method: mode === "create" ? "POST" : "PATCH",
          body: {
            ...values,
            requestKey: key,
            ...(mode === "create"
              ? { assigneeKind, assigneeRef: assigneeRef || null }
              : { expectedVersion }),
          },
        };
      } else if (mode === "assign") {
        if (
          !detail ||
          assigneeKind === "UNASSIGNED" ||
          !options?.assignees.some(
            (a) => a.kind === assigneeKind && a.value === assigneeRef
          ) ||
          reason.trim().length < 3
        )
          return;
        command.current = {
          path: "/" + detail.ref + "/assign",
          method: "POST",
          body: {
            requestKey: key,
            expectedVersion,
            assigneeKind,
            assigneeRef,
            reason,
          },
        };
      } else {
        if (
          !detail ||
          !progress ||
          (progress === "CANCELLED" && reason.trim().length < 3) ||
          (progress === "IN_PROGRESS" &&
            percent !== "" &&
            !/^(?:[0-9]|[1-9][0-9])$/.test(percent))
        )
          return;
        command.current = {
          path: "/" + detail.ref + "/progress",
          method: "POST",
          body: {
            requestKey: key,
            expectedVersion,
            status: progress,
            reason,
            ...(progress === "IN_PROGRESS" && percent !== ""
              ? { progressPercent: Number(percent) }
              : {}),
          },
        };
      }
    }

    const cmd = command.current;
    const currentMode = mode;
    running.current = true;
    setBusy(true);
    setFormError("");
    try {
      const v = await api<{ ref: string; version: number }>(cmd.path, cmd);
      command.current = null;
      setPending(false);
      setMode(null);
      setError("");
      pushToast(
        {
          type: "SUCCESS",
          title:
            currentMode === "create"
              ? "Task Created"
              : currentMode === "edit"
              ? "Task Updated"
              : currentMode === "assign"
              ? "Task Assigned"
              : "Task Progress Updated",
          message: "Task action confirmed.",
        },
        !initialRef ? v.ref : undefined
      );
      setEpoch((x) => x + 1);
      if (initialRef) void loadDetail(v.ref);
      else router.push("/admin/tasks/" + v.ref);
    } catch (e) {
      const code = (e as { status?: number }).status;
      const msg =
        e instanceof Error ? e.message : "Task result unconfirmed.";
      setFormError(msg);
      pushToast({
        type: "ERROR",
        title: "Task Action Failed",
        message: msg,
      });
      if (!code || code >= 500 || code === 408 || code === 429) {
        setPending(true);
      } else {
        command.current = null;
        setPending(false);
        if (code === 403 || code === 409) {
          setMode(null);
          if (detail) void loadDetail(detail.ref);
          setError("Task or permission changed. Review the current record.");
          setEpoch((x) => x + 1);
        }
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const download = async () => {
    if (exporting || locked) return;
    setExporting(true);
    setError("");
    try {
      const p = query();
      p.set("offset", "0");
      const v = await api<{ csv: string; rows: number; hasMore: boolean }>(
        "/export?" + p
      );
      const u = URL.createObjectURL(
        new Blob([v.csv], { type: "text/csv;charset=utf-8" })
      );
      const a = document.createElement("a");
      a.href = u;
      a.download = "task-report.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
      const msg = v.hasMore
        ? "First 500 permitted records exported. Narrow filters for more."
        : `${v.rows} permitted records exported.`;
      pushToast({
        type: "SUCCESS",
        title: "Task Report Ready",
        message: msg,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Export unavailable.";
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

  const valid =
    mode === "progress"
      ? !!progress &&
        (progress !== "CANCELLED" || reason.trim().length >= 3) &&
        (progress !== "IN_PROGRESS" ||
          (percent === "" && detail?.status !== "IN_PROGRESS") ||
          /^(?:[0-9]|[1-9][0-9])$/.test(percent))
      : mode === "assign"
      ? !!draft.assigneeRef && reason.trim().length >= 3 && !optionsBusy
      : !!draft.projectRef &&
        draft.title.trim().length >= 2 &&
        !!draft.taskType.trim() &&
        !(draft.startDate && draft.dueDate && draft.startDate > draft.dueDate) &&
        (mode === "edit" ||
          draft.assigneeKind === "UNASSIGNED" ||
          (!!draft.assigneeRef && !optionsBusy));

  return (
    <div className="cg-tasks-root">
      <TasksToastContainer toasts={toasts} onDismiss={dismissToast} />

      {error && !mode && !(initialRef && !detail) && (
        <div className="cg-tasks-banner is-error" role="alert">
          <div className="cg-tasks-banner-inner">
            <span>{error}</span>
          </div>
          {!initialRef && !detail && (
            <button
              type="button"
              className="cg-tasks-btn cg-tasks-btn-secondary cg-tasks-btn-sm"
              onClick={() => setEpoch((v) => v + 1)}
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Main Dashboard View */}
      {!initialRef && !detail && !detailBusy && (
        <>
          <TasksKpiGrid counts={data?.counts ?? null} loading={loading} />

          <div className="cg-tasks-workspace-grid">
            <div className="cg-tasks-main-col">
              <TasksFilters
                filters={f}
                applied={applied}
                showFilters={showFilters}
                locked={locked}
                loading={loading}
                applying={applyingFilters}
                projectChoices={projectChoices}
                filterOptions={data?.filterOptions}
                onToggleShow={() => setShowFilters((v) => !v)}
                onChange={filter}
                onApply={apply}
                onReset={resetFilters}
              />

              <TasksTableCard
                data={data}
                loading={loading}
                exporting={exporting}
                locked={locked}
                editingRef={editingRowRef}
                tab={tab}
                offset={offset}
                canManage={canManage}
                canExport={canExport}
                onSelectTab={chooseTab}
                onExport={() => void download()}
                onCreateNew={() => begin("create")}
                onEditTask={(ref) => void loadDetail(ref, true)}
                onPageChange={(nextOffset) => setOffset(nextOffset)}
                onRefresh={() => setEpoch((v) => v + 1)}
              />

              <TasksHistoryCard data={data} loading={loading} />
            </div>

            <TasksAsideColumn
              data={data}
              loading={loading}
              locked={locked}
              exporting={exporting}
              canManage={canManage}
              canExport={canExport}
              onChooseTab={chooseTab}
              onOpenCreate={() => begin("create")}
              onExport={() => void download()}
              onOpenTask={(ref) => router.push("/admin/tasks/" + ref)}
            />
          </div>
        </>
      )}

      {/* Loading / Unavailable Task Detail View */}
      {((initialRef && !detail) || (!initialRef && detailBusy && !detail)) &&
        (detailBusy ? (
          <TaskDetailSkeleton />
        ) : (
          <section className="cg-tasks-card cg-tasks-empty-box">
            <h2 style={{ margin: 0, fontSize: 16 }}>Task details</h2>
            {error ? (
              <>
                <p role="alert">{error}</p>
                {initialRef && (
                  <button
                    type="button"
                    className="cg-tasks-btn cg-tasks-btn-secondary cg-tasks-btn-sm"
                    onClick={() => void loadDetail(initialRef)}
                  >
                    Retry
                  </button>
                )}
              </>
            ) : (
              <p role="status">Loading task details…</p>
            )}
            <a
              className="cg-tasks-btn cg-tasks-btn-secondary cg-tasks-btn-sm"
              href="/admin/tasks"
            >
              ← Back to list
            </a>
          </section>
        ))}

      {/* Task Detail View */}
      {detail && (
        <TaskDetailView
          detail={detail}
          locked={locked}
          onCloseDetail={closeDetail}
          onBeginAction={(m, target) => begin(m, target)}
        />
      )}

      {/* Create / Edit / Assign / Progress Drawer */}
      <TaskFormDrawer
        mode={mode}
        detail={detail}
        draft={draft}
        options={options}
        projectChoices={projectChoices}
        optionsBusy={optionsBusy}
        search={search}
        progress={progress}
        percent={percent}
        reason={reason}
        busy={busy}
        pending={pending}
        locked={locked}
        valid={valid}
        formError={formError}
        onClose={closeDrawer}
        onSubmit={send}
        onDraftChange={change}
        onSearchChange={setSearch}
        onPercentChange={setPercent}
        onReasonChange={setReason}
        onOptionAdded={(addedLabel) =>
          pushToast({
            type: "SUCCESS",
            title: "Task Type Added",
            message: `"${addedLabel}" has been saved and selected.`,
          })
        }
        onOptionError={(message) =>
          pushToast({
            type: "ERROR",
            title: "Could Not Add Task Type",
            message,
          })
        }
      />
    </div>
  );
}
