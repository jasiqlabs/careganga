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
  CG05VisitDetail,
  CG05VisitList,
  CG05VisitOptions,
  CG05VisitReview,
} from "@careganga/api-contracts";
import "./field-visits.css";
import {
  FieldVisitCancelModal,
  FieldVisitCaptureModal,
} from "./field-visit-capture-modal";
import {
  FieldVisitDetailSkeleton,
  FieldVisitDetailView,
} from "./field-visit-detail";
import { FieldVisitFormModal } from "./field-visit-form-modal";
import { FieldVisitsFilters } from "./field-visits-filters";
import { FieldVisitsKpiGrid } from "./field-visits-kpis";
import {
  ApprovalPanelsColumn,
  VisitMapAndDetailsCard,
} from "./field-visits-panels";
import {
  FieldVisitsTableCard,
  RecentVisitActivitiesCard,
} from "./field-visits-table";
import { FieldVisitsToastContainer } from "./field-visits-toast";
import {
  emptyVisitDraft,
  emptyVisitFilters,
  fromVisitDetail,
  VISIT_DASHBOARD_TABS,
  type VisitCommand,
  type VisitDetailTab,
  type VisitDraft,
  type VisitFilterState,
  type VisitResult,
  type VisitToastItem,
} from "./field-visits-types";

async function api<T>(
  path: string,
  c?: VisitCommand,
  password?: string
): Promise<T> {
  const r = await fetch("/api/" + path, {
    cache: "no-store",
    ...(c
      ? {
          method: c.method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...c.body,
            ...(c.password ? { currentPassword: password } : {}),
          }),
        }
      : {}),
  });
  const v = await r.json().catch(() => null);
  if (!r.ok || !v) {
    throw Object.assign(
      Error(v?.message ?? "Visit result could not be confirmed."),
      { status: r.ok ? 503 : r.status, field: v?.field }
    );
  }
  return v as T;
}

