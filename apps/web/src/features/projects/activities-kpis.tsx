"use client";

import { useEffect, useRef, useState } from "react";
import { animate, motion, useReducedMotion } from "framer-motion";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Hourglass,
  XCircle,
} from "lucide-react";
import type { CG05ActivityList } from "@careganga/api-contracts";
import { ActivitiesKpisSkeleton } from "./activities-skeletons";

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

const KPI_CONFIG = [
  {
    key: "total" as const,
    label: "Total Activities",
    color: "#5035EF",
    icon: ClipboardList,
  },
  {
    key: "completed" as const,
    label: "Completed Activities",
    color: "#16A34A",
    icon: CheckCircle2,
  },
  {
    key: "ongoing" as const,
    label: "Ongoing Activities",
    color: "#EA580C",
    icon: Hourglass,
  },
  {
    key: "upcoming" as const,
    label: "Upcoming Activities",
    color: "#DC2626",
    icon: CalendarClock,
  },
  {
    key: "cancelled" as const,
    label: "Cancelled Activities",
    color: "#1E53DC",
    icon: XCircle,
  },
];

export function ActivitiesKpiGrid({
  counts,
  loading,
}: {
  counts: CG05ActivityList["counts"] | null;
  loading: boolean;
}) {
  const reduceMotion = useReducedMotion();

  if (loading && !counts) {
    return <ActivitiesKpisSkeleton />;
  }

  const total = counts?.total ?? 0;

  return (
    <section
      className="cg-act-kpi-grid"
      aria-label="Activity summary metrics"
    >
      {KPI_CONFIG.map((item, idx) => {
        const Icon = item.icon;
        const val = counts ? counts[item.key] : null;
        const pct =
          counts && total > 0 && val !== null
            ? Math.round((val / total) * 100)
            : 0;
        const subtext = !counts
          ? "Awaiting current source"
          : item.key === "total"
          ? `${counts.mine.toLocaleString("en-IN")} assigned to me`
          : `${pct}% of total`;

        return (
          <motion.article
            key={item.key}
            className="cg-act-kpi-card"
            style={{ "--kpi-accent": item.color } as React.CSSProperties}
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
              className="cg-act-kpi-icon"
              style={{ backgroundColor: item.color }}
              aria-hidden="true"
            >
              <Icon size={18} strokeWidth={2.1} />
            </div>
            <div className="cg-act-kpi-meta">
              <span className="cg-act-kpi-label" title={item.label}>
                {item.label}
              </span>
              <strong className="cg-act-kpi-value">
                {val !== null ? <AnimatedCount value={val} /> : "—"}
              </strong>
              <span className="cg-act-kpi-sub" title={subtext}>
                {subtext}
              </span>
            </div>
          </motion.article>
        );
      })}
    </section>
  );
}
