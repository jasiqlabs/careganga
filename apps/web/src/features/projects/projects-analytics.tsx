"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { animate, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  FolderKanban,
  PauseCircle,
  Wallet,
  XCircle,
  BarChart3,
  Clock,
  ExternalLink,
} from "lucide-react";
import type { CG05ProjectFinance, CG05ProjectList } from "@careganga/api-contracts";
import {
  formatMoney,
  formatMoneyCompact,
  formatRelativeTime,
  niceLabel,
  STATUS_META,
} from "./projects-types";

function AnimatedNumber({ value }: { value: number }) {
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
      duration: 0.55,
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
    label: "Total Projects",
    icon: FolderKanban,
    color: "#1E53DC",
    softBg: "#EFF6FF",
    accentBorder: "#BFDBFE",
  },
  {
    key: "active" as const,
    label: "Active Projects",
    icon: CheckCircle2,
    color: "#16A34A",
    softBg: "#ECFDF5",
    accentBorder: "#A7F3D0",
  },
  {
    key: "hold" as const,
    label: "On Hold Projects",
    icon: PauseCircle,
    color: "#D97706",
    softBg: "#FFFBEB",
    accentBorder: "#FDE68A",
  },
  {
    key: "completed" as const,
    label: "Completed Projects",
    icon: CheckSquare,
    color: "#6D28D9",
    softBg: "#F5F3FF",
    accentBorder: "#DDD6FE",
  },
  {
    key: "cancelled" as const,
    label: "Cancelled Projects",
    icon: XCircle,
    color: "#DC2626",
    softBg: "#FEF2F2",
    accentBorder: "#FECACA",
  },
];

export function ProjectsKpiGrid({
  counts,
  loading,
}: {
  counts: CG05ProjectList["counts"] | null;
  loading: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const total = counts?.total ?? 0;

  return (
    <section className="cg-proj-kpi-grid" aria-label="Project summary metrics">
      {KPI_CONFIG.map((item, idx) => {
        const Icon = item.icon;
        const val = counts ? counts[item.key] : null;
        const subtext = !counts
          ? loading
            ? "Loading metrics..."
            : "Metrics unavailable"
          : item.key === "total"
          ? `${counts.planned.toLocaleString("en-IN")} draft or upcoming`
          : `${total > 0 ? Math.round(((val ?? 0) / total) * 100) : 0}% of total`;

        return (
          <motion.article
            key={item.key}
            className="cg-proj-kpi-card"
            style={
              {
                "--kpi-accent": item.color,
                "--kpi-soft": item.softBg,
              } as React.CSSProperties
            }
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.28,
              delay: reduceMotion ? 0 : idx * 0.04,
              ease: [0.22, 1, 0.36, 1],
            }}
            whileHover={reduceMotion ? undefined : { y: -2 }}
          >
            <div
              className="cg-proj-kpi-icon"
              style={{ backgroundColor: item.color }}
              aria-hidden="true"
            >
              <Icon size={19} strokeWidth={2.1} />
            </div>
            <div className="cg-proj-kpi-meta">
              <span className="cg-proj-kpi-label">{item.label}</span>
              <strong className="cg-proj-kpi-value">
                {val !== null ? <AnimatedNumber value={val} /> : "—"}
              </strong>
              <span className="cg-proj-kpi-sub" style={{ color: item.key === "total" ? "#64748B" : item.color }}>
                {subtext}
              </span>
            </div>
          </motion.article>
        );
      })}
    </section>
  );
}

type DonutSegment = {
  key: string;
  label: string;
  count: number;
  color: string;
};

