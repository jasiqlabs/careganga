"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  Loader2,
  MessageSquarePlus,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import type { CG05ProjectDetail } from "@careganga/api-contracts";
import { acquireBodyScrollLock } from "./projects-types";

/* ==========================================================================
   1. QR CODE PREVIEW & REAL LOOKUP MODAL (/api/projects/qr?token=...)
   ========================================================================== */

type Detector = {
  detect: (frame: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
};
type DetectorConstructor = {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats: () => Promise<string[]>;
};

const PROJECT_QR_REGEX = /^CGP-[A-F0-9]{32}$/;

export function ProjectQrModal({
  open,
  projectCode,
  projectTitle,
  projectRef,
  qr,
  onClose,
  onCopyToken,
  onLookupResolved,
}: {
  open: boolean;
  projectCode: string;
  projectTitle: string;
  projectRef: string;
  qr?: { token: string; matrix: boolean[][] };
  onClose: () => void;
  onCopyToken: (token: string) => void;
  onLookupResolved: (resolved: CG05ProjectDetail) => void;
}) {
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [verifiedProject, setVerifiedProject] =
    useState<CG05ProjectDetail | null>(null);

  // Camera scanner state
  const [camActive, setCamActive] = useState(false);
  const [camChecking, setCamChecking] = useState(false);
  const [camError, setCamError] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<Detector | null>(null);
  const camGenRef = useRef(0);
  const cardRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const stopCamera = useCallback(() => {
    camGenRef.current++;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    detectorRef.current = null;
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    setCamActive(false);
    setCamChecking(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setTokenInput("");
      setLookupError("");
      setVerifiedProject(null);
      setCamError("");
      return;
    }
    const prevFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const releaseLock = acquireBodyScrollLock();
    const raf = requestAnimationFrame(() => {
      cardRef.current?.focus();
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !lookupBusy) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
      stopCamera();
      if (prevFocused?.isConnected) prevFocused.focus();
    };
  }, [open, lookupBusy, onClose, stopCamera]);

  const performLookup = useCallback(
    async (rawToken: string) => {
      const normalized = rawToken.trim().toUpperCase();
      if (!PROJECT_QR_REGEX.test(normalized)) {
        setLookupError(
          "Enter a valid project QR reference (format: CGP- followed by 32 hex characters)."
        );
        return;
      }
      setLookupBusy(true);
      setLookupError("");
      setVerifiedProject(null);
      try {
        const res = await fetch(
          "/api/projects/qr?" + new URLSearchParams({ token: normalized }),
          { cache: "no-store" }
        );
        const payload = await res.json().catch(() => null);
        if (!res.ok || !payload) {
          throw new Error(
            payload?.message ??
              "Project QR lookup unavailable or not permitted for your scope."
          );
        }
        const resolved = payload as CG05ProjectDetail;
        setVerifiedProject(resolved);
        onLookupResolved(resolved);
      } catch (e) {
        setLookupError(
          e instanceof Error
            ? e.message
            : "Could not resolve project QR reference."
        );
      } finally {
        setLookupBusy(false);
      }
    },
    [onLookupResolved]
  );

  const startCamera = async () => {
    if (camActive || camChecking || lookupBusy) return;
    const serial = ++camGenRef.current;
    setCamChecking(true);
    setCamError("");
    try {
      const API = (
        window as Window & { BarcodeDetector?: DetectorConstructor }
      ).BarcodeDetector;
      if (
        !window.isSecureContext ||
        !navigator.mediaDevices?.getUserMedia ||
        !API
      ) {
        setCamError(
          "Camera QR scanning is not supported in this browser. Paste or enter the CGP-... QR reference below."
        );
        return;
      }
      const supported = await API.getSupportedFormats();
      if (!supported.includes("qr_code")) {
        setCamError(
          "This device browser cannot decode QR codes via camera. Enter the CGP-... reference below."
        );
        return;
      }
      if (serial !== camGenRef.current) return;
      const decoder = new API({ formats: ["qr_code"] });
      const camera = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      if (serial !== camGenRef.current) {
        camera.getTracks().forEach((t) => t.stop());
        return;
      }
      detectorRef.current = decoder;
      streamRef.current = camera;
      setCamActive(true);
    } catch {
      if (serial === camGenRef.current) {
        setCamError(
          "Camera permission was denied or unavailable. Enter the CGP-... QR reference below."
        );
      }
    } finally {
      if (serial === camGenRef.current) setCamChecking(false);
    }
  };

  useEffect(() => {
    if (
      !camActive ||
      !videoRef.current ||
      !streamRef.current ||
      !detectorRef.current
    ) {
      return;
    }
    const element = videoRef.current;
    const serial = camGenRef.current;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    element.srcObject = streamRef.current;

    const inspect = async () => {
      if (!alive || camGenRef.current !== serial) return;
      try {
        if (element.readyState >= 2) {
          const codes = await detectorRef.current!.detect(element);
          if (!alive || camGenRef.current !== serial) return;
          const match = codes
            .map((x) => x.rawValue.trim().toUpperCase())
            .find((val) => PROJECT_QR_REGEX.test(val));
          if (match) {
            stopCamera();
            setTokenInput(match);
            void performLookup(match);
            return;
          }
        }
      } catch {
        if (alive && camGenRef.current === serial) {
          stopCamera();
          setCamError(
            "Camera scanning stopped. Enter the CGP-... reference manually."
          );
        }
        return;
      }
      timer = setTimeout(() => {
        void inspect();
      }, 240);
    };

    void element
      .play()
      .then(() => void inspect())
      .catch(() => {
        if (alive && camGenRef.current === serial) {
          stopCamera();
          setCamError("Unable to start camera preview.");
        }
      });

    return () => {
      alive = false;
      if (timer !== null) clearTimeout(timer);
      element.pause();
      element.srcObject = null;
    };
  }, [camActive, stopCamera, performLookup]);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="cg-proj-modal-backdrop"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.16 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !lookupBusy) onClose();
          }}
        >
          <motion.section
            ref={cardRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cg-pd-qr-modal-title"
            className="cg-proj-modal-card cg-pd-modal-lg"
            initial={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }
            }
            animate={
              reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
          >
            <header className="cg-proj-modal-header">
              <div className="cg-proj-modal-title-group">
                <span className="cg-proj-modal-icon" aria-hidden="true">
                  <QrCode size={18} />
                </span>
                <div>
                  <h3 id="cg-pd-qr-modal-title">Project QR Code &amp; Lookup</h3>
                  <p>
                    {projectCode} · {projectTitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="cg-proj-icon-close"
                disabled={lookupBusy}
                onClick={onClose}
                aria-label="Close QR dialog"
              >
                <X size={16} />
              </button>
            </header>

            <div className="cg-proj-modal-body cg-pd-qr-modal-body">
              {qr ? (
                <div className="cg-pd-qr-showcase">
                  <div className="cg-pd-qr-frame">
                    <svg
                      width={164}
                      height={164}
                      viewBox="0 0 37 37"
                      role="img"
                      aria-label={`QR code for project ${projectCode}`}
                      shapeRendering="crispEdges"
                    >
                      <rect width={37} height={37} fill="#fff" />
                      {qr.matrix.map((row, y) =>
                        row.map((black, x) =>
                          black ? (
                            <rect
                              key={`${x}:${y}`}
                              x={x + 4}
                              y={y + 4}
                              width={1}
                              height={1}
                              fill="#0f172a"
                            />
                          ) : null
                        )
                      )}
                    </svg>
                  </div>
                  <div className="cg-pd-qr-meta">
                    <span className="cg-pd-micro-label">
                      Opaque Project QR Locator
                    </span>
                    <code className="cg-pd-qr-token">{qr.token}</code>
                    <p className="cg-pd-muted-sm">
                      Staff-only project lookup reference. Resolving a QR enforces
                      your current role and branch scope.
                    </p>
                    <div className="cg-pd-btn-row">
                      <button
                        type="button"
                        className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                        onClick={() => onCopyToken(qr.token)}
                      >
                        <Copy size={13} aria-hidden="true" />
                        <span>Copy QR Reference</span>
                      </button>
                      <button
                        type="button"
                        className="cg-proj-btn cg-proj-btn-primary cg-proj-btn-sm"
                        disabled={lookupBusy}
                        onClick={() => {
                          setTokenInput(qr.token);
                          void performLookup(qr.token);
                        }}
                      >
                        <ShieldCheck size={13} aria-hidden="true" />
                        <span>Verify This QR Lookup</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="cg-pd-empty-inline">
                  <QrCode size={22} aria-hidden="true" />
                  <span>
                    QR code matrix is unavailable for this project record.
                  </span>
                </div>
              )}

              <div className="cg-pd-qr-lookup-box">
                <h4>Scan or Enter Project QR Reference</h4>
                <div className="cg-pd-btn-row">
                  {!camActive ? (
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                      disabled={camChecking || lookupBusy}
                      onClick={() => void startCamera()}
                    >
                      <Camera size={14} aria-hidden="true" />
                      <span>
                        {camChecking
                          ? "Requesting camera…"
                          : "Scan QR with Camera"}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-danger cg-proj-btn-sm"
                      onClick={stopCamera}
                    >
                      Stop Camera
                    </button>
                  )}
                </div>

                {camActive && (
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    aria-label="Camera preview for project QR lookup"
                    className="cg-pd-qr-video"
                  />
                )}
                {camError && (
                  <p className="cg-proj-field-warning" role="status">
                    {camError}
                  </p>
                )}

                <form
                  className="cg-pd-qr-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void performLookup(tokenInput);
                  }}
                >
                  <label className="cg-proj-field" style={{ flex: 1 }}>
                    <span className="cg-proj-field-label">
                      Project QR Reference (CGP-...)
                    </span>
                    <div className="cg-proj-input-icon-wrap is-left">
                      <Search
                        size={14}
                        className="cg-proj-input-lead-icon"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        className="cg-proj-input"
                        maxLength={36}
                        value={tokenInput}
                        disabled={lookupBusy}
                        placeholder="CGP-XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"
                        onChange={(e) => setTokenInput(e.target.value)}
                      />
                    </div>
                  </label>
                  <button
                    type="submit"
                    className="cg-proj-btn cg-proj-btn-indigo"
                    disabled={lookupBusy || !tokenInput.trim()}
                  >
                    {lookupBusy ? (
                      <>
                        <Loader2
                          size={14}
                          className="cg-proj-spin"
                          aria-hidden="true"
                        />
                        <span>Looking up…</span>
                      </>
                    ) : (
                      <span>Lookup Project</span>
                    )}
                  </button>
                </form>

                {lookupError && (
                  <div className="cg-proj-alert-box is-error" role="alert">
                    <AlertCircle size={15} aria-hidden="true" />
                    <span>{lookupError}</span>
                  </div>
                )}

                {verifiedProject && (
                  <div className="cg-pd-qr-result" role="status">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <div>
                      <strong>
                        {verifiedProject.ref === projectRef
                          ? `Verified match: ${verifiedProject.code} · ${verifiedProject.title}`
                          : `Resolved project: ${verifiedProject.code} · ${verifiedProject.title}`}
                      </strong>
                      <small>
                        {verifiedProject.ref === projectRef
                          ? "Confirmed against /api/projects/qr lookup endpoint."
                          : "Opening resolved project details…"}
                      </small>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <footer className="cg-proj-modal-footer">
              <button
                type="button"
                className="cg-proj-btn cg-proj-btn-secondary"
                disabled={lookupBusy}
                onClick={onClose}
              >
                Close
              </button>
            </footer>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/* ==========================================================================
   2. PROJECT COVER IMAGE LIGHTBOX MODAL
   ========================================================================== */

export function ProjectImagePreviewModal({
  open,
  src,
  projectTitle,
  projectCode,
  canManageDocuments,
  onClose,
  onOpenDocuments,
}: {
  open: boolean;
  src: string | null;
  projectTitle: string;
  projectCode: string;
  canManageDocuments: boolean;
  onClose: () => void;
  onOpenDocuments: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setBroken(false);
  }, [src, open]);

  useEffect(() => {
    if (!open) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      releaseLock();
    };
  }, [open, onClose]);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="cg-proj-modal-backdrop"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.16 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="cg-pd-img-modal-title"
            className="cg-proj-modal-card cg-pd-modal-lg"
            initial={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }
            }
            animate={
              reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
          >
            <header className="cg-proj-modal-header">
              <div className="cg-proj-modal-title-group">
                <span className="cg-proj-modal-icon" aria-hidden="true">
                  <ImageIcon size={18} />
                </span>
                <div>
                  <h3 id="cg-pd-img-modal-title">Verified Project Cover</h3>
                  <p>
                    {projectCode} · {projectTitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="cg-proj-icon-close"
                onClick={onClose}
                aria-label="Close cover preview"
              >
                <X size={16} />
              </button>
            </header>

            <div className="cg-proj-modal-body">
              {src && !broken ? (
                <div className="cg-pd-lightbox-frame">
                  <img
                    src={src}
                    alt={`Verified cover for ${projectTitle}`}
                    onError={() => setBroken(true)}
                  />
                </div>
              ) : (
                <div className="cg-pd-empty-inline">
                  <AlertCircle size={22} aria-hidden="true" />
                  <span>
                    Verified cover preview is currently unavailable. Refresh
                    project documents to retry.
                  </span>
                  {src && broken && (
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-secondary cg-proj-btn-sm"
                      onClick={() => setBroken(false)}
                    >
                      <RefreshCw size={12} aria-hidden="true" />
                      <span>Retry Preview</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <footer className="cg-proj-modal-footer">
              {canManageDocuments && (
                <button
                  type="button"
                  className="cg-proj-btn cg-proj-btn-indigo"
                  onClick={() => {
                    onClose();
                    onOpenDocuments();
                  }}
                >
                  Manage Cover &amp; Documents
                </button>
              )}
              <button
                type="button"
                className="cg-proj-btn cg-proj-btn-secondary"
                onClick={onClose}
              >
                Close
              </button>
            </footer>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

/* ==========================================================================
   3. QUICK COMMENT MODAL (calls POST /api/projects/:ref/comments)
   ========================================================================== */

export function ProjectCommentModal({
  open,
  projectRef,
  projectCode,
  onClose,
  onSaved,
}: {
  open: boolean;
  projectRef: string;
  projectCode: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const commandRef = useRef<{ requestKey: string; body: string } | null>(null);
  const runningRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      setBody("");
      setError("");
      setUncertain(false);
      commandRef.current = null;
      return;
    }
    const releaseLock = acquireBodyScrollLock();
    const raf = requestAnimationFrame(() => textareaRef.current?.focus());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy && !uncertain) {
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
  }, [open, busy, uncertain, onClose]);

  const submitComment = async () => {
    if (runningRef.current || (!commandRef.current && !body.trim())) return;
    runningRef.current = true;
    setBusy(true);
    setError("");
    if (!commandRef.current) {
      commandRef.current = {
        requestKey: crypto.randomUUID(),
        body: body.trim(),
      };
    }
    try {
      const r = await fetch(`/api/projects/${projectRef}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(commandRef.current),
      });
      if (!r.ok) {
        if (r.status >= 500) {
          setUncertain(true);
          throw new Error("Result unconfirmed. Retry the same comment.");
        }
        commandRef.current = null;
        setUncertain(false);
        throw new Error("Comment not accepted. Check your access and text.");
      }
      commandRef.current = null;
      setUncertain(false);
      setBody("");
      onSaved();
      onClose();
    } catch (e) {
      if (commandRef.current) setUncertain(true);
      setError(e instanceof Error ? e.message : "Comment unavailable.");
    } finally {
      runningRef.current = false;
      setBusy(false);
    }
  };

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="cg-proj-modal-backdrop"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.16 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy && !uncertain) onClose();
          }}
        >
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="cg-pd-comment-modal-title"
            className="cg-proj-modal-card"
            initial={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }
            }
            animate={
              reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
          >
            <header className="cg-proj-modal-header">
              <div className="cg-proj-modal-title-group">
                <span className="cg-proj-modal-icon" aria-hidden="true">
                  <MessageSquarePlus size={18} />
                </span>
                <div>
                  <h3 id="cg-pd-comment-modal-title">Add Internal Comment</h3>
                  <p>Private staff note for {projectCode}</p>
                </div>
              </div>
              <button
                type="button"
                className="cg-proj-icon-close"
                disabled={busy || uncertain}
                onClick={onClose}
                aria-label="Close comment modal"
              >
                <X size={16} />
              </button>
            </header>

            <div className="cg-proj-modal-body">
              <label className="cg-proj-field">
                <span className="cg-proj-field-label">
                  Internal Note <span className="cg-proj-req-star">*</span>
                </span>
                <textarea
                  ref={textareaRef}
                  className="cg-proj-textarea"
                  rows={4}
                  maxLength={2000}
                  disabled={busy || uncertain}
                  value={body}
                  placeholder="Write an internal note for authorized project staff..."
                  onChange={(e) => setBody(e.target.value)}
                />
                <small className="cg-proj-field-hint">
                  {body.length}/2000 characters · Private internal record only
                </small>
              </label>

              {error && (
                <p className="cg-proj-field-error" role="alert">
                  {error}
                </p>
              )}
            </div>

            <footer className="cg-proj-modal-footer">
              <button
                type="button"
                className="cg-proj-btn cg-proj-btn-secondary"
                disabled={busy || uncertain}
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="button"
                className="cg-proj-btn cg-proj-btn-indigo"
                disabled={busy || (!uncertain && !body.trim())}
                onClick={() => void submitComment()}
              >
                {busy ? (
                  <>
                    <Loader2
                      size={14}
                      className="cg-proj-spin"
                      aria-hidden="true"
                    />
                    <span>Posting…</span>
                  </>
                ) : uncertain ? (
                  <span>Retry Original Comment</span>
                ) : (
                  <span>Post Comment</span>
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
