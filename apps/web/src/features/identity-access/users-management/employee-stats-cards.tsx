"use client";

import {
  UsersIcon,
  UserCheckIcon,
  ClipboardListIcon,
  HourglassIcon,
  UserXIcon,
  TrendingUpIcon
} from "./users-management-icons";
import {directoryMetric} from "./account-directory-display";
import { EmployeeStatsCardsSkeleton } from "./users-management-skeletons";

interface EmployeeStatsCardsProps {
  summary?: {
    total: number;
    active: number;
    suspended: number;
    deactivated: number;
    assigned: number;
    newThisMonth?:number;
  };
  loading?: boolean;
}

export function EmployeeStatsCards({ summary, loading = false }: EmployeeStatsCardsProps) {
  if (loading && !summary) {
    return <EmployeeStatsCardsSkeleton />;
  }

  const cards = [
    {
      id: "total",
      label: "Total Accounts",
      value: directoryMetric(summary?.total),
      icon: UsersIcon,
      bg: "#EFF6FF",
      iconColor: "#2563EB",
      trend: "Account directory",
      trendColor: "#64748B"
    },
    {
      id: "active",
      label: "Active Accounts",
      value: directoryMetric(summary?.active),
      icon: UserCheckIcon,
      bg: "#ECFDF5",
      iconColor: "#059669",
      trend: "Account directory",
      trendColor: "#64748B"
    },
    {
      id: "probation",
      label: "On Probation",
      value: null,
      icon: ClipboardListIcon,
      bg: "#FFFBEB",
      iconColor: "#D97706",
      trend: "Employment data required",
      trendColor: "#64748B"
    },
    {
      id: "suspended",
      label: "Suspended Accounts",
      value: directoryMetric(summary?.suspended),
      icon: HourglassIcon,
      bg: "#F5F3FF",
      iconColor: "#7C3AED",
      trend: "Account status",
      trendColor: "#64748B"
    },
    {
      id: "inactive",
      label: "Deactivated Accounts",
      value: directoryMetric(summary?.deactivated),
      icon: UserXIcon,
      bg: "#FFF1F2",
      iconColor: "#E11D48",
      trend: "Account status",
      trendColor: "#64748B"
    },
    {
      id: "new-month",
      label: "New Accounts This Month",
      value: directoryMetric(summary?.newThisMonth),
      icon: TrendingUpIcon,
      bg: "#ECFEFF",
      iconColor: "#0891B2",
      trend: "Accounts created this month",
      trendColor: "#64748B"
    }
  ];

  return (
    <section className="cg-um-stats-grid" aria-label="Staff account statistics">
      {cards.map(card => {
        const IconComponent = card.icon;
        return (
          <div key={card.id} className="cg-um-stat-card">
            <div
              className="cg-um-stat-icon-wrap"
              style={{ backgroundColor: card.bg, color: card.iconColor }}
              aria-hidden="true"
            >
              <IconComponent size={20} />
            </div>
            <div className="cg-um-stat-body">
              <span className="cg-um-stat-label">{card.label}</span>
              <div className="cg-um-stat-value-row">
                <span className="cg-um-stat-number">
                  {loading ? "…" : card.value ?? "—"}
                </span>
              </div>
              <div
                className="cg-um-stat-trend"
                style={{ color: card.trendColor }}
              >
                <span>{card.trend}</span>
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}
