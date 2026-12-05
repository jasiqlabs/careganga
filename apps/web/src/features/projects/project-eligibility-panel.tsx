"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import type {
  CG05ProjectDetail,
  CG05PublicEligibility as Eligibility,
} from "@careganga/api-contracts";
import "./project-cover-panel.css";

type Detail = Pick<
  CG05ProjectDetail,
  "ref" | "version" | "title" | "category" | "status"
> & { plannedStart?: string | null };
type Cover = { fileRef: string; fileVersion: number; createdAt: string };
type Command = { path: string; body: Record<string, unknown> };

async function request<T>(
  base: string,
  path: string,
  body?: Record<string, unknown>
): Promise<T> {
  const r = await fetch(base + path, {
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
    throw Object.assign(Error(v?.message ?? "Eligibility unavailable."), {
      status: r.ok ? 503 : r.status,
    });
  }
  return v as T;
}

export function ProjectEligibilityPanel({
  project,
  canManage,
  canReadCover,
  sourceKind = "project",
}: {
  project: Detail;
  canManage: boolean;
  canReadCover: boolean;
  sourceKind?: "project" | "event";
}) {
  const event = sourceKind === "event";
  const base = event
    ? "/api/event-public-eligibility/"
    : "/api/project-public-eligibility/";
  const media = event ? "/api/activity-evidence/" : "/api/project-covers/";
  const records = event ? "activities/" : "projects/";
  const api = <T,>(path: string, body?: Record<string, unknown>) =>
    request<T>(base, path, body);

  const [state, setState] = useState<Eligibility | null>(null);
  const [summary, setSummary] = useState("");
  const [area, setArea] = useState("");
  const [consent, setConsent] = useState(false);
  const [remark, setRemark] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const [covers, setCovers] = useState<Cover[]>([]);
  const [cover, setCover] = useState<Cover | null>(null);
  const [coverRights, setCoverRights] = useState(false);
  const [coverError, setCoverError] = useState("");
  const [previewOk, setPreviewOk] = useState(false);

  useEffect(
    () => setPreviewOk(false),
    [cover?.fileRef, state?.source?.coverFileRef, epoch]
  );

  useEffect(() => {
    if (!canReadCover || !canManage) return;
    let live = true;
    setCovers([]);
    setCover(null);
    setCoverRights(false);
    void fetch(media + records + project.ref, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const v = await r.json();
        if (
          (event ? v.activityVersion : v.projectVersion) !== project.version ||
          !Array.isArray(v.files)
        ) {
          throw Error();
        }
        if (live) setCovers(v.files);
      })
      .catch(() => {
        if (live) {
          setCoverError(
            "Verified covers unavailable. Text-only submission remains possible."
          );
        }
      });
    return () => {
      live = false;
    };
  }, [
    project.ref,
    project.version,
    canReadCover,
    canManage,
    epoch,
    sourceKind,
    event,
    media,
    records,
  ]);

  const command = useRef<Command | null>(null);
  const running = useRef(false);
  const path = records + project.ref;

  useEffect(() => {
    let live = true;
    setState(null);
    void api<Eligibility>(path)
      .then((v) => {
        if (live) setState(v);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, epoch]);

  const perform = async (next?: Command) => {
    if (running.current) return;
    const c = command.current ?? next;
    if (!c) return;
    command.current = c;
    running.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(c.path, c.body);
      command.current = null;
      setPending(false);
      setPassword("");
      setRemark("");
      setConsent(false);
      setNotice(
        "Original eligibility action confirmed. Publication is a separate CMS decision."
      );
      setEpoch((x) => x + 1);
    } catch (e) {
      const code = (e as { status?: number }).status;
      setError(e instanceof Error ? e.message : "Result unconfirmed.");
      if (!code || code >= 500 || code === 408 || code === 429) {
        setPending(true);
        setState(null);
      } else {
        command.current = null;
        setPending(false);
        setPassword("");
        setEpoch((x) => x + 1);
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const locked = busy || pending;
  const canSubmit =
    !!state &&
    state.status === "PRIVATE" &&
    canManage &&
    (event ? ["SCHEDULED", "ONGOING", "COMPLETED"] : ["PLANNED", "ACTIVE"]).includes(
      project.status
    );

  const decision = (action: "APPROVE" | "RETURN" | "REJECT") => {
    if (!state?.caseRef || !state.revision) return;
    void perform({
      path: "cases/" + state.caseRef + "/decide",
      body: {
        requestKey: crypto.randomUUID(),
        expectedRevision: state.revision,
        action,
        remarks: remark,
        currentPassword: password,
      },
    });
  };

  const statusText = state
    ? state.status === "ELIGIBLE_NOT_PUBLISHED"
      ? "Eligible for separate CMS publication"
      : state.status.replaceAll("_", " ")
    : "Not confirmed";

  const statusClass =
    state?.status === "ELIGIBLE_NOT_PUBLISHED"
      ? "is-verified"
      : state?.status && ["RETURNED", "REJECTED", "WITHDRAWN", "SOURCE_INVALIDATED"].includes(state.status)
      ? "is-danger"
      : state?.status === "SUBMITTED" || state?.status === "IN_REVIEW"
      ? "is-warn"
      : "";

  return (
    <section className="cg-cov-card">
      <div className="cg-cov-head">
        <div className="cg-cov-title-wrap">
          <span className="cg-cov-icon" aria-hidden="true">
            <Globe size={17} />
          </span>
          <div>
            <h3 className="cg-cov-title">
              {event ? "Foundation Event Review" : "Public Project Eligibility"}
            </h3>
            <p className="cg-cov-subtitle">
              {event ? "Events" : "Projects"} stay private by default. Only
              reviewed public-safe text and an explicitly consented verified cover
              may be separately published in Website Content.
            </p>
          </div>
        </div>
        <div className="cg-cov-actions">
          <span className={`cg-cov-badge ${statusClass}`} role="status">
            {statusText}
          </span>
          {!pending && (
            <button
              type="button"
              className="cg-cov-btn is-sm"
              disabled={busy}
              onClick={() => {
                setError("");
                setEpoch((x) => x + 1);
              }}
            >
              <RefreshCw
                size={13}
                className={busy ? "cg-cov-spin" : ""}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          )}
        </div>
      </div>

      {state?.caseNumber && (
        <div className="cg-cov-notice is-info">
          <ShieldAlert size={15} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
          <span>Review case: <strong>{state.caseNumber}</strong></span>
        </div>
      )}

      {canManage &&
        state &&
        ["RETURNED", "REJECTED", "WITHDRAWN", "SOURCE_INVALIDATED"].includes(
          state.status
        ) && (
          <div className="cg-cov-notice is-warn">
            <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
            <span>
              To submit corrected public details, edit and save the record to
              create a new source revision (if still editable). The original
              decision remains in history.
            </span>
          </div>
        )}

      {state?.source && (
        <div
          style={{
            border: "1px solid #e2e8f0",
            borderRadius: 10,
            padding: 12,
            background: "#f8fafc",
            display: "grid",
            gap: 6,
          }}
        >
          <strong style={{ fontSize: 13.5, color: "#0f172a" }}>
            {state.source.title}
          </strong>
          <span style={{ fontSize: 12, color: "#475569" }}>
            {state.source.category} · {state.source.area}
          </span>
          <p style={{ margin: 0, fontSize: 12.5, color: "#334155" }}>
            {state.source.summary}
          </p>
          {state.source.coverFileRef && (
            <>
              <small style={{ color: "#64748b", fontWeight: 600 }}>
                Explicitly consented source image
              </small>
              {canReadCover && (
                <div className="cg-cov-preview-box">
                  <img
                    className="cg-cov-preview-img"
                    src={media + "files/" + state.source.coverFileRef}
                    alt="Source cover under review"
                    onLoad={() => setPreviewOk(true)}
                    onError={() => setPreviewOk(false)}
                  />
                </div>
              )}
            </>
          )}
          <small style={{ color: "#64748b" }}>
            {state.source.status}
            {state.source.launch ? " · " + state.source.launch : ""}
          </small>
        </div>
      )}

      {canSubmit && (
        <fieldset disabled={locked} className="cg-cov-fieldset">
          <legend>Submit public-safe source</legend>
          <p style={{ margin: 0, fontSize: 12, color: "#475569" }}>
            Title: <strong>{project.title}</strong> · {project.category} ·{" "}
            {project.plannedStart ?? "No planned start"}
          </p>
          <label className="cg-cov-field">
            <span>Public summary</span>
            <textarea
              rows={3}
              maxLength={500}
              value={summary}
              placeholder="Write a public-safe summary without private beneficiary, staff, or precise residential details..."
              onChange={(e) => setSummary(e.target.value)}
            />
          </label>
          <label className="cg-cov-field">
            <span>General public area (not private address)</span>
            <input
              maxLength={160}
              value={area}
              placeholder="e.g., Muzaffarpur District, Bihar"
              onChange={(e) => setArea(e.target.value)}
            />
          </label>
          {canReadCover && (
            <>
              <label className="cg-cov-field">
                <span>Optional verified cover</span>
                <select
                  value={cover?.fileRef ?? ""}
                  onChange={(e) => {
                    setCover(
                      covers.find((c) => c.fileRef === e.target.value) ?? null
                    );
                    setCoverRights(false);
                    setPreviewOk(false);
                  }}
                >
                  <option value="">Text only — no image</option>
                  {covers.map((c, i) => (
                    <option key={c.fileRef} value={c.fileRef}>
                      Verified image {i + 1} ·{" "}
                      {new Date(c.createdAt).toLocaleString()}
                    </option>
                  ))}
                </select>
              </label>
              {cover && (
                <>
                  <div className="cg-cov-preview-box">
                    <img
                      className="cg-cov-preview-img"
                      src={media + "files/" + cover.fileRef}
                      alt="Selected private verified cover"
                      onLoad={() => setPreviewOk(true)}
                      onError={() => setPreviewOk(false)}
                    />
                  </div>
                  <label className="cg-cov-checkbox">
                    <input
                      type="checkbox"
                      checked={coverRights}
                      onChange={(e) => setCoverRights(e.target.checked)}
                    />
                    <span>
                      I have permission and consent to publish this exact image.
                    </span>
                  </label>
                </>
              )}
              {coverError && (
                <p className="cg-cov-notice is-error" role="alert">
                  {coverError}
                </p>
              )}
            </>
          )}
          <label className="cg-cov-checkbox">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              I confirm these specific details may be released and contain no
              private beneficiary, employee, financial, contact or precise
              location data.
            </span>
          </label>
          <div className="cg-cov-actions">
            <button
              type="button"
              className="cg-cov-btn is-primary"
              disabled={
                !consent ||
                (!!cover && (!coverRights || !previewOk)) ||
                summary.trim().length < 3 ||
                area.trim().length < 2
              }
              onClick={() =>
                void perform({
                  path: path + "/submit",
                  body: {
                    requestKey: crypto.randomUUID(),
                    expectedVersion: project.version,
                    publicSummary: summary,
                    generalArea: area,
                    publicReleaseConfirmed: true,
                    ...(cover
                      ? {
                          coverFileRef: cover.fileRef,
                          coverFileVersion: cover.fileVersion,
                          coverRightsConfirmed: true,
                        }
                      : {}),
                  },
                })
              }
            >
              {busy ? (
                <>
                  <Loader2 size={13} className="cg-cov-spin" aria-hidden="true" />
                  <span>Submitting…</span>
                </>
              ) : (
                <span>Submit for independent eligibility review</span>
              )}
            </button>
          </div>
        </fieldset>
      )}

      {state?.canReview && !pending && (
        <fieldset disabled={locked} className="cg-cov-fieldset">
          <legend>Independent review decision</legend>
          <label className="cg-cov-field">
            <span>Remarks</span>
            <textarea
              maxLength={500}
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
            />
          </label>
          <label className="cg-cov-field">
            <span>Current password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <div className="cg-cov-actions">
            {(["APPROVE", "RETURN", "REJECT"] as const).map((a) => (
              <button
                type="button"
                key={a}
                className={`cg-cov-btn ${
                  a === "APPROVE"
                    ? "is-success"
                    : a === "RETURN"
                    ? "is-warning"
                    : "is-danger"
                }`}
                disabled={
                  password.length < 8 ||
                  (a === "APPROVE" &&
                    !!state?.source?.coverFileRef &&
                    !previewOk) ||
                  (a !== "APPROVE" && remark.trim().length < 3)
                }
                onClick={() => decision(a)}
              >
                {a === "RETURN"
                  ? "Send Back"
                  : a === "APPROVE"
                  ? "Approve"
                  : "Reject"}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {state?.canWithdraw && !pending && (
        <fieldset disabled={locked} className="cg-cov-fieldset">
          <legend>Withdraw public eligibility</legend>
          <label className="cg-cov-field">
            <span>Reason</span>
            <input
              maxLength={500}
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
            />
          </label>
          <div className="cg-cov-actions">
            <button
              type="button"
              className="cg-cov-btn is-danger"
              disabled={remark.trim().length < 3}
              onClick={() =>
                void perform({
                  path: path + "/withdraw",
                  body: { expectedVersion: project.version, reason: remark },
                })
              }
            >
              Withdraw eligibility
            </button>
          </div>
        </fieldset>
      )}

      {pending && (
        <div className="cg-cov-notice is-warn" role="alert">
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
          <div style={{ display: "grid", gap: 8 }}>
            <span>
              Original outcome unknown. Retry the same request to confirm it.
            </span>
            <div className="cg-cov-actions">
              <button
                type="button"
                className="cg-cov-btn is-primary"
                disabled={busy}
                onClick={() => void perform()}
              >
                Retry original request
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="cg-cov-notice is-error" role="alert">
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="cg-cov-notice is-success" role="status">
          <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}
    </section>
  );
}
