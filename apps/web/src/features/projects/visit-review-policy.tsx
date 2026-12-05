"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  GitPullRequest,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import "./visit-review-policy.css";

type Policy = { preliminary: boolean; version: number };

export function VisitReviewPolicy({
  dedicated = false,
}: {
  dedicated?: boolean;
} = {}) {
  const [open, setOpen] = useState(dedicated);
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [preliminary, setPreliminary] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [uncertain, setUncertain] = useState(false);

  const running = useRef(false);
  const key = useRef<string | null>(null);
  const reduceMotion = useReducedMotion();
  const passwordInputId = useId();
  const passwordHintId = useId();

  async function load() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/field-visit-review/policy", {
        cache: "no-store",
      });
      const v = await r.json();
      if (!r.ok) throw Error(v.message || "Review settings unavailable.");
      setPolicy(v);
      setPreliminary(v.preliminary);
    } catch (e) {
      setPolicy(null);
      setError(
        e instanceof Error ? e.message : "Review settings unavailable."
      );
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (open) void load();
  }, [open]);

  async function save() {
    if (
      running.current ||
      password.length < 8 ||
      !policy ||
      (!uncertain && policy.preliminary === preliminary)
    ) {
      return;
    }
    running.current = true;
    setBusy(true);
    setSaving(true);
    setError("");
    setNotice("");
    const requestKey = key.current ?? crypto.randomUUID();
    key.current = requestKey;
    try {
      const r = await fetch("/api/field-visit-review/policy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestKey,
          preliminary,
          currentPassword: password,
          expectedVersion: policy.version,
        }),
        cache: "no-store",
      });
      const v = await r.json().catch(() => null);
      if (!r.ok || !v) {
        if (r.status < 500 && r.status !== 408 && r.status !== 429) {
          key.current = null;
          setUncertain(false);
          if (r.status === 409) {
            await load();
            throw Error(
              "Review settings changed. Check the current settings and save again."
            );
          }
        } else {
          setUncertain(true);
        }
        throw Error(
          v?.message ?? "Save not confirmed. Retry the original change."
        );
      }
      key.current = null;
      setUncertain(false);
      setPolicy({ preliminary, version: v.version });
      setNotice(
        "Saved. Already submitted visits keep their original review route."
      );
    } catch (e) {
      if (key.current) setUncertain(true);
      setError(e instanceof Error ? e.message : "Save not confirmed.");
    } finally {
      setPassword("");
      setPasswordTouched(false);
      setShowPassword(false);
      setSaving(false);
      setBusy(false);
      running.current = false;
    }
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void save();
  };

  const optionDisabled = busy || uncertain;
  const hasUnsavedRouteChange =
    policy !== null && policy.preliminary !== preliminary;
  const saveDisabled =
    busy ||
    password.length < 8 ||
    (!uncertain && policy !== null && policy.preliminary === preliminary);
  const passwordTooShort =
    passwordTouched && password.length > 0 && password.length < 8;

  const HeadingTag = dedicated ? "h2" : "h3";

  return (
    <motion.section
      className="cg-vas-section"
      aria-label="Review route settings"
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reduceMotion ? 0 : 0.28,
        ease: [0.16, 1, 0.3, 1],
      }}
    >
      {!dedicated && (
        <button
          type="button"
          className="cg-vas-inline-toggle"
          aria-expanded={open}
          disabled={busy || uncertain}
          onClick={() => setOpen((x) => !x)}
        >
          {open ? "Hide review settings" : "Review settings"}
        </button>
      )}

      {open && (
        <div className="cg-vas-card">
          <div className="cg-vas-card-header">
            <div className="cg-vas-card-heading">
              <span className="cg-vas-card-heading-icon" aria-hidden="true">
                <ShieldCheck size={17} />
              </span>
              <HeadingTag>Review route for new visits</HeadingTag>
            </div>

            {policy && (
              <span
                className={
                  hasUnsavedRouteChange
                    ? "cg-vas-dirty-pill"
                    : "cg-vas-synced-pill"
                }
              >
                {!hasUnsavedRouteChange && (
                  <span className="cg-vas-synced-dot" aria-hidden="true" />
                )}
                <span>
                  {hasUnsavedRouteChange ? "Unsaved selection" : "Active route"}
                </span>
              </span>
            )}
          </div>

          <div className="cg-vas-card-body">
            {busy && !policy && (
              <div className="cg-vas-loading-wrap" aria-busy="true">
                <p className="cg-vas-loading-status" role="status">
                  <Loader2
                    size={15}
                    className="cg-vas-spin"
                    aria-hidden="true"
                  />
                  <span>Loading settings…</span>
                </p>
                <div
                  className="cg-vas-skeleton cg-vas-skeleton-option"
                  aria-hidden="true"
                />
                <div
                  className="cg-vas-skeleton cg-vas-skeleton-option"
                  aria-hidden="true"
                />
                <div
                  className="cg-vas-skeleton cg-vas-skeleton-info"
                  aria-hidden="true"
                />
                <div
                  className="cg-vas-skeleton cg-vas-skeleton-input"
                  aria-hidden="true"
                />
                <div
                  className="cg-vas-skeleton cg-vas-skeleton-btn"
                  aria-hidden="true"
                />
              </div>
            )}

            {policy && (
              <form
                className="cg-vas-form"
                onSubmit={handleSubmit}
                noValidate
              >
                <fieldset
                  className="cg-vas-options-group"
                  aria-label="Review route for new visits"
                >
                  <motion.label
                    className={`cg-vas-option${
                      !preliminary ? " is-selected" : ""
                    }${optionDisabled ? " is-disabled" : ""}`}
                    whileHover={
                      optionDisabled || reduceMotion ? undefined : { y: -1 }
                    }
                    whileTap={
                      optionDisabled || reduceMotion
                        ? undefined
                        : { scale: 0.996 }
                    }
                    transition={{ duration: 0.14 }}
                  >
                    <input
                      type="radio"
                      className="cg-vas-radio"
                      name="cg05-review-route"
                      checked={!preliminary}
                      onChange={() => setPreliminary(false)}
                      disabled={optionDisabled}
                    />
                    <span className="cg-vas-option-icon" aria-hidden="true">
                      <ShieldCheck size={18} />
                    </span>
                    <span className="cg-vas-option-content">
                      <span className="cg-vas-option-title-row">
                        <span className="cg-vas-option-title">
                          Final Foundation approval
                        </span>
                        <span className="cg-vas-option-badges">
                          <span className="cg-vas-step-badge">1-step route</span>
                          {!policy.preliminary && (
                            <span className="cg-vas-active-badge">
                              <Check size={11} aria-hidden="true" />
                              <span>Current</span>
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="cg-vas-option-desc">
                        Newly submitted field visits go directly to an authorized
                        Foundation Super Admin for final approval.
                      </span>
                    </span>
                  </motion.label>

                  <motion.label
                    className={`cg-vas-option${
                      preliminary ? " is-selected" : ""
                    }${optionDisabled ? " is-disabled" : ""}`}
                    whileHover={
                      optionDisabled || reduceMotion ? undefined : { y: -1 }
                    }
                    whileTap={
                      optionDisabled || reduceMotion
                        ? undefined
                        : { scale: 0.996 }
                    }
                    transition={{ duration: 0.14 }}
                  >
                    <input
                      type="radio"
                      className="cg-vas-radio"
                      name="cg05-review-route"
                      checked={preliminary}
                      onChange={() => setPreliminary(true)}
                      disabled={optionDisabled}
                    />
                    <span className="cg-vas-option-icon" aria-hidden="true">
                      <GitPullRequest size={18} />
                    </span>
                    <span className="cg-vas-option-content">
                      <span className="cg-vas-option-title-row">
                        <span className="cg-vas-option-title">
                          Coordinator review, then final Foundation approval
                        </span>
                        <span className="cg-vas-option-badges">
                          <span className="cg-vas-step-badge">2-step route</span>
                          {policy.preliminary && (
                            <span className="cg-vas-active-badge">
                              <Check size={11} aria-hidden="true" />
                              <span>Current</span>
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="cg-vas-option-desc">
                        An authorized branch coordinator performs an initial
                        review before routing to a different Foundation Super
                        Admin.
                      </span>
                    </span>
                  </motion.label>
                </fieldset>

                <div
                  className="cg-vas-info-box"
                  role="note"
                  aria-label="Approval route requirements"
                >
                  <span className="cg-vas-info-icon" aria-hidden="true">
                    <Info size={16} />
                  </span>
                  <div className="cg-vas-info-copy">
                    <span className="cg-vas-info-title">
                      Reviewer &amp; scope requirements
                    </span>
                    <p className="cg-vas-info-text">
                      The coordinator must have current visit management access
                      for the actual branch. The final reviewer must be a
                      different authorized Foundation Super Admin. Existing
                      cases are unchanged.
                    </p>
                  </div>
                </div>

                <div className="cg-vas-security-section">
                  <div className="cg-vas-field-group">
                    <div className="cg-vas-label-row">
                      <label
                        htmlFor={passwordInputId}
                        className="cg-vas-field-label"
                      >
                        Current password
                      </label>
                      <span className="cg-vas-required-tag">
                        Required to authorize changes
                      </span>
                    </div>

                    <div className="cg-vas-password-wrap">
                      <Lock
                        size={16}
                        className="cg-vas-password-lead-icon"
                        aria-hidden="true"
                      />
                      <input
                        id={passwordInputId}
                        type={showPassword ? "text" : "password"}
                        className={`cg-vas-password-input${
                          passwordTooShort ? " is-invalid" : ""
                        }`}
                        autoComplete="current-password"
                        placeholder="Enter your current password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onBlur={() => setPasswordTouched(true)}
                        disabled={busy}
                        aria-invalid={passwordTooShort}
                        aria-describedby={passwordHintId}
                      />
                      <button
                        type="button"
                        className="cg-vas-password-toggle"
                        onClick={() => setShowPassword((prev) => !prev)}
                        disabled={busy}
                        aria-label={
                          showPassword
                            ? "Hide current password"
                            : "Show current password"
                        }
                        aria-pressed={showPassword}
                        title={
                          showPassword ? "Hide password" : "Show password"
                        }
                      >
                        {showPassword ? (
                          <EyeOff size={16} aria-hidden="true" />
                        ) : (
                          <Eye size={16} aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    <p
                      id={passwordHintId}
                      className={`cg-vas-field-hint${
                        passwordTooShort ? " is-error" : ""
                      }`}
                    >
                      {passwordTooShort
                        ? "Password must be at least 8 characters to confirm this change."
                        : password.length > 0 && password.length < 8
                        ? "Enter at least 8 characters to confirm this change."
                        : "Enter your current Foundation password (minimum 8 characters) to save settings."}
                    </p>
                  </div>
                </div>

                <AnimatePresence initial={false}>
                  {error && (
                    <motion.div
                      key="vas-error"
                      role="alert"
                      className={`cg-vas-feedback-banner ${
                        uncertain ? "is-warning" : "is-error"
                      }`}
                      initial={
                        reduceMotion ? false : { opacity: 0, y: -4 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                      transition={{ duration: reduceMotion ? 0 : 0.18 }}
                    >
                      {uncertain ? (
                        <AlertTriangle size={17} aria-hidden="true" />
                      ) : (
                        <AlertCircle size={17} aria-hidden="true" />
                      )}
                      <span>{error}</span>
                    </motion.div>
                  )}

                  {notice && (
                    <motion.div
                      key="vas-notice"
                      role="status"
                      className="cg-vas-feedback-banner is-success"
                      initial={
                        reduceMotion ? false : { opacity: 0, y: -4 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                      transition={{ duration: reduceMotion ? 0 : 0.18 }}
                    >
                      <CheckCircle2 size={17} aria-hidden="true" />
                      <span>{notice}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="cg-vas-actions">
                  <motion.button
                    type="submit"
                    className={`cg-vas-save-btn${saving ? " is-busy" : ""}`}
                    disabled={saveDisabled}
                    aria-busy={saving}
                    whileHover={
                      saveDisabled || reduceMotion ? undefined : { y: -1 }
                    }
                    whileTap={
                      saveDisabled || reduceMotion
                        ? undefined
                        : { scale: 0.985 }
                    }
                    transition={{ duration: 0.14 }}
                  >
                    {saving ? (
                      <Loader2
                        size={16}
                        className="cg-vas-spin"
                        aria-hidden="true"
                      />
                    ) : uncertain ? (
                      <RotateCcw size={16} aria-hidden="true" />
                    ) : (
                      <ShieldCheck size={16} aria-hidden="true" />
                    )}
                    <span>
                      {saving
                        ? uncertain
                          ? "Retrying original change…"
                          : "Saving review settings…"
                        : uncertain
                        ? "Retry original change"
                        : "Save review settings"}
                    </span>
                  </motion.button>
                </div>
              </form>
            )}

            {!policy && !busy && (
              <>
                <AnimatePresence initial={false}>
                  {error && (
                    <motion.div
                      key="vas-load-error"
                      role="alert"
                      className="cg-vas-feedback-banner is-error"
                      initial={
                        reduceMotion ? false : { opacity: 0, y: -4 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                      transition={{ duration: reduceMotion ? 0 : 0.18 }}
                    >
                      <AlertCircle size={17} aria-hidden="true" />
                      <span>{error}</span>
                    </motion.div>
                  )}
                </AnimatePresence>
                <div className="cg-vas-actions">
                  <button
                    type="button"
                    className="cg-vas-retry-btn"
                    onClick={() => void load()}
                  >
                    <RefreshCw size={15} aria-hidden="true" />
                    <span>Retry loading settings</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </motion.section>
  );
}
