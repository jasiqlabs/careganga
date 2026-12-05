"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  RefreshCw,
} from "lucide-react";
import { formatRelativeTime, getInitials } from "./projects-types";

type Page = {
  items: { ref: string; body: string; actor: string; at: string }[];
  hasMore: boolean;
};

export function ProjectCommentsPanel({
  projectRef,
  refreshTrigger = 0,
  onOpenModal,
}: {
  projectRef: string;
  refreshTrigger?: number;
  onOpenModal?: () => void;
}) {
  const [page, setPage] = useState<Page | null>(null);
  const [offset, setOffset] = useState(0);
  const [epoch, setEpoch] = useState(0);
  const [loading, setLoading] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const command = useRef<{ requestKey: string; body: string } | null>(null);
  const running = useRef(false);
  const path = "/api/projects/" + projectRef + "/comments";

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    void fetch(path + "?offset=" + offset, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return (await r.json()) as Page;
      })
      .then((v) => {
        if (live) setPage(v);
      })
      .catch(() => {
        if (live) setError("Comments unavailable. Refresh to retry.");
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [path, offset, epoch, refreshTrigger]);

  async function save() {
    if (running.current || (!command.current && !body.trim())) return;
    running.current = true;
    setBusy(true);
    setError("");
    if (!command.current) {
      command.current = { requestKey: crypto.randomUUID(), body: body.trim() };
    }
    try {
      const r = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(command.current),
      });
      if (!r.ok) {
        if (r.status >= 500) {
          setUncertain(true);
          throw Error("Result unconfirmed. Retry the same comment.");
        }
        command.current = null;
        setUncertain(false);
        throw Error("Comment not accepted. Check your access and text.");
      }
      command.current = null;
      setUncertain(false);
      setBody("");
      setOffset(0);
      setEpoch((n) => n + 1);
    } catch (e) {
      if (command.current) setUncertain(true);
      setError(e instanceof Error ? e.message : "Comment unavailable.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <section id="cg05-comments" className="cg-proj-card cg-pd-card">
      <div className="cg-pd-card-head">
        <div className="cg-pd-card-title-group">
          <span className="cg-pd-card-icon" aria-hidden="true">
            <MessageSquare size={16} />
          </span>
          <div>
            <h3>Internal Comments &amp; Notes</h3>
            <p className="cg-pd-card-sub">
              Private internal staff notes · never visible on public website
            </p>
          </div>
        </div>
        <div className="cg-pd-card-actions">
          {onOpenModal && (
            <button
              type="button"
              className="cg-proj-btn cg-proj-btn-indigo cg-proj-btn-sm"
              onClick={onOpenModal}
            >
              <MessageSquarePlus size={13} aria-hidden="true" />
              <span>Add Comment</span>
            </button>
          )}
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
            disabled={busy || loading}
            onClick={() => setEpoch((n) => n + 1)}
          >
            <RefreshCw
              size={13}
              className={loading ? "cg-cov-spin" : ""}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="cg-proj-alert-box is-error" role="alert">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading && !page ? (
        <div
          className="cg-pd-ben-skeleton"
          role="status"
          aria-label="Loading internal notes"
          aria-busy="true"
        >
          {Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="cg-pd-comment-item">
              <div className="cg-pd-comment-top">
                <div className="cg-proj-skeleton" style={{ width: 120, height: 14, borderRadius: 6 }} />
                <div className="cg-proj-skeleton" style={{ width: 72, height: 12, borderRadius: 6 }} />
              </div>
              <div className="cg-proj-skeleton" style={{ width: "92%", height: 12, borderRadius: 6 }} />
              <div className="cg-proj-skeleton" style={{ width: "68%", height: 12, borderRadius: 6 }} />
            </div>
          ))}
        </div>
      ) : !page ? (
        <p className="cg-pd-empty-text">Comments not loaded.</p>
      ) : page.items.length === 0 ? (
        <div className="cg-pd-empty-inline">
          <MessageSquare size={20} aria-hidden="true" />
          <span>No internal comments recorded yet.</span>
        </div>
      ) : (
        <ul className="cg-pd-comment-list">
          {page.items.map((c) => (
            <li key={c.ref} className="cg-pd-comment-item">
              <span className="cg-proj-director-avatar" aria-hidden="true">
                {getInitials(c.actor)}
              </span>
              <div className="cg-pd-comment-content">
                <div className="cg-pd-comment-top">
                  <strong>{c.actor}</strong>
                  <time
                    dateTime={c.at}
                    title={new Date(c.at).toLocaleString("en-IN")}
                  >
                    {formatRelativeTime(c.at)}
                  </time>
                </div>
                <p>{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {(offset > 0 || page?.hasMore) && (
        <div className="cg-pd-pager">
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
            disabled={!offset || busy}
            onClick={() => setOffset((n) => Math.max(0, n - 50))}
          >
            <ChevronLeft size={14} aria-hidden="true" />
            <span>Previous</span>
          </button>
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
            disabled={!page?.hasMore || busy}
            onClick={() => setOffset((n) => n + 50)}
          >
            <span>Next</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="cg-pd-comment-composer">
        <label className="cg-proj-field">
          <span className="cg-proj-field-label">Add Internal Note</span>
          <textarea
            className="cg-proj-textarea"
            maxLength={2000}
            rows={3}
            value={body}
            disabled={busy || uncertain}
            placeholder="Write an internal note..."
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <div className="cg-pd-composer-foot">
          <small className="cg-pd-muted-sm">{body.length}/2000 characters</small>
          <button
            type="button"
            className="cg-proj-btn cg-proj-btn-indigo cg-proj-btn-sm"
            disabled={busy || (!uncertain && !body.trim())}
            onClick={() => void save()}
          >
            {busy ? (
              <>
                <Loader2 size={13} className="cg-cov-spin" aria-hidden="true" />
                <span>Saving…</span>
              </>
            ) : uncertain ? (
              <span>Retry same comment</span>
            ) : (
              <span>Add Comment</span>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