export function ProjectOverviewDonut({
  counts,
}: {
  counts: CG05ProjectList["counts"] | null;
}) {
  const reduceMotion = useReducedMotion();
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const total = counts?.total ?? 0;

  const segments: DonutSegment[] = useMemo(() => {
    if (!counts) return [];
    return [
      { key: "active", label: "Active", count: counts.active, color: "#16A34A" },
      { key: "hold", label: "On Hold", count: counts.hold, color: "#D97706" },
      { key: "completed", label: "Completed", count: counts.completed, color: "#6D28D9" },
      { key: "cancelled", label: "Cancelled", count: counts.cancelled, color: "#DC2626" },
      { key: "planned", label: "Draft / Upcoming", count: counts.planned, color: "#94A3B8" },
    ];
  }, [counts]);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  const arcs = useMemo(() => {
    if (total <= 0) return [];
    let cumulative = 0;
    return segments
      .filter((s) => s.count > 0)
      .map((s) => {
        const fraction = s.count / total;
        const length = fraction * circumference;
        const startAngle = -90 + cumulative * 360;
        cumulative += fraction;
        return {
          ...s,
          fraction,
          length,
          startAngle,
          percent: Math.round(fraction * 100),
        };
      });
  }, [segments, total, circumference]);

  const focusedArc = hoveredKey
    ? arcs.find((a) => a.key === hoveredKey) ?? null
    : null;

  return (
    <motion.section
      className="cg-proj-card cg-proj-aside-card"
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: reduceMotion ? 0 : 0.06 }}
    >
      <div className="cg-proj-aside-header">
        <h3>Project Overview</h3>
        {counts && total > 0 && (
          <span className="cg-proj-aside-pill">{total} total</span>
        )}
      </div>

      {!counts ? (
        <div className="cg-proj-aside-empty">
          <AlertCircle size={18} />
          <span>Overview data unavailable</span>
        </div>
      ) : (
        <div className="cg-proj-overview-layout">
          <div className="cg-proj-donut-box">
            <svg
              viewBox="0 0 120 120"
              className="cg-proj-donut-svg"
              role="img"
              aria-label={`Project overview donut chart showing ${total} total projects`}
            >
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="#EEF2F6"
                strokeWidth="15"
              />
              {total > 0 &&
                arcs.map((arc, i) => {
                  const isDimmed = hoveredKey !== null && hoveredKey !== arc.key;
                  const strokeWidth = hoveredKey === arc.key ? 17 : 15;
                  return (
                    <motion.circle
                      key={`${arc.key}-${total}`}
                      cx="60"
                      cy="60"
                      r={radius}
                      fill="none"
                      stroke={arc.color}
                      strokeWidth={strokeWidth}
                      strokeLinecap="butt"
                      transform={`rotate(${arc.startAngle} 60 60)`}
                      style={{
                        opacity: isDimmed ? 0.35 : 1,
                        cursor: "pointer",
                        transition: "opacity 0.16s ease, stroke-width 0.16s ease",
                      }}
                      initial={
                        reduceMotion
                          ? { strokeDasharray: `${arc.length} ${circumference}` }
                          : { strokeDasharray: `0 ${circumference}` }
                      }
                      animate={{
                        strokeDasharray: `${arc.length} ${circumference}`,
                      }}
                      transition={{
                        duration: reduceMotion ? 0 : 0.6,
                        delay: reduceMotion ? 0 : i * 0.07,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      onMouseEnter={() => setHoveredKey(arc.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                    >
                      <title>{`${arc.label}: ${arc.count} (${arc.percent}%)`}</title>
                    </motion.circle>
                  );
                })}
            </svg>
            <div className="cg-proj-donut-center">
              <strong className="cg-proj-donut-total">
                {focusedArc ? (
                  focusedArc.count.toLocaleString("en-IN")
                ) : (
                  <AnimatedNumber value={total} />
                )}
              </strong>
              <span className="cg-proj-donut-caption">
                {focusedArc ? focusedArc.label : "Total Projects"}
              </span>
            </div>
          </div>

          <ul className="cg-proj-donut-legend" aria-label="Project status breakdown">
            {segments.map((seg) => {
              const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
              const active = hoveredKey === seg.key;
              return (
                <li
                  key={seg.key}
                  className={`cg-proj-legend-item ${active ? "is-highlighted" : ""}`}
                  onMouseEnter={() => seg.count > 0 && setHoveredKey(seg.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                >
                  <span className="cg-proj-legend-label">
                    <span
                      className="cg-proj-legend-dot"
                      style={{ backgroundColor: seg.color }}
                      aria-hidden="true"
                    />
                    <span>{seg.label}</span>
                  </span>
                  <span className="cg-proj-legend-val">
                    <strong>{seg.count}</strong>
                    {total > 0 && <small>({pct}%)</small>}
                  </span>
                </li>
              );
            })}
          </ul>
          {total === 0 && (
            <p className="cg-proj-aside-note" style={{ textAlign: "center", marginTop: 4 }}>
              No projects found in your current scope or filters.
            </p>
          )}
        </div>
      )}
    </motion.section>
  );
}

export function ProjectsBudgetOverview({
  plannedBudgetMinor,
  finance,
}: {
  plannedBudgetMinor: string | null | undefined;
  finance: CG05ProjectFinance | undefined;
}) {
  const reduceMotion = useReducedMotion();

  const linkedApproved = Boolean(
    finance && finance.status === "LINKED" && finance.approved
  );

  const metrics = useMemo(() => {
    if (!linkedApproved || !finance) return null;
    try {
      const ceiling = BigInt(finance.ceilingMinor ?? "0");
      const allocated = BigInt(finance.allocatedMinor ?? "0");
      const utilized = BigInt(finance.utilizedMinor ?? "0");
      const remaining = ceiling > utilized ? ceiling - utilized : 0n;
      const utilizedPct =
        ceiling > 0n ? Math.min(100, Number((utilized * 100n) / ceiling)) : 0;
      const remainingPct =
        ceiling > 0n ? Math.max(0, 100 - utilizedPct) : 0;
      return {
        ceilingMinor: ceiling.toString(),
        allocatedMinor: allocated.toString(),
        utilizedMinor: utilized.toString(),
        remainingMinor: remaining.toString(),
        utilizedPct,
        remainingPct,
      };
    } catch {
      return null;
    }
  }, [linkedApproved, finance]);

  return (
    <motion.section
      className="cg-proj-card cg-proj-aside-card"
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: reduceMotion ? 0 : 0.1 }}
    >
      <div className="cg-proj-aside-header">
        <h3>Budget Overview (₹)</h3>
        <Wallet size={15} className="cg-proj-aside-icon" aria-hidden="true" />
      </div>

      {/* Planning Estimate block — strictly separate from CG-09 ledger */}
      <div className="cg-proj-budget-estimate">
        <div className="cg-proj-budget-row">
          <span className="cg-proj-budget-label">Planned Estimate</span>
          <strong className="cg-proj-budget-figure">
            {plannedBudgetMinor != null
              ? formatMoneyCompact(plannedBudgetMinor)
              : "—"}
          </strong>
        </div>
        <span className="cg-proj-estimate-tag">
          Planning estimate only · non-accounting
        </span>
      </div>

      <div className="cg-proj-budget-divider" />

      {/* Linked Financial Budget (CG-09) */}
      {!finance || finance.status === "UNAVAILABLE" ? (
        <p className="cg-proj-aside-note">
          Verified finance budget unavailable.
        </p>
      ) : finance.status === "RESTRICTED" ? (
        <p className="cg-proj-aside-note">
          Linked finance budget access is restricted for your role.
        </p>
      ) : finance.status === "NOT_LINKED" ? (
        <div className="cg-proj-finance-callout">
          <p className="cg-proj-aside-note">
            No finance budget linked to these projects yet.
          </p>
          <a href="/admin/finance/budgets" className="cg-proj-inline-link">
            <span>Link in Finance Budgets</span>
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
      ) : !finance.approved || !metrics ? (
        <p className="cg-proj-aside-note">
          Finance budget linked; approval pending or unavailable.
        </p>
      ) : (
        <div className="cg-proj-budget-bars">
          <div className="cg-proj-budget-row">
            <span className="cg-proj-budget-label">Approved Ceiling</span>
            <strong className="cg-proj-budget-figure">
              {formatMoney(metrics.ceilingMinor)}
            </strong>
          </div>

          <div className="cg-proj-budget-row">
            <span className="cg-proj-budget-label">Allocated Budget</span>
            <strong className="cg-proj-budget-subfig">
              {formatMoney(metrics.allocatedMinor)}
            </strong>
          </div>

          <div className="cg-proj-budget-meter">
            <div className="cg-proj-budget-row">
              <span className="cg-proj-budget-label">Utilized Budget</span>
              <span className="cg-proj-budget-subfig">
                {formatMoney(metrics.utilizedMinor)}{" "}
                <small>({metrics.utilizedPct}%)</small>
              </span>
            </div>
            <div className="cg-proj-meter-track">
              <motion.div
                className="cg-proj-meter-fill is-utilized"
                initial={reduceMotion ? false : { width: 0 }}
                animate={{ width: `${metrics.utilizedPct}%` }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
          </div>

          <div className="cg-proj-budget-meter">
            <div className="cg-proj-budget-row">
              <span className="cg-proj-budget-label">Remaining Budget</span>
              <span className="cg-proj-budget-subfig">
                {formatMoney(metrics.remainingMinor)}{" "}
                <small>({metrics.remainingPct}%)</small>
              </span>
            </div>
            <div className="cg-proj-meter-track">
              <motion.div
                className="cg-proj-meter-fill is-remaining"
                initial={reduceMotion ? false : { width: 0 }}
                animate={{ width: `${metrics.remainingPct}%` }}
                transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
          </div>

          <small className="cg-proj-aside-footnote">
            Actual CG-09 budget records, not payment totals.
          </small>
        </div>
      )}
    </motion.section>
  );
}

const CATEGORY_COLORS = [
  "#4F46E5",
  "#16A34A",
  "#0EA5E9",
  "#D97706",
  "#8B5CF6",
  "#EC4899",
  "#0D9488",
  "#64748B",
];

export function TopCategoriesCard({
  categories,
  totalProjects,
}: {
  categories: CG05ProjectList["categories"] | undefined;
  totalProjects: number;
}) {
  const reduceMotion = useReducedMotion();
  const maxCount = useMemo(
    () => Math.max(1, ...(categories?.map((c) => c.count) ?? [1])),
    [categories]
  );

  return (
    <motion.section
      className="cg-proj-card cg-proj-aside-card"
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: reduceMotion ? 0 : 0.14 }}
    >
      <div className="cg-proj-aside-header">
        <h3>Top Project Categories</h3>
        <BarChart3 size={15} className="cg-proj-aside-icon" aria-hidden="true" />
      </div>

      {!categories || categories.length === 0 ? (
        <p className="cg-proj-aside-note">No project categories recorded yet.</p>
      ) : (
        <ul className="cg-proj-cat-list">
          {categories.map((cat, idx) => {
            const barWidth = Math.round((cat.count / maxCount) * 100);
            const share =
              totalProjects > 0
                ? Math.round((cat.count / totalProjects) * 100)
                : 0;
            const color = CATEGORY_COLORS[idx % CATEGORY_COLORS.length];

            return (
              <li key={cat.label} className="cg-proj-cat-item">
                <div className="cg-proj-cat-row">
                  <span className="cg-proj-cat-name" title={cat.label}>
                    {cat.label}
                  </span>
                  <span className="cg-proj-cat-count">
                    <strong>{cat.count}</strong>
                    {totalProjects > 0 && <small>({share}%)</small>}
                  </span>
                </div>
                <div className="cg-proj-meter-track is-thin">
                  <motion.div
                    className="cg-proj-meter-fill"
                    style={{ backgroundColor: color }}
                    initial={reduceMotion ? false : { width: 0 }}
                    animate={{ width: `${barWidth}%` }}
                    transition={{
                      duration: 0.45,
                      delay: reduceMotion ? 0 : idx * 0.04,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </motion.section>
  );
}

export function RecentActivitiesCard({
  recent,
}: {
  recent: CG05ProjectList["recent"] | undefined;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.section
      className="cg-proj-card cg-proj-aside-card"
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: reduceMotion ? 0 : 0.18 }}
    >
      <div className="cg-proj-aside-header">
        <h3>Recent Activities</h3>
        <Clock size={15} className="cg-proj-aside-icon" aria-hidden="true" />
      </div>

      {!recent || recent.length === 0 ? (
        <p className="cg-proj-aside-note">No project activity yet.</p>
      ) : (
        <ol className="cg-proj-activity-timeline">
          {recent.map((item, idx) => {
            const meta = STATUS_META[item.status] ?? STATUS_META.DRAFT;
            const exactTime = new Date(item.at).toLocaleString("en-IN");
            return (
              <motion.li
                key={`${item.at}-${idx}`}
                className="cg-proj-activity-item"
                initial={reduceMotion ? false : { opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: 0.22,
                  delay: reduceMotion ? 0 : idx * 0.04,
                }}
              >
                <span
                  className="cg-proj-activity-dot"
                  style={{ backgroundColor: meta.dot }}
                  aria-hidden="true"
                />
                <div className="cg-proj-activity-body">
                  <div className="cg-proj-activity-top">
                    <strong className="cg-proj-activity-title" title={item.title}>
                      {item.title}
                    </strong>
                    <time
                      className="cg-proj-activity-time"
                      dateTime={item.at}
                      title={exactTime}
                    >
                      {formatRelativeTime(item.at)}
                    </time>
                  </div>
                  <div className="cg-proj-activity-meta">
                    <span>{niceLabel(item.action)}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className="cg-proj-activity-status"
                      style={{ color: meta.color }}
                    >
                      {meta.label}
                    </span>
                  </div>
                </div>
              </motion.li>
            );
          })}
        </ol>
      )}
    </motion.section>
  );
}
