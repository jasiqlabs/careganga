"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";

type Project = { ref: string; version: number };

export type InternalReviewEvent = {
  caseNumber: string;
  projectVersion: number;
  status: string;
  action: string;
  at: string;
  actor: string;
};

export type InternalReviewState = {
  status: string;
  caseRef: string | null;
  caseNumber: string | null;
  revision: number | null;
  canSubmit: boolean;
  canReview: boolean;
  history: InternalReviewEvent[];
};

type Command = { path: string; body: Record<string, unknown> };

const niceLabel = (s: string) =>
  s
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (c) => c.toUpperCase());

function statusTone(status: string): string {
  if (status === "APPROVED" || status === "OWNER_COMPLETED") {
    return "cg-pd-badge-green";
  }
  if (status === "SUBMITTED" || status === "IN_REVIEW") {
    return "cg-pd-badge-blue";
  }
  if (status === "RETURNED" || status === "REVISION_CHANGED") {
    return "cg-pd-badge-amber";
  }
  if (status === "REJECTED") {
    return "cg-pd-badge-red";
  }
  return "cg-pd-badge-slate";
}

async function callReviewApi<T>(
  p: string,
  body?: Record<string, unknown>
): Promise<T> {
  const r = await fetch("/api/project-internal-review/" + p, {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const v = await r.json().catch(() => null);
  if (!r.ok || !v) {
    throw Object.assign(Error(v?.message ?? "Project review unavailable."), {
      status: r.ok ? 503 : r.status,
    });
  }
  return v as T;
}

export function ProjectInternalReviewPanel({
  project,
  variant = "full",
  externalState,
  externalError,
  externalLoading,
  onRefreshExternal,
  onViewFullHistory,
}: {
  project: Project;
  variant?: "summary" | "full";
  externalState?: InternalReviewState | null;
  externalError?: string;
  externalLoading?: boolean;
  onRefreshExternal?: () => void;
  onViewFullHistory?: () => void;
}) {
  const hasExternal = externalState !== undefined;
  const path = "projects/" + project.ref;

  const [internalState, setInternalState] =
    useState<InternalReviewState | null>(null);
  const [internalLoading, setInternalLoading] = useState(false);
  const [internalError, setInternalError] = useState("");

  const [remarks, setRemarks] = useState("");
  const [password, setPassword] = useState("");
  const [epoch, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState("");

  const command = useRef<Command | null>(null);
  const running = useRef(false);

  useEffect(() => {
    if (hasExternal) return;
    let live = true;
    setInternalState(null);
    setInternalLoading(true);
    setInternalError("");
    void callReviewApi<InternalReviewState>(path)
      .then((v) => {
        if (live) setInternalState(v);
      })
      .catch((e) => {
        if (live) {
          setInternalError(
            e instanceof Error ? e.message : "Project review unavailable."
          );
        }
      })
      .finally(() => {
        if (live) setInternalLoading(false);
      });
    return () => {
      live = false;
    };
  }, [hasExternal, path, project.version, epoch]);

  const state = hasExternal ? externalState : internalState;
  const loading = hasExternal ? Boolean(externalLoading) : internalLoading;
  const combinedError =
    actionError || (hasExternal ? externalError ?? "" : internalError);

  const triggerReload = useCallback(() => {
    if (hasExternal) {
      onRefreshExternal?.();
    } else {
      refresh((x) => x + 1);
    }
  }, [hasExternal, onRefreshExternal]);

  async function perform(next?: Command) {
    if (running.current) return;
    const c = command.current ?? next;
    if (!c) return;
    command.current = c;
    const actionName =
      typeof c.body.action === "string" ? c.body.action : "SUBMIT";
    running.current = true;
    setBusy(true);
    setBusyAction(actionName);
    setActionError("");
    try {
      await callReviewApi(c.path, c.body);
      command.current = null;
      setPending(false);
      setPassword("");
      setRemarks("");
      triggerReload();
    } catch (e) {
      const status = (e as { status?: number }).status;
      setActionError(
        e instanceof Error ? e.message : "Review result unconfirmed."
      );
      if (!status || status >= 500 || status === 408 || status === 429) {
        setPending(true);
      } else {
        command.current = null;
        setPending(false);
        setPassword("");
        triggerReload();
      }
    } finally {
      running.current = false;
      setBusy(false);
      setBusyAction(null);
    }
  }

  const locked = busy || pending;

  if (variant === "summary") {
    const latestHistory = state?.history?.slice(0, 3) ?? [];
    return (
      <section
        id="cg05-internal-review"
        className="cg-proj-card cg-pd-card"
      >
        <div className="cg-pd-card-head">
          <div className="cg-pd-card-title-group">
            <span className="cg-pd-card-icon" aria-hidden="true">
              <ShieldCheck size={16} />
            </span>
            <div>
              <h3>Approval Workflow</h3>
              <p className="cg-pd-card-sub">
                Internal review · separate from publishing
              </p>
            </div>
          </div>
          {onViewFullHistory && (
            <button
              type="button"
              className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
              onClick={onViewFullHistory}
            >
              View Full History
            </button>
          )}
        </div>

        <div className="cg-pd-review-summary-status">
          <span
            role="status"
            className={`cg-proj-status-badge ${
              state ? statusTone(state.status) : "cg-pd-badge-slate"
            }`}
          >
            {loading && !state
              ? "Checking…"
              : state
              ? niceLabel(state.status)
              : "Review not confirmed"}
          </span>
          {state?.caseNumber && (
            <span className="cg-proj-code-chip">Case: {state.caseNumber}</span>
          )}
        </div>

        {state?.canSubmit && (
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-indigo cg-proj-btn-sm"
            disabled={locked}
            onClick={() =>
              void perform({
                path: path + "/submit",
                body: {
                  requestKey: crypto.randomUUID(),
                  expectedVersion: project.version,
                },
              })
            }
          >
            {busy ? (
              <Loader2 size={13} className="cg-cov-spin" aria-hidden="true" />
            ) : (
              <Send size={13} aria-hidden="true" />
            )}
            <span>Forward for Approval</span>
          </button>
        )}

        {state?.canReview && onViewFullHistory && (
          <div className="cg-pd-review-cta-note">
            <span>Pending your independent review decision.</span>
            <button
              type="button"
              className="cg-proj-btn cg-proj-btn-primary cg-proj-btn-sm"
              onClick={onViewFullHistory}
            >
              Open Review Decision
            </button>
          </div>
        )}

        {loading && !state ? (
          <div
            className="cg-pd-ben-skeleton"
            role="status"
            aria-label="Loading approval status"
            aria-busy="true"
          >
            {Array.from({ length: 2 }).map((_, idx) => (
              <div key={idx} className="cg-pd-ben-skel-row">
                <div className="cg-proj-skeleton" style={{ width: "36%", height: 14, borderRadius: 6 }} />
                <div className="cg-proj-skeleton" style={{ width: "26%", height: 14, borderRadius: 6 }} />
                <div className="cg-proj-skeleton" style={{ width: "20%", height: 14, borderRadius: 6 }} />
              </div>
            ))}
          </div>
        ) : latestHistory.length > 0 ? (
          <ul className="cg-pd-mini-timeline">
            {latestHistory.map((e, i) => (
              <li key={`${e.caseNumber}:${e.at}:${i}`}>
                <div>
                  <strong>{niceLabel(e.action)}</strong>
                  <span>{e.actor}</span>
                </div>
                <small>
                  {new Date(e.at).toLocaleDateString("en-IN")} · Rev{" "}
                  {e.projectVersion}
                </small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="cg-pd-empty-text">No approval steps yet.</p>
        )}

        {combinedError && (
          <p className="cg-proj-field-error" role="alert">
            {combinedError}
          </p>
        )}
      </section>
    );
  }

  return (
    <section
      id="cg05-internal-review"
      className="cg-proj-card cg-pd-card"
    >
      <div className="cg-pd-card-head">
        <div className="cg-pd-card-title-group">
          <span className="cg-pd-card-icon" aria-hidden="true">
            <ShieldCheck size={17} />
          </span>
          <div>
            <h3>Approval Workflow</h3>
            <p className="cg-pd-card-sub">
              Internal project review · separate from CMS publishing and project
              status transitions.
            </p>
          </div>
        </div>

        <div className="cg-pd-card-actions">
          <span
            role="status"
            className={`cg-proj-status-badge ${
              state ? statusTone(state.status) : "cg-pd-badge-slate"
            }`}
          >
            {loading && !state
              ? "Loading…"
              : state
              ? niceLabel(state.status)
              : "Review not confirmed"}
          </span>
          {state?.caseNumber && (
            <span className="cg-proj-code-chip">Case: {state.caseNumber}</span>
          )}
          {!pending && (
            <button
              type="button"
              className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
              disabled={busy || loading}
              onClick={() => {
                setActionError("");
                triggerReload();
              }}
            >
              <RefreshCw
                size={13}
                className={loading ? "cg-cov-spin" : ""}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          )}
        </div>
      </div>

      {state?.canSubmit && (
        <div className="cg-pd-review-action-banner">
          <div>
            <strong>Ready to Submit Internal Review</strong>
            <p>
              Forward project revision v{project.version} for independent
              acknowledgment. This does not change project lifecycle status or
              publish publicly.
            </p>
          </div>
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-indigo"
            disabled={locked}
            onClick={() =>
              void perform({
                path: path + "/submit",
                body: {
                  requestKey: crypto.randomUUID(),
                  expectedVersion: project.version,
                },
              })
            }
          >
            {busy ? (
              <>
                <Loader2 size={14} className="cg-cov-spin" aria-hidden="true" />
                <span>Submitting…</span>
              </>
            ) : (
              <>
                <Send size={14} aria-hidden="true" />
                <span>Forward for Approval</span>
              </>
            )}
          </button>
        </div>
      )}

      {state?.canReview && (
        <fieldset disabled={locked} className="cg-pd-review-fieldset">
          <legend>Independent Review Decision</legend>
          <div className="cg-proj-form-grid">
            <label className="cg-proj-field is-full">
              <span className="cg-proj-field-label">
                Remarks{" "}
                <small className="cg-proj-opt-tag">
                  (required for Send Back / Reject, min 3 chars)
                </small>
              </span>
              <textarea
                className="cg-proj-textarea"
                rows={3}
                maxLength={500}
                value={remarks}
                placeholder="Provide review remarks..."
                onChange={(e) => setRemarks(e.target.value)}
              />
            </label>
            <label className="cg-proj-field is-full">
              <span className="cg-proj-field-label">
                Current Password <span className="cg-proj-req-star">*</span>
              </span>
              <input
                type="password"
                className="cg-proj-input"
                autoComplete="current-password"
                value={password}
                placeholder="Re-enter your current password (minimum 8 characters)"
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          </div>
          <div className="cg-pd-btn-row" style={{ marginTop: 4 }}>
            {(["APPROVE", "RETURN", "REJECT"] as const).map((a) => (
              <button
                type="button"
                key={a}
                className={`cg-proj-btn ${
                  a === "APPROVE"
                    ? "cg-proj-btn-success"
                    : a === "RETURN"
                    ? "cg-proj-btn-warning"
                    : "cg-proj-btn-danger"
                }`}
                disabled={
                  password.length < 8 ||
                  (a !== "APPROVE" && remarks.trim().length < 3)
                }
                onClick={() =>
                  void perform({
                    path: "cases/" + state.caseRef + "/decide",
                    body: {
                      requestKey: crypto.randomUUID(),
                      expectedRevision: state.revision,
                      action: a,
                      remarks,
                      currentPassword: password,
                    },
                  })
                }
              >
                {busy && busyAction === a ? (
                  <Loader2 size={14} className="cg-cov-spin" aria-hidden="true" />
                ) : a === "APPROVE" ? (
                  <CheckCircle2 size={14} aria-hidden="true" />
                ) : a === "RETURN" ? (
                  <RotateCcw size={14} aria-hidden="true" />
                ) : (
                  <XCircle size={14} aria-hidden="true" />
                )}
                <span>
                  {busy && busyAction === a
                    ? "Submitting…"
                    : a === "RETURN"
                    ? "Send Back"
                    : niceLabel(a)}
                </span>
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {state && ["RETURNED", "REJECTED"].includes(state.status) && (
        <div className="cg-proj-alert-box is-warning">
          <AlertCircle size={15} aria-hidden="true" />
          <span>
            Edit and save the corrected project before submitting another
            revision.
          </span>
        </div>
      )}

      {combinedError && (
        <div className="cg-proj-alert-box is-error" role="alert">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{combinedError}</span>
        </div>
      )}

      {pending && (
        <div>
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-indigo"
            disabled={busy}
            onClick={() => void perform()}
          >
            Retry original request
          </button>
        </div>
      )}

      {/* Contextual Approvals Table & Mobile Cards */}
      <div>
        <h4 className="cg-pd-subtable-heading">
          Approval &amp; Review History ({state?.history.length ?? 0})
        </h4>
        {loading && !state ? (
          <div
            className="cg-pd-ben-skeleton"
            role="status"
            aria-label="Loading approval records"
            aria-busy="true"
          >
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="cg-pd-ben-skel-row">
                <div className="cg-proj-skeleton" style={{ width: "20%", height: 18, borderRadius: 6 }} />
                <div className="cg-proj-skeleton" style={{ width: "24%", height: 14, borderRadius: 6 }} />
                <div className="cg-proj-skeleton" style={{ width: "22%", height: 14, borderRadius: 6 }} />
                <div className="cg-proj-skeleton" style={{ width: "16%", height: 20, borderRadius: 999 }} />
              </div>
            ))}
          </div>
        ) : state?.history.length ? (
          <>
            <div className="cg-proj-table-wrap cg-pd-desktop-table">
              <table className="cg-proj-table">
                <thead>
                  <tr>
                    <th>Review Reference</th>
                    <th>Review Type</th>
                    <th>Submitted / Reviewed By</th>
                    <th>Date / Time</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {state.history.map((e, i) => (
                    <tr key={`${e.caseNumber}:${e.at}:${i}`}>
                      <td>
                        <span className="cg-proj-code-chip">
                          {e.caseNumber}
                        </span>
                      </td>
                      <td>Internal Review · Rev {e.projectVersion}</td>
                      <td>
                        <strong>{e.actor}</strong>
                      </td>
                      <td className="cg-proj-date-val">
                        {new Date(e.at).toLocaleString("en-IN")}
                      </td>
                      <td>
                        <span
                          className={`cg-proj-status-badge ${statusTone(
                            e.status
                          )}`}
                        >
                          {niceLabel(e.status)}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontWeight: 600 }}>
                          {niceLabel(e.action)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="cg-pd-mobile-cards">
              {state.history.map((e, i) => (
                <article
                  key={`${e.caseNumber}:${e.at}:${i}`}
                  className="cg-pd-mobile-entity-card"
                >
                  <div className="cg-pd-mobile-entity-top">
                    <span className="cg-proj-code-chip">{e.caseNumber}</span>
                    <span
                      className={`cg-proj-status-badge ${statusTone(e.status)}`}
                    >
                      {niceLabel(e.status)}
                    </span>
                  </div>
                  <strong style={{ fontSize: 13 }}>
                    {niceLabel(e.action)} · Rev {e.projectVersion}
                  </strong>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: 11.5,
                      color: "#64748b",
                    }}
                  >
                    <span>By: {e.actor}</span>
                    <span>{new Date(e.at).toLocaleString("en-IN")}</span>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : (
          <div className="cg-pd-empty-inline">
            <ShieldCheck size={20} aria-hidden="true" />
            <span>No approval steps recorded yet.</span>
          </div>
        )}
      </div>
    </section>
  );
}
