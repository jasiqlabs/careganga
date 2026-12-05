"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import type { ProjectToastItem } from "./projects-types";

export function ProjectsToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ProjectToastItem[];
  onDismiss: (id: string) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="cg-proj-toast-stack"
      aria-live="polite"
      aria-label="Project notifications"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const isSuccess = toast.type === "SUCCESS";
          const isError = toast.type === "ERROR";
          const duration = toast.durationMs ?? (isError ? 5500 : 4000);

          return (
            <motion.div
              key={toast.id}
              layout
              role={isError ? "alert" : "status"}
              aria-atomic="true"
              className={`cg-proj-toast-card is-${toast.type.toLowerCase()}`}
              initial={
                reduceMotion ? { opacity: 0 } : { opacity: 0, x: 24, scale: 0.97 }
              }
              animate={
                reduceMotion ? { opacity: 1 } : { opacity: 1, x: 0, scale: 1 }
              }
              exit={
                reduceMotion ? { opacity: 0 } : { opacity: 0, x: 24, scale: 0.97 }
              }
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="cg-proj-toast-icon" aria-hidden="true">
                {isSuccess ? (
                  <CheckCircle2 size={18} />
                ) : isError ? (
                  <AlertCircle size={18} />
                ) : (
                  <Info size={18} />
                )}
              </div>

              <div className="cg-proj-toast-content">
                <strong className="cg-proj-toast-title">{toast.title}</strong>
                <p className="cg-proj-toast-message">{toast.message}</p>
              </div>

              <button
                type="button"
                className="cg-proj-toast-close"
                onClick={() => onDismiss(toast.id)}
                aria-label="Dismiss notification"
              >
                <X size={15} />
              </button>

              <motion.div
                className="cg-proj-toast-progress"
                aria-hidden="true"
                initial={{ scaleX: 1 }}
                animate={reduceMotion ? { scaleX: 1 } : { scaleX: 0 }}
                transition={{ duration: duration / 1000, ease: "linear" }}
                style={{ transformOrigin: "left center" }}
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>,
    document.body
  );
}