export function FieldVisitsWorkspace({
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

  const [f, setF] = useState<VisitFilterState>(() =>
    emptyVisitFilters(canManage)
  );
  const [applied, setApplied] = useState<VisitFilterState>(() =>
    emptyVisitFilters(canManage)
  );
  const [offset, setOffset] = useState(0);
  const [epoch, setEpoch] = useState(0);
  const [data, setData] = useState<CG05VisitList | null>(null);
  const [detail, setDetail] = useState<CG05VisitDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [review, setReview] = useState<CG05VisitReview | null>(null);
  const [tab, setTab] = useState<VisitDetailTab>("Overview");
  const [full, setFull] = useState(!!initialRef);

  const [mode, setMode] = useState<"create" | "edit" | null>(null);
  const [draft, setDraft] = useState<VisitDraft>(emptyVisitDraft);
  const [initialDraft, setInitialDraft] = useState<VisitDraft>(emptyVisitDraft);
  const [options, setOptions] = useState<CG05VisitOptions | null>(null);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [states, setStates] = useState<CG05Option[]>([]);
  const [districts, setDistricts] = useState<CG05Option[]>([]);
  const [actorSearch, setActorSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [applyingFilters, setApplyingFilters] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<VisitCommand | null>(null);
  const [password, setPassword] = useState("");
  const [remarks, setRemarks] = useState("");
  const [comment, setComment] = useState("");
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");
  const [captureKind, setCaptureKind] = useState<"check-in" | "check-out" | null>(
    null
  );
  const [captureConsent, setCaptureConsent] = useState(false);
  const [denied, setDenied] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(true);
  const [toasts, setToasts] = useState<VisitToastItem[]>([]);

  const running = useRef(false);
  const detailSeq = useRef(0);
  const listSeq = useRef(0);
  const detailRef = useRef<CG05VisitDetail | null>(null);
  detailRef.current = detail;
  const dialog = useRef<HTMLElement | null>(null);
  const toastTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  const locked = busy || !!pending;
  const formManage =
    mode === "create" ? canManage : !!detail?.canManage && !detail.startedAt;

  const dismissToast = useCallback((id: string) => {
    const existing = toastTimers.current.get(id);
    if (existing) {
      clearTimeout(existing);
      toastTimers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((item: Omit<VisitToastItem, "id">) => {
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
    () => new URLSearchParams({ ...applied, offset: String(offset) }),
    [applied, offset]
  );

  useEffect(() => {
    if(initialRef)return;
    const n = ++listSeq.current;
    setLoading(true);
    setError("");
    void api<CG05VisitList>("field-visits?" + query())
      .then((v) => {
        if (n === listSeq.current) setData(v);
      })
      .catch((e) => {
        if (n === listSeq.current) {
          setError(
            e instanceof Error ? e.message : "Field visits unavailable."
          );
        }
      })
      .finally(() => {
        if (n === listSeq.current) {
          setLoading(false);
          setApplyingFilters(false);
        }
      });
    return () => {
      listSeq.current++;
    };
  }, [initialRef, query, epoch]);

  useEffect(() => {
    let live = true;
    void api<CG05Option[]>("field-visits/geography")
      .then((v) => {
        if (live) setStates(v);
      })
      .catch(() => {
        if (live) setStates([]);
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
        "field-visits/geography?stateRef=" + encodeURIComponent(f.stateRef)
      )
        .then((v) => {
          if (live) setDistricts(v);
        })
        .catch(() => {});
    }
    return () => {
      live = false;
    };
  }, [f.stateRef]);

  useEffect(() => {
    if (!mode) {
      setOptions(null);
      setOptionsLoading(false);
      return;
    }
    if (!formManage) {
      setOptionsLoading(false);
      return;
    }
    let live = true;
    setOptionsLoading(true);
    const timer = setTimeout(() => {
      void api<CG05VisitOptions>(
        "field-visits/options?" +
          new URLSearchParams({
            projectRef: draft.projectRef,
            actorRef: draft.actorRef,
            volunteerRef: draft.volunteerRef,
            stateRef: draft.stateRef,
            q: actorSearch,
          })
      )
        .then((v) => {
          if (live) setOptions(v);
        })
        .catch((e) => {
          if (live) {
            setError(
              e instanceof Error ? e.message : "Visit options unavailable."
            );
          }
        })
        .finally(() => {
          if (live) setOptionsLoading(false);
        });
    }, 150);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [
    mode,
    draft.projectRef,
    draft.actorRef,
    draft.volunteerRef,
    draft.stateRef,
    actorSearch,
    formManage,
  ]);

  async function load(ref: string) {
    const n = ++detailSeq.current;
    const sameVisit = detailRef.current?.ref === ref;
    if (!sameVisit) {
      setDetail(null);
      setReview(null);
      setTab("Overview");
    }
    setDetailLoading(true);
    setError("");
    try {
      const v = await api<CG05VisitDetail>("field-visits/" + ref);
      if (n !== detailSeq.current) return;
      setDetail(v);
      if (v.assignmentCurrent) {
        try {
          const k = await api<CG05VisitReview>(
            "field-visit-review/visits/" + ref
          );
          if (n === detailSeq.current) setReview(k);
        } catch {
          if (n === detailSeq.current) setReview(null);
        }
      } else {
        setReview(null);
      }
    } catch (e) {
      if (n === detailSeq.current) {
        setError(
          e instanceof Error ? e.message : "Visit details unavailable."
        );
        if (!initialRef && !sameVisit) setFull(false);
      }
    } finally {
      if (n === detailSeq.current) setDetailLoading(false);
    }
  }

  useEffect(() => {
    if (!initialRef) return;
    void load(initialRef);
    return () => {
      detailSeq.current++;
    };
  }, [initialRef]);

  function closeDetail() {
    detailSeq.current++;
    setDetail(null);
    setReview(null);
    setDetailLoading(false);
    setFull(false);
    setPassword("");
    setRemarks("");
  }

  function changed(k: keyof VisitDraft, v: string) {
    const selected =
      k === "volunteerRef"
        ? options?.volunteers.find((x) => x.value === v)
        : null;
    setErrorField((prev) => (prev === k ? undefined : prev));
    setDraft((x) => ({
      ...x,
      [k]: v,
      ...(k === "projectRef"
        ? { actorRef: "", volunteerRef: "", taskRef: "" }
        : k === "volunteerRef"
        ? { actorRef: selected?.accountRef ?? "", taskRef: "" }
        : k === "actorRef"
        ? { volunteerRef: "", taskRef: "" }
        : k === "stateRef"
        ? { districtRef: "" }
        : {}),
    }));
  }

  function finish(c: VisitCommand, result: VisitResult) {
    setPending(null);
    setPassword("");
    setRemarks("");
    setComment("");
    setError("");
    setErrorField(undefined);
    setMode(null);
    setCaptureKind(null);
    setCancelOpen(false);
    const msg = c.path.endsWith("/check-in")
      ? "Check-in saved. Check out when your visit ends."
      : c.path.endsWith("/check-out")
      ? "Check-out saved. Complete the report and submit for review."
      : c.path.endsWith("/submit")
      ? "Report submitted for review."
      : c.path.endsWith("/decide")
      ? "Review action saved."
      : c.path.endsWith("/comments")
      ? "Comment added."
      : c.path.endsWith("/cancel")
      ? "Visit cancelled."
      : "Visit saved successfully.";

    const isCancel = c.path.endsWith("/cancel");
    setNotice(isCancel ? "" : msg);
    pushToast({
      type: "SUCCESS",
      title: "Field Visit Updated",
      message: msg,
    });
    setEpoch((x) => x + 1);
    const ref = result.ref ?? c.target;
    if (ref) {
      if (initialRef) void load(ref);
      else router.push("/admin/field-visits/" + ref);
    }
  }

  async function send(c: VisitCommand, retry = false) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    setErrorField(undefined);
    try {
      if (retry && c.lookup) {
        const original = await api<VisitResult>(
          "field-visits/commands/" + String(c.body.requestKey)
        );
        if (original.confirmed) {
          finish(c, original);
          return;
        }
      }
      const result = await api<VisitResult>(c.path, c, password);
      finish(c, result);
    } catch (e) {
      const errObj = e as { status?: number; field?: string };
      const s = errObj.status;
      const msg = e instanceof Error ? e.message : "Result unconfirmed.";
      setError(msg);
      setErrorField(errObj.field);
      pushToast({
        type: "ERROR",
        title: "Action Could Not Be Completed",
        message: msg,
      });
      if (!s || s >= 500 || s === 408 || s === 429) {
        setPending(c);
      } else {
        setPending(null);
        if (s === 403 || s === 409) {
          setMode(null);
          setCaptureKind(null);
          setCancelOpen(false);
          if (detail) void load(detail.ref);
          setEpoch((x) => x + 1);
        }
      }
    } finally {
      setPassword("");
      setBusy(false);
      running.current = false;
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (locked || !mode) return;
    const { status, ...rest } = draft;
    const body = {
      ...rest,
      taskRef: rest.taskRef || null,
      volunteerRef: rest.volunteerRef || null,
      stateRef: rest.stateRef || null,
      districtRef: rest.districtRef || null,
      plannedAt:
        mode === "edit" && !formManage && detail
          ? detail.plannedAt
          : rest.plannedAt + "+05:30",
      requestKey: crypto.randomUUID(),
      ...(mode === "create" ? { status } : { expectedVersion: detail?.version }),
    };
    void send({
      path: "field-visits" + (mode === "edit" ? "/" + detail?.ref : ""),
      method: mode === "edit" ? "PATCH" : "POST",
      body,
      target: detail?.ref,
      lookup: true,
    });
  };

  const visitCommand = (
    kind: string,
    extra: Record<string, unknown> = {}
  ) => {
    if (!detail || locked) return;
    void send({
      path: "field-visits/" + detail.ref + "/" + kind,
      method: "POST",
      body: {
        requestKey: crypto.randomUUID(),
        expectedVersion: detail.version,
        ...extra,
      },
      target: detail.ref,
      lookup: true,
    });
  };

  function capture(
    provenance: "DEVICE_GPS" | "MANUAL_ENTERED" | "UNAVAILABLE",
    values: Record<string, unknown> = {}
  ) {
    if (!detail || !captureKind || locked) return;
    visitCommand(captureKind, {
      locationProvenance: provenance,
      consentState:
        provenance === "DEVICE_GPS"
          ? "GRANTED"
          : provenance === "MANUAL_ENTERED"
          ? "MANUAL_DECLARED"
          : denied
          ? "DENIED"
          : "NOT_REQUESTED",
      ...values,
    });
  }

  function device() {
    if (!captureConsent || !captureKind || !detail || locked || running.current)
      return;
    if (!navigator.geolocation) {
      setError("Device location unavailable. Record without coordinates.");
      return;
    }
    running.current = true;
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        running.current = false;
        setBusy(false);
        if (p.coords.accuracy > 1000 || p.coords.accuracy < 0.1) {
          setError(
            "Location accuracy unavailable. Retry or record without verified coordinates."
          );
          return;
        }
        capture("DEVICE_GPS", {
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
          accuracyM: p.coords.accuracy,
          deviceRecordedAt: new Date(p.timestamp).toISOString(),
        });
      },
      (e) => {
        running.current = false;
        setBusy(false);
        setDenied(e.code === 1);
        setError(
          "Location permission denied or unavailable. Use a manual location or record without coordinates."
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  function decision(
    action: "APPROVE" | "FORWARD" | "RETURN" | "REJECT"
  ) {
    if (
      !detail ||
      !review?.caseRef ||
      !review.revision ||
      !review.allowedDecisions?.includes(action) ||
      (review.requiresCurrentPassword && password.length < 8) ||
      locked
    ) {
      return;
    }
    void send({
      path: "field-visit-review/cases/" + review.caseRef + "/decide",
      method: "POST",
      body: {
        requestKey: crypto.randomUUID(),
        expectedRevision: review.revision,
        action,
        remarks,
      },
      target: detail.ref,
      lookup: false,
      password: !!review.requiresCurrentPassword,
    });
  }

  const exportCsv = async () => {
    if (exporting || locked) return;
    setExporting(true);
    setError("");
    try {
      const v = await api<{ csv: string }>("field-visits/export?" + query());
      const a = document.createElement("a");
      const url = URL.createObjectURL(
        new Blob([v.csv], { type: "text/csv;charset=utf-8" })
      );
      a.href = url;
      a.download = "field-visits.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      pushToast({
        type: "SUCCESS",
        title: "Export Ready",
        message: "Field visits CSV downloaded.",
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

  const openCreateModal = () => {
    if (locked || !canManage) return;
    const fresh = emptyVisitDraft();
    setDraft(fresh);
    setInitialDraft(fresh);
    setActorSearch("");
    setError("");
    setErrorField(undefined);
    setPending(null);
    setMode("create");
  };

  const openEditModal = () => {
    if (!detail || locked) return;
    const loaded = fromVisitDetail(detail);
    setDraft(loaded);
    setInitialDraft(loaded);
    setActorSearch("");
    setError("");
    setErrorField(undefined);
    setPending(null);
    setMode("edit");
  };

  const startCaptureModal = (kind: "check-in" | "check-out") => {
    if (locked) return;
    setLat("");
    setLon("");
    setCaptureConsent(false);
    setDenied(false);
    setError("");
    setPending(null);
    setCaptureKind(kind);
  };

  const closeFormModal = useCallback(() => {
    setMode(null);
    setDraft(emptyVisitDraft());
    setInitialDraft(emptyVisitDraft());
    setActorSearch("");
    setOptions(null);
    setOptionsLoading(false);
    setError("");
    setErrorField(undefined);
  }, []);

  const closeCaptureModal = useCallback(() => {
    setCaptureKind(null);
    setError("");
  }, []);

  const closeCancelModal = useCallback(() => {
    setCancelOpen(false);
    setError("");
  }, []);

  const canEdit =
    !!detail &&
    ((detail.canManage && !detail.startedAt) ||
      (detail.assignmentCurrent && (detail.canManage || detail.canCapture))) &&
    [
      "DRAFT",
      "PLANNED",
      "IN_PROGRESS",
      "PENDING_PROOF",
      "RETURNED",
    ].includes(detail.status);

  const canSubmit =
    !!detail &&
    detail.assignmentCurrent &&
    (detail.canManage || detail.canCapture) &&
    ["PENDING_PROOF", "RETURNED"].includes(detail.status);

  const handleSelectTab = (
    v: (typeof VISIT_DASHBOARD_TABS)[number]["value"]
  ) => {
    const next: VisitFilterState = {
      ...applied,
      tab: v === "MY" ? "MY" : canManage ? "ALL" : "MY",
      status: v === "MY" ? "ALL" : v,
    };
    setF(next);
    setApplied(next);
    setOffset(0);
  };

  return (
    <div className="cg-fv-root">
      <FieldVisitsToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Dashboard View */}
      {!initialRef && !full && (
        <>
          <FieldVisitsKpiGrid data={data} loading={loading} />

          {error && !mode && !captureKind && !cancelOpen && (
            <div className="cg-fv-banner is-error" role="alert">
              <div className="cg-fv-banner-inner">
                <span>{error}</span>
              </div>
              <button
                type="button"
                className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
                onClick={() => setEpoch((x) => x + 1)}
              >
                Refresh
              </button>
            </div>
          )}

          {notice && (
            <div className="cg-fv-banner is-notice" role="status">
              <div className="cg-fv-banner-inner">
                <span>{notice}</span>
              </div>
            </div>
          )}

          {pending && !mode && !captureKind && (
            <div className="cg-fv-banner is-warning" role="alert">
              <div className="cg-fv-banner-inner">
                <strong>
                  Result not confirmed. Check the original request, not a new
                  entry.
                </strong>
              </div>
              {pending.password && (
                <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ fontSize: 12 }}>Re-enter current password</span>
                  <input
                    type="password"
                    className="cg-fv-input"
                    style={{ width: 180 }}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
              )}
              <button
                type="button"
                className="cg-fv-btn cg-fv-btn-indigo cg-fv-btn-sm"
                disabled={
                  busy || (!!pending.password && password.length < 8)
                }
                onClick={() => void send(pending, true)}
              >
                Check &amp; Retry Original Request
              </button>
            </div>
          )}

          <div className="cg-fv-workspace-grid">
            {/* Left Column: Filters + Visits Table + Recent Visit Activities */}
            <div className="cg-fv-left-col">
              <FieldVisitsFilters
                filters={f}
                applied={applied}
                canManage={canManage}
                showFilters={showFilters}
                locked={locked}
                loading={loading}
                applying={applyingFilters}
                states={states}
                districts={districts}
                filterOptions={data?.filterOptions}
                onToggleShow={() => setShowFilters((v) => !v)}
                onChange={(k, val) =>
                  setF((x) => ({
                    ...x,
                    [k]: val,
                    ...(k === "stateRef"
                      ? { districtRef: "" }
                      : k === "status" && !val
                      ? { status: "ALL" }
                      : {}),
                  }))
                }
                onApply={(e) => {
                  e?.preventDefault();
                  setApplyingFilters(true);
                  setApplied({ ...f });
                  setOffset(0);
                }}
                onReset={() => {
                  const next = emptyVisitFilters(canManage);
                  setF(next);
                  setApplied(next);
                  setOffset(0);
                }}
              />

              <FieldVisitsTableCard
                data={data}
                loading={loading}
                exporting={exporting}
                locked={locked}
                applied={applied}
                selectedRef={detail?.ref ?? null}
                offset={offset}
                canManage={canManage}
                canExport={canExport}
                onSelectTab={handleSelectTab}
                onSelectVisit={(ref) => void load(ref)}
                onRefresh={() => setEpoch((x) => x + 1)}
                onExport={() => void exportCsv()}
                onAddVisit={openCreateModal}
                onPageChange={(nextOffset) => setOffset(nextOffset)}
              />

              <RecentVisitActivitiesCard
                recent={data?.recent}
                loading={loading}
              />
            </div>

            {/* Middle Column: Visit Map & Details */}
            <div className="cg-fv-mid-col">
              <VisitMapAndDetailsCard
                detail={detail}
                detailLoading={detailLoading}
                locked={locked}
                canEdit={canEdit}
                onOpenFull={() => setFull(true)}
                onClose={closeDetail}
                onEdit={openEditModal}
                onStartCapture={startCaptureModal}
              />
            </div>

            {/* Right Column: Approval & Documents Panels */}
            <ApprovalPanelsColumn
              data={data}
              listLoading={loading}
              detail={detail}
              detailLoading={detailLoading}
              review={review}
              locked={locked}
              canSubmit={canSubmit}
              canReadEvidence={canReadEvidence}
              onOpenFullTab={(targetTab) => {
                setFull(true);
                setTab(targetTab);
              }}
            />
          </div>
        </>
      )}

      {/* Inline loading state when opening Full Details from dashboard */}
      {!initialRef && full && !detail && !error && <FieldVisitDetailSkeleton />}

      {/* Dedicated /admin/field-visits/[ref] initial skeleton loading or error state */}
      {initialRef && !detail && !error && <FieldVisitDetailSkeleton />}

      {initialRef && !detail && error && (
        <section className="cg-record-state">
          <h2>Field visit details</h2>
          <p role="alert">{error}</p>
          <button
            type="button"
            className="cg-record-view-link"
            onClick={() => void load(initialRef)}
          >
            Retry
          </button>
          <a className="cg-record-back" href="/admin/field-visits">
            ← Back to list
          </a>
        </section>
      )}

      {/* Full Details View (inline full mode OR /admin/field-visits/[ref]) */}
      {(initialRef || full) && detail && (
        <>
          {!initialRef && (
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <a
                className="cg-fv-btn cg-fv-btn-secondary cg-fv-btn-sm"
                href={"/admin/field-visits/"+detail.ref}
              >
                Open dedicated visit page
              </a>
            </div>
          )}
          <FieldVisitDetailView
            detail={detail}
            review={review}
            tab={tab}
            dialogRef={dialog}
            locked={locked}
            busy={busy}
            canEdit={canEdit}
            canSubmit={canSubmit}
            canReadEvidence={canReadEvidence}
            canUploadEvidence={canUploadEvidence}
            error={error}
            notice={notice}
            pending={pending}
            remarks={remarks}
            password={password}
            comment={comment}
            onTabChange={setTab}
            onBackToList={() => {
              if (initialRef) router.push("/admin/field-visits");
              else setFull(false);
            }}
            onEditClick={openEditModal}
            onStartCapture={startCaptureModal}
            onOpenCancel={() => {
              setError("");
              setCancelOpen(true);
            }}
            onSubmitForReview={() =>
              void send({
                path: "field-visit-review/visits/" + detail.ref + "/submit",
                method: "POST",
                body: {
                  requestKey: crypto.randomUUID(),
                  expectedVersion: detail.version,
                },
                target: detail.ref,
                lookup: true,
              })
            }
            onDecision={decision}
            onAddComment={() =>
              void send({
                path: "field-visits/" + detail.ref + "/comments",
                method: "POST",
                body: { requestKey: crypto.randomUUID(), comment },
                target: detail.ref,
              })
            }
            onRemarksChange={setRemarks}
            onPasswordChange={setPassword}
            onCommentChange={setComment}
            onRetryPending={(cmd) => void send(cmd, true)}
          />
        </>
      )}

      {/* Centered Add / Edit Field Visit Modal (Reference 2) */}
      <FieldVisitFormModal
        mode={mode}
        detail={detail}
        draft={draft}
        initialDraft={initialDraft}
        options={options}
        optionsLoading={optionsLoading}
        formManage={formManage}
        actorSearch={actorSearch}
        busy={busy}
        locked={locked}
        pending={pending}
        error={error}
        errorField={errorField}
        onClose={closeFormModal}
        onDraftChange={changed}
        onActorSearchChange={setActorSearch}
        onSubmit={submit}
        onRetryPending={(cmd) => void send(cmd, true)}
      />

      {/* Check-in / Check-out Location Capture Modal */}
      <FieldVisitCaptureModal
        captureKind={captureKind}
        detail={detail}
        captureConsent={captureConsent}
        lat={lat}
        lon={lon}
        busy={busy}
        locked={locked}
        pending={pending}
        error={error}
        onConsentChange={setCaptureConsent}
        onLatChange={setLat}
        onLonChange={setLon}
        onCaptureDevice={device}
        onCaptureManual={() =>
          capture("MANUAL_ENTERED", {
            latitude: Number(lat),
            longitude: Number(lon),
          })
        }
        onCaptureUnavailable={() => capture("UNAVAILABLE")}
        onRetryPending={(cmd) => void send(cmd, true)}
        onClose={closeCaptureModal}
      />

      {/* Cancel Visit Confirmation Modal */}
      <FieldVisitCancelModal
        open={cancelOpen}
        visitCode={detail?.code ?? ""}
        busy={busy}
        locked={locked}
        error={error}
        onConfirm={(reason) => visitCommand("cancel", { reason })}
        onClose={closeCancelModal}
      />
    </div>
  );
}
