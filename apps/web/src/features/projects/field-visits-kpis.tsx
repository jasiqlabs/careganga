"use client";

import { useEffect, useRef, useState } from "react";
import { animate, motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  PlayCircle,
  XCircle,
} from "lucide-react";
import type { CG05VisitList, CG05VisitStatus } from "@careganga/api-contracts";

function AnimatedCount({ value }: { value: number }) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    if (reduceMotion) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }
    const startVal = prevRef.current;
    prevRef.current = value;
    const controls = animate(startVal, value, {
      duration: 0.5,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value, reduceMotion]);

  return <>{display.toLocaleString("en-IN")}</>;
}

const VISIT_KPI_DEFS = [
  {
    id: "total",
    label: "Total Field Visits",
    status: null as CG05VisitStatus | null,
    color: "#5035EF",
    icon: MapPin,
  },
  {
    id: "completed",
    label: "Completed Visits",
    status: "COMPLETED" as CG05VisitStatus,
    color: "#16A34A",
    icon: CheckCircle2,
  },
  {
    id: "pending",
    label: "Pending Approval",
    status: "PENDING_APPROVAL" as CG05VisitStatus,
    color: "#F59E0B",
    icon: Clock,
  },
  {
    id: "rejected",
    label: "Rejected Visits",
    status: "REJECTED" as CG05VisitStatus,
    color: "#DC2626",
    icon: XCircle,
  },
  {
    id: "in_progress",
    label: "In Progress",
    status: "IN_PROGRESS" as CG05VisitStatus,
    color: "#2563EB",
    icon: PlayCircle,
  },
  {
    id: "live",
    label: "Live Field Visits",
    status: "IN_PROGRESS" as CG05VisitStatus,
    color: "#059669",
    icon: Navigation,
  },
] as const;

export function FieldVisitsKpisSkeleton() {
  return (
    <section
      className="cg-fv-kpi-grid"
      aria-label="Loading field visit metrics"
      aria-busy="true"
    >
      {Array.from({ length: 6 }).map((_, idx) => (
        <div className="cg-fv-kpi-card" key={idx}>
          <div
            className="cg-fv-skeleton"
            style={{ width: 38, height: 38, borderRadius: "50%", flexShrink: 0 }}
          />
          <div className="cg-fv-kpi-meta" style={{ gap: 6 }}>
            <div className="cg-fv-skeleton" style={{ width: "75%", height: 11 }} />
            <div className="cg-fv-skeleton" style={{ width: "42%", height: 22 }} />
            <div className="cg-fv-skeleton" style={{ width: "62%", height: 10 }} />
          </div>
        </div>
      ))}
    </section>
  );
}

export function FieldVisitsKpiGrid({
  data,
  loading,
}: {
  data: CG05VisitList | null;
  loading: boolean;
}) {
  const reduceMotion = useReducedMotion();

  if (loading && !data) {
    return <FieldVisitsKpisSkeleton />;
  }

  const total = data?.total ?? 0;
  const countOf = (status: CG05VisitStatus) =>
    data?.counts.find((x) => x.status === status)?.count ?? 0;

  return (
    <section className="cg-fv-kpi-grid" aria-label="Field visit summary metrics">
      {VISIT_KPI_DEFS.map((item, idx) => {
        const Icon = item.icon;
        const val = data
          ? item.status === null
            ? data.total
            : countOf(item.status)
          : null;

        const pct =
          data && total > 0 && val !== null
            ? Math.round((val / total) * 100)
            : 0;

        const subtext = !data
          ? "Metrics unavailable"
          : item.id === "total"
          ? "Current permitted visits"
          : item.id === "live"
          ? "Checked in, not checked out"
          : `${pct}% of all visits`;

        return (
          <motion.article
            key={item.id}
            className="cg-fv-kpi-card"
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: reduceMotion ? 0 : 0.25,
              delay: reduceMotion ? 0 : idx * 0.035,
              ease: [0.22, 1, 0.36, 1],
            }}
            whileHover={reduceMotion ? undefined : { y: -2 }}
          >
            <div
              className="cg-fv-kpi-icon"
              style={{ backgroundColor: item.color }}
              aria-hidden="true"
            >
              <Icon size={18} strokeWidth={2.1} />
            </div>
            <div className="cg-fv-kpi-meta">
              <span className="cg-fv-kpi-label" title={item.label}>
                {item.label}
              </span>
              <strong className="cg-fv-kpi-value">
                {val !== null ? <AnimatedCount value={val} /> : "—"}
              </strong>
              <span className="cg-fv-kpi-sub" title={subtext}>
                {subtext}
              </span>
            </div>
          </motion.article>
        );
      })}
    </section>
  );
}
