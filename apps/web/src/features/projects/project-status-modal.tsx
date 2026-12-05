"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  PauseCircle,
  PlayCircle,
  X,
  XCircle,
} from "lucide-react";
import {
  acquireBodyScrollLock,
  STATUS_META,
  type StatusTransitionTarget,
} from "./projects-types";

type Props = {
  target: StatusTransitionTarget | null;
  verifying: boolean;
  canManageRevision: boolean | null;
  busy: boolean;
  uncertain: boolean;
  error: string;
  onClose: () => void;
  onConfirm: (reason: string) => void;
};

export function ProjectStatusModal({
  target,
  verifying,
  canManageRevision,
  busy,
  uncertain,
  error,
  onClose,
  onConfirm,
}: Props) {
  const reduceMotion = useReducedMotion();
  const [reason, setReason] = useState("");
  const [mounted, setMounted] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const locked = busy || uncertain;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!target) {
      setReason("");
      return;
    }
    setReason("");
    const releaseLock = acquireBodyScrollLock();
    const raf = requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !locked) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [target, locked, onClose]);

  if (!mounted || typeof document === "undefined") return null;

  const isReasonValid = reason.trim().length >= 3 && reason.trim().length <= 500;
  const currentMeta = target
    ? STATUS_META[target.project.status] ?? STATUS_META.DRAFT
    : null;
  const nextMeta = target
    ? STATUS_META[target.targetStatus] ?? STATUS_META.ACTIVE
    : null;

  const ToneIcon = !target
    ? PlayCircle
    : target.targetStatus === "ACTIVE"
    ? PlayCircle
    : target.targetStatus === "ON_HOLD"
    ? PauseCircle
    : target.targetStatus === "COMPLETED"
    ? CheckCircle2
    : XCircle;

  const permissionBlocked = canManageRevision === false;

  return createPortal(
    <AnimatePresence>
      {target && (
        <motion.div
          className="cg-proj-modal-backdrop"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.16 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !locked) onClose();
          }}
        >
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="cg-proj-status-modal-title"
            aria-describedby="cg-proj-status-modal-desc"
            className="cg-proj-modal-card cg-proj-status-modal"
            initial={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 10 }
            }
            animate={
              reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={{
              duration: reduceMotion ? 0 : 0.18,
              ease: [0.16, 1, 0.3, 1],
            }}
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                const focusables = Array.from(
                  e.currentTarget.querySelectorAll<HTMLElement>(
                    "button:not([disabled]), textarea:not([disabled])"
                  )
                );
                if (!focusables.length) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                  e.preventDefault();
                  last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                  e.preventDefault();
                  first.focus();
                }
              }
            }}
          >
            <header className="cg-proj-modal-header">
              <div className="cg-proj-modal-title-group">
                <span
                  className={`cg-proj-modal-icon is-${target.tone}`}
                  aria-hidden="true"
                >
                  <ToneIcon size={18} />
                </span>
                <div>
                  <h3 id="cg-proj-status-modal-title">{target.title}</h3>
                  <p id="cg-proj-status-modal-desc">{target.description}</p>
                </div>
              </div>
              <button
                type="button"
                className="cg-proj-icon-close"
                disabled={locked}
                onClick={onClose}
                aria-label="Close confirmation dialog"
              >
                <X size={16} />
              </button>
            </header>

            <div className="cg-proj-modal-body">
              <div className="cg-proj-status-summary-box">
                <div className="cg-proj-status-proj-meta">
                  <span className="cg-proj-code-chip">{target.project.code}</span>
                  <strong>{target.project.title}</strong>
                </div>

                {currentMeta && nextMeta && (
                  <div className="cg-proj-transition-row">
                    <span
                      className="cg-proj-status-badge"
                      style={{
                        color: currentMeta.color,
                        backgroundColor: currentMeta.bg,
                        borderColor: currentMeta.border,
                      }}
                    >
                      {currentMeta.label}
                    </span>
                    <ArrowRight
                      size={14}
                      className="cg-proj-transition-arrow"
                      aria-hidden="true"
                    />
                    <span
                      className="cg-proj-status-badge"
                      style={{
                        color: nextMeta.color,
                        backgroundColor: nextMeta.bg,
                        borderColor: nextMeta.border,
                      }}
                    >
                      {nextMeta.label}
                    </span>
                  </div>
                )}
              </div>

              {verifying && (
                <div className="cg-proj-inline-status" role="status">
                  <Loader2 size={14} className="cg-proj-spin" aria-hidden="true" />
                  <span>Verifying latest revision and permissions…</span>
                </div>
              )}

              {permissionBlocked && (
                <div className="cg-proj-alert-box is-error" role="alert">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>
                    You do not have permission to update this project in its current branch.
                  </span>
                </div>
              )}

              <label
                htmlFor="cg-proj-status-reason"
                className="cg-proj-field-label"
              >
                Reason for status change <span className="cg-proj-req-star">*</span>
              </label>
              <textarea
                ref={textareaRef}
                id="cg-proj-status-reason"
                className="cg-proj-textarea"
                rows={3}
                minLength={3}
                maxLength={500}
                disabled={locked || permissionBlocked}
                value={reason}
                placeholder={
                  target.targetStatus === "CANCELLED"
                    ? "Explain why this project is being cancelled (minimum 3 characters)..."
                    : target.targetStatus === "COMPLETED"
                    ? "Summarize completion milestone or sign-off note (minimum 3 characters)..."
                    : "Provide an audit reason for this status transition (minimum 3 characters)..."
                }
                onChange={(e) => setReason(e.target.value)}
              />
              <small className="cg-proj-field-hint">
                Required for the project audit log ({reason.trim().length}/500 characters).
              </small>

              {error && (
                <p className="cg-proj-field-error" role="alert">
                  {error}
                </p>
              )}
              {uncertain && (
                <p className="cg-proj-field-warning" role="status">
                  Result unconfirmed. Retry the same request to safely verify the outcome.
                </p>
              )}
            </div>

            <footer className="cg-proj-modal-footer">
              <button
                type="button"
                className="cg-proj-btn cg-proj-btn-secondary"
                disabled={locked}
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`cg-proj-btn ${
                  target.tone === "danger"
                    ? "cg-proj-btn-danger"
                    : target.tone === "warning"
                    ? "cg-proj-btn-warning"
                    : target.tone === "success"
                    ? "cg-proj-btn-success"
                    : "cg-proj-btn-indigo"
                }`}
                disabled={
                  busy ||
                  verifying ||
                  permissionBlocked ||
                  (!uncertain && !isReasonValid)
                }
                onClick={() => onConfirm(reason.trim())}
              >
                {busy ? (
                  <>
                    <Loader2 size={14} className="cg-proj-spin" aria-hidden="true" />
                    <span>Updating…</span>
                  </>
                ) : uncertain ? (
                  <span>Retry Original Request</span>
                ) : (
                  <span>{target.confirmLabel}</span>
                )}
              </button>
            </footer>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
