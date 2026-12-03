import React from "react";
import { View, Text, StyleSheet, Pressable, useWindowDimensions } from "react-native";
import {
  IconUsers,
  IconUserCheck,
  IconClipboardList,
  IconHourglass,
  IconUserX,
  IconTrendingUp
} from "./users-management-icons";
import type { KpiFilterKey } from "./users-management-types";

export interface UsersSummaryStatsProps {
  summary?: {
    total: number;
    active: number;
    suspended: number;
    deactivated: number;
    assigned: number;
    newThisMonth?: number;
  };
  loading?: boolean;
  activeKpi?: KpiFilterKey;
  onSelectKpi?: (kpi: KpiFilterKey) => void;
}

function safeMetric(val: number | undefined | null): number | null {
  if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
    return Math.floor(val);
  }
  return null;
}

export function UsersSummaryStats({
  summary,
  loading = false,
  activeKpi = "all",
  onSelectKpi
}: UsersSummaryStatsProps) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 600;

  const cards: Array<{
    id: KpiFilterKey;
    label: string;
    subtitle: string;
    value: number | null;
    icon: (color: string) => React.ReactNode;
    bg: string;
    iconColor: string;
  }> = [
    {
      id: "all",
      label: "Total Accounts",
      subtitle: "Account directory",
      value: safeMetric(summary?.total),
      icon: color => <IconUsers size={20} color={color} />,
      bg: "#EFF6FF",
      iconColor: "#2563EB"
    },
    {
      id: "ACTIVE",
      label: "Active Accounts",
      subtitle: "Account directory",
      value: safeMetric(summary?.active),
      icon: color => <IconUserCheck size={20} color={color} />,
      bg: "#ECFDF5",
      iconColor: "#059669"
    },
    {
      id: "ASSIGNED",
      label: "Assigned Roles",
      subtitle: "Active role assignments",
      value: safeMetric(summary?.assigned),
      icon: color => <IconClipboardList size={20} color={color} />,
      bg: "#FFFBEB",
      iconColor: "#D97706"
    },
    {
      id: "SUSPENDED",
      label: "Suspended Accounts",
      subtitle: "Account status",
      value: safeMetric(summary?.suspended),
      icon: color => <IconHourglass size={20} color={color} />,
      bg: "#F5F3FF",
      iconColor: "#7C3AED"
    },
    {
      id: "DEACTIVATED",
      label: "Deactivated Accounts",
      subtitle: "Account status",
      value: safeMetric(summary?.deactivated),
      icon: color => <IconUserX size={20} color={color} />,
      bg: "#FFF1F2",
      iconColor: "#E11D48"
    },
    {
      id: "NEW_THIS_MONTH",
      label: "New Accounts This Month",
      subtitle: "Accounts created this month",
      value: safeMetric(summary?.newThisMonth),
      icon: color => <IconTrendingUp size={20} color={color} />,
      bg: "#ECFEFF",
      iconColor: "#0891B2"
    }
  ];

  return (
    <View style={styles.grid} accessibilityLabel="Staff Account Summary Statistics">
      {cards.map(card => {
        const isActive = activeKpi === card.id && card.id !== "all";
        const displayValue = loading && card.value == null ? "…" : card.value == null ? "—" : card.value.toLocaleString();

        return (
          <Pressable
            key={card.id}
            accessibilityRole="button"
            accessibilityLabel={`${card.label}: ${displayValue}. Tap to filter.`}
            accessibilityState={{ selected: isActive }}
            onPress={() => onSelectKpi?.(activeKpi === card.id ? "all" : card.id)}
            style={({ pressed }) => [
              styles.card,
              isTablet ? styles.cardTablet : styles.cardPhone,
              isActive && styles.cardActive,
              pressed && styles.cardPressed
            ]}
          >
            <View style={[styles.iconWrap, { backgroundColor: card.bg }]}>
              {card.icon(card.iconColor)}
            </View>
            <View style={styles.textCol}>
              <Text style={styles.label} numberOfLines={2}>
                {card.label}
              </Text>
              <Text style={styles.value} numberOfLines={1}>
                {displayValue}
              </Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {card.subtitle}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 10
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
    gap: 10,
    minHeight: 78,
    minWidth: 0
  },
  cardPhone: {
    width: "48.3%"
  },
  cardTablet: {
    width: "32%"
  },
  cardActive: {
    borderColor: "#2563EB",
    borderWidth: 1.5,
    backgroundColor: "#F8FAFF"
  },
  cardPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }]
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 1
  },
  label: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#475569",
    lineHeight: 15
  },
  value: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.4
  },
  subtitle: {
    fontSize: 10,
    fontWeight: "500",
    color: "#94A3B8"
  }
});
