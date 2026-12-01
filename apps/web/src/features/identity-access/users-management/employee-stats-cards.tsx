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
  employment?:boolean;
  employmentSummary?:{total:number;statuses:Record<string,number>;newJoinersThisMonth:number};
}

export function EmployeeStatsCards({ summary, loading = false,employment=false,employmentSummary }: EmployeeStatsCardsProps) {
  if (loading && !(employment?employmentSummary:summary)) {
    return <EmployeeStatsCardsSkeleton />;
  }

  const cards = [
    {
      id: "total",
      label: employment?"Total Employees":"Total Accounts",
      value: directoryMetric(employment?employmentSummary?.total:summary?.total),
      icon: UsersIcon,
      bg: "#EFF6FF",
      iconColor: "#2563EB",
      trend: employment?"Permitted employees":"Account directory",
      trendColor: "#64748B"
    },
    {
      id: "active",
      label: employment?"Active Employees":"Active Accounts",
      value: directoryMetric(employment?employmentSummary?.statuses.ACTIVE:summary?.active),
      icon: UserCheckIcon,
      bg: "#ECFDF5",
      iconColor: "#059669",
      trend: employment?"Permitted employees":"Account directory",
      trendColor: "#64748B"
    },
    {
      id: "probation",
      label: employment?"On Probation":"Assigned Roles",
      value: employment?directoryMetric(employmentSummary?.statuses.PROBATION):directoryMetric(summary?.assigned),
      icon: ClipboardListIcon,
      bg: "#FFFBEB",
      iconColor: "#D97706",
      trend: employment?"Permitted employees":"Active role assignments",
      trendColor: "#64748B"
    },
    {
      id: "suspended",
      label: employment?"On Hold":"Suspended Accounts",
      value: directoryMetric(employment?employmentSummary?.statuses.ON_HOLD:summary?.suspended),
      icon: HourglassIcon,
      bg: "#F5F3FF",
      iconColor: "#7C3AED",
      trend: employment?"Employment status":"Account status",
      trendColor: "#64748B"
    },
    {
      id: "inactive",
      label: employment?"Resigned / Inactive":"Deactivated Accounts",
      value: directoryMetric(employment?employmentSummary?.statuses.EXITED:summary?.deactivated),
      icon: UserXIcon,
      bg: "#FFF1F2",
      iconColor: "#E11D48",
      trend: employment?"Employment status":"Account status",
      trendColor: "#64748B"
    },
    {
      id: "new-month",
      label: employment?"New Joiners This Month":"New Accounts This Month",
      value: directoryMetric(employment?employmentSummary?.newJoinersThisMonth:summary?.newThisMonth),
      icon: TrendingUpIcon,
      bg: "#ECFEFF",
      iconColor: "#0891B2",
      trend: employment?"Current new joiners":"Accounts created this month",
      trendColor: "#64748B"
    }
  ];

  return (
    <section className="cg-um-stats-grid" aria-label={employment?"Employee statistics":"Staff account statistics"}>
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
