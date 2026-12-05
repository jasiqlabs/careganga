"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, BarChart3, ChevronRight } from "lucide-react";
import "./operations-summary.css";

export function OperationsSummaryHeader({
  sectionLabel = "Projects",
  backHref = "/admin/projects",
  backLabel = "Back to Projects",
}: {
  sectionLabel?: string;
  backHref?: string;
  backLabel?: string;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      className="cg-osum-header"
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="cg-osum-topbar">
        <nav className="cg-osum-breadcrumb" aria-label="Breadcrumb">
          <a href="/admin/dashboard" className="cg-osum-crumb-link">
            Dashboard
          </a>
          <ChevronRight
            size={13}
            className="cg-osum-crumb-sep"
            aria-hidden="true"
          />
          <a href={backHref} className="cg-osum-crumb-link">
            {sectionLabel}
          </a>
          <ChevronRight
            size={13}
            className="cg-osum-crumb-sep"
            aria-hidden="true"
          />
          <span className="cg-osum-crumb-current" aria-current="page">
            Operational Work Summary
          </span>
        </nav>

        <a className="cg-osum-back-btn" href={backHref}>
          <ArrowLeft size={14} aria-hidden="true" />
          <span>{backLabel}</span>
        </a>
      </div>

      <header className="cg-osum-hero">
        <span className="cg-osum-hero-icon" aria-hidden="true">
          <BarChart3 size={24} strokeWidth={2.1} />
        </span>
        <div className="cg-osum-hero-copy">
          <h1>Operational Work Summary</h1>
          <p>
            Monitor current projects, assignments, activities and field visits
            within your authorized scope.
          </p>
        </div>
      </header>
    </motion.div>
  );
}
