"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, Loader2, Navigation, XCircle } from "lucide-react";
import type { CG05VisitDetail } from "@careganga/api-contracts";
import {
  acquireVisitBodyScrollLock,
  type VisitCommand,
} from "./field-visits-types";

export function FieldVisitCaptureModal({
  captureKind,
  detail,
  captureConsent,
  lat,
  lon,
  busy,
  locked,
  pending,
  error,
  onConsentChange,
  onLatChange,
  onLonChange,
  onCaptureDevice,
  onCaptureManual,
  onCaptureUnavailable,
  onRetryPending,
  onClose,
}: {
  captureKind: "check-in" | "check-out" | null;
  detail: CG05VisitDetail | null;
  captureConsent: boolean;
  lat: string;
  lon: string;
  busy: boolean;
  locked: boolean;
  pending: VisitCommand | null;
  error: string;
  onConsentChange: (v: boolean) => void;
  onLatChange: (v: string) => void;
  onLonChange: (v: string) => void;
  onCaptureDevice: () => void;
  onCaptureManual: () => void;
  onCaptureUnavailable: () => void;
  onRetryPending: (cmd: VisitCommand) => void;
  onClose: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const modalRef = useRef<HTMLElement | null>(null);
  const lockedRef = useRef(locked);
  const onCloseRef = useRef(onClose);

  lockedRef.current = locked;
  onCloseRef.current = onClose;

  const openCapture = !!captureKind && !!detail;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!openCapture) return;
    const prev =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const releaseLock = acquireVisitBodyScrollLock();
    const raf = requestAnimationFrame(() => modalRef.current?.focus());

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !lockedRef.current) {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
      if (prev?.isConnected) prev.focus();
    };
  }, [openCapture]);

  if (!mounted || typeof document === "undefined") return null;

  const latNum = Number(lat);
  const lonNum = Number(lon);
  const manualValid =
    Boolean(lat.trim()) &&
    Boolean(lon.trim()) &&
    Number.isFinite(latNum) &&
    Number.isFinite(lonNum) &&
    Math.abs(latNum) <= 90 &&
    Math.abs(lonNum) <= 180;

  return createPortal(
    <AnimatePresence>
      {captureKind && detail && (
        <motion.div
          className="cg-fv-modal-backdrop"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !locked) onClose();
          }}
        >
          <motion.section
            ref={modalRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Visit location capture"
            className="cg-fv-modal-card is-compact"
            initial={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }
            }
            animate={
              reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
          >
            <header className="cg-fv-modal-header">
              <div className="cg-fv-modal-title-group">
                <span className="cg-fv-modal-icon" aria-hidden="true">
                  <Navigation size={18} />
                </span>
                <div>
                  <h2>
                    {captureKind === "check-in" ? "Check-in" : "Check-out"}
                  </h2>
                  <p>
                    {detail.code} · {detail.location}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="cg-fv-modal-close-pill"
                disabled={locked}
                onClick={onClose}
                aria-label="Close capture modal"
              >
                <XCircle size={15} aria-hidden="true" />
                <span>Close</span>
              </button>
            </header>

            <div className="cg-fv-modal-body">
              <p style={{ margin: 0, fontSize: 12.5, color: "#475569" }}>
                Share device location only for this visit capture, with your
                consent. No background tracking.
              </p>

              <label className="cg-fv-checkbox-row">
                <input
                  type="checkbox"
                  checked={captureConsent}
                  disabled={locked}
                  onChange={(e) => onConsentChange(e.target.checked)}
                />
                <span>
                  I consent to capture my current device location.
                </span>
              </label>

              <button
                type="button"
                className="cg-fv-btn cg-fv-btn-indigo"
                disabled={locked || !captureConsent}
                onClick={onCaptureDevice}
              >
                {busy ? (
                  <>
                    <Loader2
                      size={14}
                      className="cg-fv-spin"
                      aria-hidden="true"
                    />
                    <span>Capturing…</span>
                  </>
                ) : (
                  <>
                    <Navigation size={14} aria-hidden="true" />
                    <span>Capture Current Device GPS</span>
                  </>
                )}
              </button>

              <div
                style={{
                  borderTop: "1px solid #e2e8f0",
                  paddingTop: 12,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <strong style={{ fontSize: 12.5, color: "#0f172a" }}>
                  Manual location (unverified)
                </strong>
                <div className="cg-fv-form-grid">
                  <label className="cg-fv-field">
                    <span className="cg-fv-field-label">Latitude</span>
                    <input
                      type="number"
                      step="any"
                      className="cg-fv-input"
                      value={lat}
                      placeholder="-90 to 90"
                      disabled={locked}
                      onChange={(e) => onLatChange(e.target.value)}
                    />
                  </label>
                  <label className="cg-fv-field">
                    <span className="cg-fv-field-label">Longitude</span>
                    <input
                      type="number"
                      step="any"
                      className="cg-fv-input"
                      value={lon}
                      placeholder="-180 to 180"
                      disabled={locked}
                      onChange={(e) => onLonChange(e.target.value)}
                    />
                  </label>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <button
                    type="button"
                    className="cg-fv-btn cg-fv-btn-secondary"
                    disabled={locked || !manualValid}
                    onClick={onCaptureManual}
                  >
                    Record Manual Coordinates
                  </button>
                  <button
                    type="button"
                    className="cg-fv-btn cg-fv-btn-secondary"
                    disabled={locked}
                    onClick={onCaptureUnavailable}
                  >
                    Record Without Coordinates (Unverified)
                  </button>
                </div>
              </div>

              {error && (
                <div className="cg-fv-banner is-error" role="alert">
                  <div className="cg-fv-banner-inner">
                    <AlertCircle size={15} aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                </div>
              )}
            </div>

            <footer className="cg-fv-modal-footer">
              {pending && (
                <button
                  type="button"
                  className="cg-fv-btn cg-fv-btn-warning"
                  disabled={busy}
                  onClick={() => onRetryPending(pending)}
                >
                  Check &amp; Retry Original Capture
                </button>
              )}
              <button
                type="button"
                className="cg-fv-btn cg-fv-btn-secondary"
                disabled={locked}
                onClick={onClose}
              >
                Cancel
              </button>
            </footer>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export function FieldVisitCancelModal({
  open,
  visitCode,
  busy,
  locked,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  visitCode: string;
  busy: boolean;
  locked: boolean;
  error: string;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [reason, setReason] = useState("");
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const lockedRef = useRef(locked);
  const onCloseRef = useRef(onClose);

  lockedRef.current = locked;
  onCloseRef.current = onClose;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      setReason("");
      return;
    }
    const prev =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const releaseLock = acquireVisitBodyScrollLock();
    const raf = requestAnimationFrame(() => inputRef.current?.focus());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !lockedRef.current) {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
      if (prev?.isConnected) prev.focus();
    };
  }, [open]);

  if (!mounted || typeof document === "undefined") return null;

  const trimmed = reason.trim();
  const valid = trimmed.length >= 3 && trimmed.length <= 500;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="cg-fv-modal-backdrop"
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
            aria-label="Cancel Field Visit"
            className="cg-fv-modal-card is-compact"
            initial={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }
            }
            animate={
              reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
          >
            <header className="cg-fv-modal-header">
              <div className="cg-fv-modal-title-group">
                <span className="cg-fv-modal-icon is-danger" aria-hidden="true">
                  <XCircle size={18} />
                </span>
                <div>
                  <h2>Cancel Field Visit</h2>
                  <p>{visitCode} · Cancellation preserves full visit history</p>
                </div>
              </div>
              <button
                type="button"
                className="cg-fv-modal-close-pill"
                disabled={locked}
                onClick={onClose}
                aria-label="Close cancellation dialog"
              >
                <XCircle size={15} aria-hidden="true" />
                <span>Close</span>
              </button>
            </header>

            <form
              className="cg-fv-modal-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (valid && !locked) onConfirm(trimmed);
              }}
            >
              <div className="cg-fv-modal-body">
                <label className="cg-fv-field">
                  <span className="cg-fv-field-label">
                    Reason for cancellation{" "}
                    <span className="cg-fv-req-star">*</span>
                  </span>
                  <textarea
                    ref={inputRef}
                    className="cg-fv-textarea"
                    rows={3}
                    maxLength={500}
                    required
                    disabled={locked}
                    value={reason}
                    placeholder="Provide reason for cancelling this field visit (3–500 characters)..."
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <small className="cg-fv-field-hint">
                    Minimum 3 characters, maximum 500 characters.
                  </small>
                </label>

                {error && (
                  <div className="cg-fv-banner is-error" role="alert">
                    <div className="cg-fv-banner-inner">
                      <AlertCircle size={15} aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  </div>
                )}
              </div>

              <footer className="cg-fv-modal-footer">
                <button
                  type="button"
                  className="cg-fv-btn cg-fv-btn-secondary"
                  disabled={locked}
                  onClick={onClose}
                >
                  Keep Visit
                </button>
                <button
                  type="submit"
                  className="cg-fv-btn cg-fv-btn-danger"
                  disabled={locked || !valid}
                >
                  {busy ? (
                    <>
                      <Loader2
                        size={14}
                        className="cg-fv-spin"
                        aria-hidden="true"
                      />
                      <span>Cancelling…</span>
                    </>
                  ) : (
                    <span>Confirm Cancel</span>
                  )}
                </button>
              </footer>
            </form>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
