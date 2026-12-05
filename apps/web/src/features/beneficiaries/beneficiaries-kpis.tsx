"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";
import {
  Baby,
  CheckCircle2,
  Heart,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import type { Summary } from "./beneficiaries-types";

function AnimatedCount({ value }: { value: number }) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    if (reduceMotion) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }
    const start = prevRef.current;
    prevRef.current = value;
    if (start === value) {
      setDisplay(value);
      return;
    }
    const controls = animate(start, value, {
      duration: 0.45,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
      onComplete: () => setDisplay(value),
    });
    return () => controls.stop();
  }, [value, reduceMotion]);

  return <>{display.toLocaleString("en-IN")}</>;
}

function pctOf(part: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.round((part / total) * 100);
}

export function BeneficiariesKpis({
  summary,
  loading,
}: {
  summary: Summary | null | undefined;
  loading: boolean;
}) {
  if (loading && !summary) {
    return (
      <div className="cg-ben-kpis" aria-label="Loading beneficiary summary">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="cg-ben-kpi-card">
            <div className="cg-ben-kpi-top">
              <div className="cg-ben-skeleton" style={{ width: 40, height: 40, borderRadius: 999 }} />
              <div style={{ flex: 1, display: "grid", gap: 6 }}>
                <div className="cg-ben-skeleton" style={{ height: 12, width: "75%" }} />
                <div className="cg-ben-skeleton" style={{ height: 22, width: "42%" }} />
              </div>
            </div>
            <div className="cg-ben-skeleton" style={{ height: 11, width: "60%" }} />
          </div>
        ))}
      </div>
    );
  }

  const total = summary?.total ?? 0;
  const male = summary?.male ?? 0;
  const female = summary?.female ?? 0;
  const children = summary?.children ?? 0;
  const active = summary?.active ?? 0;
  const verified = summary?.verified ?? 0;

  const cards = [
    {
      key: "total",
      label: "Total Beneficiaries",
      value: total,
      bg: "#4F46E5",
      icon: Users,
      sub: total > 0 ? `${pctOf(verified, total)}% verified overall.` : "Current authorized scope.",
      accentSub: total > 0,
    },
    {
      key: "male",
      label: "Male Beneficiaries",
      value: male,
      bg: "#1D4ED8",
      icon: UserCheck,
      sub: `${pctOf(male, total)}% of total.`,
      accentSub: false,
    },
    {
      key: "female",
      label: "Female Beneficiaries",
      value: female,
      bg: "#EC4899",
      icon: Heart,
      sub: `${pctOf(female, total)}% of total.`,
      accentSub: false,
    },
    {
      key: "children",
      label: "Children (Below 18)",
      value: children,
      bg: "#EA580C",
      icon: Baby,
      sub: `${pctOf(children, total)}% of total.`,
      accentSub: false,
    },
    {
      key: "active",
      label: "Active Beneficiaries",
      value: active,
      bg: "#16A34A",
      icon: CheckCircle2,
      sub: `${pctOf(active, total)}% of total.`,
      accentSub: false,
    },
    {
      key: "verified",
      label: "Verified Beneficiaries",
      value: verified,
      bg: "#059669",
      icon: ShieldCheck,
      sub: `${pctOf(verified, total)}% of total.`,
      accentSub: false,
    },
  ] as const;

  return (
    <>
      <div className="cg-ben-kpis">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <section key={card.key} className="cg-ben-kpi-card" aria-label={card.label}>
              <div className="cg-ben-kpi-top">
                <span
                  className="cg-ben-kpi-icon"
                  style={{ background: card.bg }}
                  aria-hidden="true"
                >
                  <Icon size={19} strokeWidth={2.1} />
                </span>
                <div className="cg-ben-kpi-meta">
                  <span className="cg-ben-kpi-label" title={card.label}>
                    {card.label}
                  </span>
                  <span className="cg-ben-kpi-value">
                    {summary ? <AnimatedCount value={card.value} /> : "—"}
                  </span>
                </div>
              </div>
              <p className="cg-ben-kpi-sub">
                {card.accentSub ? <strong>{card.sub}</strong> : card.sub}
              </p>
            </section>
          );
        })}
      </div>
      <p className="cg-ben-scope-note">
        Counts reflect authorized scope and applied filters. Withdrawn consent is excluded from demographic, active and verified counts.
      </p>
    </>
  );
}
