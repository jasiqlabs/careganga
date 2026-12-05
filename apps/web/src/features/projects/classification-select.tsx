"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Loader2, Plus, Tag, X } from "lucide-react";
import { acquireBodyScrollLock } from "./projects-types";

type Props = {
  kind: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  disabled?: boolean;
  filter?: boolean;
  existing?: string[];
  hideLegacyFilter?: boolean;
  modalEditor?: boolean;
  placeholder?: string;
  className?: string;
  onOptionAdded?: (addedLabel: string) => void;
  onOptionError?: (message: string) => void;
};

type Catalogue = { options: string[]; canAdd: boolean; maxLength: number };

const MODAL_META: Record<
  string,
  { heading: string; description: string; fieldLabel: string; placeholder: string }
> = {
  projectCategory: {
    heading: "Add New Project Category",
    description:
      "Create a reusable project category for Foundation initiatives. It will be saved and immediately selected.",
    fieldLabel: "Category Name",
    placeholder: "e.g., Maternal & Child Healthcare",
  },
  fundingSource: {
    heading: "Add New Funding Source",
    description:
      "Add a new funding source option for project classification and reporting. It will be immediately selected.",
    fieldLabel: "Funding Source Name",
    placeholder: "e.g., CSR Corporate Grant",
  },
  visitType: {
    heading: "Add New Visit Type",
    description:
      "Create a reusable visit type option for Foundation field visits. It will be saved and immediately selected.",
    fieldLabel: "Visit Type Name",
    placeholder: "e.g., Baseline Field Assessment",
  },
  assistanceType: {
    heading: "Add New Assistance Type",
    description:
      "Create a reusable assistance type for beneficiary support planning. It will be saved and immediately selected.",
    fieldLabel: "Assistance Type Name",
    placeholder: "e.g., Financial Aid, Medical Support, Food Ration Kit",
  },
  taskType: {
    heading: "Add New Task Type",
    description:
      "Create a reusable task type for Foundation project tasks. It will be saved and immediately selected.",
    fieldLabel: "Task Type Name",
    placeholder: "e.g., Community Health Screening",
  },
  activityCategory: {
    heading: "Add New Activity Category",
    description:
      "Create a reusable category for Foundation activities and field operations. It will be saved and immediately selected.",
    fieldLabel: "Category Name",
    placeholder: "e.g., Healthcare, Education, Environment",
  },
  activityType: {
    heading: "Add New Activity Type",
    description:
      "Create a reusable activity type for Foundation activities and events. It will be saved and immediately selected.",
    fieldLabel: "Activity Type Name",
    placeholder: "e.g., Medical Camp, Plantation Drive, Workshop",
  },
};

