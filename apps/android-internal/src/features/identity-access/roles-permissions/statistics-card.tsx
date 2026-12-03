import React from "react";
import { View, Text, StyleSheet, Pressable, useWindowDimensions } from "react-native";
import {
  IconUsersTotal,
  IconActionsKey,
  IconActiveCheck,
  IconInactivePause,
  IconCustomLayers,
  IconSystemShield
} from "./roles-permissions-icons";
import type { RoleSummary, RoleKpiFilterKey } from "./roles-permissions-types";

export interface StatisticsGridProps {
  summary: RoleSummary | null;
  activeKpi?: RoleKpiFilterKey;
  onSelectKpi?: (kpi: RoleKpiFilterKey) => void;
}

export function StatisticsGrid({
  summary,
  activeKpi = "all",
  onSelectKpi
}: StatisticsGridProps) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 600;

  const cards: {
    id: RoleKpiFilterKey;
    label: string;
    subtitle: string;
    value: number | undefined;
    icon: React.ReactNode;
    iconBg: string;
  }[] = [
    {
      id: "all",
      label: "Total Roles",
      subtitle: "Across the organisation",
      value: summary?.totalRoles,
      icon: <IconUsersTotal size={18} color="#2563EB" />,
      iconBg: "#EFF6FF"
    },
    {
      id: "actions",
      label: "Current Permissions",
      subtitle: "Implemented permissions",
      value: summary?.implementedActions,
      icon: <IconActionsKey size={18} color="#059669" />,
      iconBg: "#ECFDF5"
    },
    {
      id: "active",
      label: "Active Roles",
      subtitle: "Currently active",
      value: summary?.activeRoles,
      icon: <IconActiveCheck size={18} color="#16A34A" />,
      iconBg: "#F0FDF4"
    },
    {
      id: "retired",
      label: "Inactive Roles",
      subtitle: "Currently disabled",
      value: summary?.inactiveRoles,
      icon: <IconInactivePause size={18} color="#DC2626" />,
      iconBg: "#FEF2F2"
    },
    {
      id: "custom",
      label: "Custom Roles",
      subtitle: "Created by your team",
      value: summary?.customRoles,
      icon: <IconCustomLayers size={18} color="#9333EA" />,
      iconBg: "#FAF5FF"
    },
    {
      id: "system",
      label: "System Roles",
      subtitle: "Built-in roles",
      value: summary?.systemRoles,
      icon: <IconSystemShield size={18} color="#2563EB" />,
      iconBg: "#E0F2FE"
    }
  ];

  return (
    <View style={styles.gridContainer} accessibilityLabel="Foundation role statistics">
      {cards.map(card => {
        const isActive = activeKpi === card.id && card.id !== "all" && card.id !== "actions";
        return (
          <Pressable
            key={card.id}
            accessibilityRole="button"
            accessibilityLabel={`${card.label}: ${card.value ?? "unavailable"}`}
            accessibilityState={{ selected: isActive }}
            onPress={() => {
              if (!onSelectKpi) return;
              if (card.id === "actions") {
                onSelectKpi("actions");
              } else {
                onSelectKpi(activeKpi === card.id ? "all" : card.id);
              }
            }}
            style={({ pressed }) => [
              styles.card,
              isTablet ? styles.cardTablet : styles.cardPhone,
              isActive && styles.cardActive,
              pressed && styles.cardPressed
            ]}
          >
            <View style={[styles.iconContainer, { backgroundColor: card.iconBg }]}>
              {card.icon}
            </View>
            <View style={styles.textCol}>
              <Text style={styles.metricLabel} numberOfLines={1}>
                {card.label}
              </Text>
              <Text style={styles.metricValue} numberOfLines={1}>
                {card.value !== undefined ? String(card.value) : "—"}
              </Text>
              <Text style={styles.metricSubtitle} numberOfLines={1}>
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
  gridContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    gap: 10,
    minHeight: 78,
    minWidth: 0,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1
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
    opacity: 0.9
  },
  iconContainer: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 1
  },
  metricLabel: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#475569"
  },
  metricValue: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.4
  },
  metricSubtitle: {
    fontSize: 10,
    fontWeight: "500",
    color: "#94A3B8"
  }
});