export function ClassificationSelect({
  kind,
  label,
  value,
  onChange,
  required = false,
  disabled = false,
  filter = false,
  existing = [],
  hideLegacyFilter = false,
  modalEditor = false,
  placeholder,
  className = "",
  onOptionAdded,
  onOptionError,
}: Props) {
  const id = useId();
  const reduceMotion = useReducedMotion();
  const [data, setData] = useState<Catalogue | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [epoch, setEpoch] = useState(0);
  const [legacy, setLegacy] = useState(false);
  const [portalMounted, setPortalMounted] = useState(false);

  const running = useRef(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const modalCardRef = useRef<HTMLElement | null>(null);

  const url =
    "/api/projects/classification-options/" + encodeURIComponent(kind);

  useEffect(() => {
    setPortalMounted(true);
  }, []);

  useEffect(() => {
    const c = new AbortController();
    setError("");
    void fetch(url, { cache: "no-store", signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw Error("Options unavailable. Retry.");
        const v = await r.json();
        if (!c.signal.aborted) setData(v);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    const refresh = (e: Event) => {
      if ((e as CustomEvent).detail === kind) setEpoch((x) => x + 1);
    };
    window.addEventListener("cg-option-added", refresh);
    return () => {
      c.abort();
      window.removeEventListener("cg-option-added", refresh);
    };
  }, [url, kind, epoch]);

  const closeModal = useCallback(() => {
    if (busy) return;
    setAdding(false);
    setName("");
    setModalError("");
    requestAnimationFrame(() => {
      if (triggerRef.current?.isConnected) {
        triggerRef.current.focus();
      }
    });
  }, [busy]);

  // Body scroll lock, initial focus, and Escape handling for modalEditor
  useEffect(() => {
    if (!modalEditor || !adding) return;
    const releaseLock = acquireBodyScrollLock();
    const timer = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (!busy) closeModal();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);

    return () => {
      cancelAnimationFrame(timer);
      window.removeEventListener("keydown", onKeyDown, true);
      releaseLock();
    };
  }, [modalEditor, adding, busy, closeModal]);

  async function save() {
    if (running.current || disabled || !data?.canAdd || name.trim().length < 2)
      return;
    running.current = true;
    setBusy(true);
    setError("");
    setModalError("");
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: name }),
        cache: "no-store",
      });
      if (!r.ok) {
        throw Error(
          r.status === 403
            ? "You do not have permission to add options."
            : r.status === 400
            ? "Check the option name (2 to 80 characters)."
            : "Addition not confirmed. Please retry."
        );
      }
      const v = (await r.json()) as { label: string };
      setData((d) =>
        d ? { ...d, options: Array.from(new Set([...d.options, v.label])) } : d
      );
      onChange(v.label);
      setAdding(false);
      setName("");
      setModalError("");
      window.dispatchEvent(new CustomEvent("cg-option-added", { detail: kind }));
      onOptionAdded?.(v.label);
      if (modalEditor) {
        requestAnimationFrame(() => {
          if (triggerRef.current?.isConnected) triggerRef.current.focus();
        });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Addition unavailable.";
      if (modalEditor) {
        setModalError(msg);
      } else {
        setError(msg);
      }
      onOptionError?.(msg);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  const values = Array.from(
    new Set(
      [...(data?.options ?? []), ...existing, ...(value ? [value] : [])].filter(
        Boolean
      )
    )
  );

  const meta = MODAL_META[kind] ?? {
    heading: `Add New ${label}`,
    description: `Create a new ${label.toLowerCase()} option. It will immediately become available and selected.`,
    fieldLabel: `${label} Name`,
    placeholder: `Enter ${label.toLowerCase()}`,
  };

  const defaultPlaceholder =
    placeholder ?? (filter ? "All" : required ? "Select…" : "Not set");

  return (
    <div className={`cg-classification ${className}`.trim()}>
      <label htmlFor={id}>
        {label}
        {required ? (
          modalEditor ? (
            <span className="cg-proj-req-star" aria-hidden="true">
              {" "}
              *
            </span>
          ) : (
            " *"
          )
        ) : (
          ""
        )}
      </label>

      <select
        id={id}
        required={required}
        disabled={disabled || busy}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setLegacy(false);
        }}
      >
        <option value="">{defaultPlaceholder}</option>
        {values.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>

      {filter && !hideLegacyFilter && (
        <>
          <button
            type="button"
            className="cg-classification-add"
            onClick={() => setLegacy((x) => !x)}
          >
            {legacy ? "Hide exact-value filter" : "Search existing value"}
          </button>
          {legacy && (
            <input
              aria-label={label + " exact existing value"}
              value={value}
              maxLength={data?.maxLength ?? 160}
              onChange={(e) => onChange(e.target.value)}
            />
          )}
        </>
      )}

      {!filter && data?.canAdd && (modalEditor || !adding) && (
        <button
          ref={triggerRef}
          type="button"
          className={
            modalEditor ? "cg-proj-add-another-btn" : "cg-classification-add"
          }
          disabled={disabled || busy}
          onClick={() => {
            setModalError("");
            setName("");
            setAdding(true);
          }}
        >
          {modalEditor ? (
            <>
              <Plus size={13} aria-hidden="true" />
              <span>Add Another</span>
            </>
          ) : (
            "+ Add Another"
          )}
        </button>
      )}

      {/* Legacy inline editor preserved for non-Projects modules */}
      {!modalEditor && adding && (
        <div className="cg-classification-editor">
          <label htmlFor={id + "-new"}>New option</label>
          <input
            id={id + "-new"}
            value={name}
            maxLength={data?.maxLength ?? 80}
            disabled={disabled || busy}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void save();
              }
            }}
          />
          <div>
            <button
              type="button"
              disabled={disabled || busy || name.trim().length < 2}
              onClick={() => void save()}
            >
              {busy ? "Saving…" : "Add option"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setAdding(false);
                setName("");
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Centered Modal Editor (Portaled above Drawer with Blurred Overlay) */}
      {modalEditor &&
        portalMounted &&
        typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {adding && (
              <motion.div
                className="cg-proj-modal-backdrop"
                data-cg-proj-submodal="true"
                role="presentation"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.16 }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.target === e.currentTarget && !busy) {
                    closeModal();
                  }
                }}
              >
                <motion.section
                  ref={modalCardRef}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={id + "-modal-title"}
                  aria-describedby={id + "-modal-desc"}
                  className="cg-proj-modal-card"
                  initial={
                    reduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.95, y: 10 }
                  }
                  animate={
                    reduceMotion
                      ? { opacity: 1 }
                      : { opacity: 1, scale: 1, y: 0 }
                  }
                  exit={
                    reduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.96, y: 8 }
                  }
                  transition={{
                    duration: reduceMotion ? 0 : 0.18,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === "Tab") {
                      const focusables = Array.from(
                        e.currentTarget.querySelectorAll<HTMLElement>(
                          "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])"
                        )
                      );
                      if (!focusables.length) return;
                      const first = focusables[0];
                      const last = focusables[focusables.length - 1];
                      if (e.shiftKey && document.activeElement === first) {
                        e.preventDefault();
                        last.focus();
                      } else if (
                        !e.shiftKey &&
                        document.activeElement === last
                      ) {
                        e.preventDefault();
                        first.focus();
                      }
                    }
                  }}
                >
                  <header className="cg-proj-modal-header">
                    <div className="cg-proj-modal-title-group">
                      <span className="cg-proj-modal-icon" aria-hidden="true">
                        <Tag size={17} />
                      </span>
                      <div>
                        <h3 id={id + "-modal-title"}>{meta.heading}</h3>
                        <p id={id + "-modal-desc"}>{meta.description}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="cg-proj-icon-close"
                      disabled={busy}
                      onClick={closeModal}
                      aria-label="Close modal"
                    >
                      <X size={16} />
                    </button>
                  </header>

                  <div className="cg-proj-modal-body">
                    <label htmlFor={id + "-modal-input"} className="cg-proj-field-label">
                      {meta.fieldLabel} <span className="cg-proj-req-star">*</span>
                    </label>
                    <input
                      ref={inputRef}
                      id={id + "-modal-input"}
                      type="text"
                      className="cg-proj-input"
                      value={name}
                      maxLength={data?.maxLength ?? 80}
                      placeholder={meta.placeholder}
                      disabled={disabled || busy}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (modalError) setModalError("");
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.stopPropagation();
                          void save();
                        }
                      }}
                    />
                    <small className="cg-proj-field-hint">
                      Minimum 2 characters, up to {data?.maxLength ?? 80} characters.
                    </small>
                    {modalError && (
                      <p className="cg-proj-field-error" role="alert">
                        {modalError}
                      </p>
                    )}
                  </div>

                  <footer className="cg-proj-modal-footer">
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-secondary"
                      disabled={busy}
                      onClick={closeModal}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="cg-proj-btn cg-proj-btn-primary"
                      disabled={disabled || busy || name.trim().length < 2}
                      onClick={(e) => {
                        e.stopPropagation();
                        void save();
                      }}
                    >
                      {busy ? (
                        <>
                          <Loader2
                            size={14}
                            className="cg-proj-spin"
                            aria-hidden="true"
                          />
                          <span>Saving…</span>
                        </>
                      ) : (
                        <span>Save</span>
                      )}
                    </button>
                  </footer>
                </motion.section>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {error && (
        <small role="alert" className="cg-proj-field-error">
          {error}{" "}
          <button
            type="button"
            className="cg-proj-retry-link"
            disabled={busy}
            onClick={() => setEpoch((x) => x + 1)}
          >
            Reload
          </button>
        </small>
      )}
      {!data && !error && (
        <small className="cg-proj-field-hint">Loading options…</small>
      )}
    </div>
  );
}
