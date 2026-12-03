import React from "react";
import { View, Text, StyleSheet, Pressable, ScrollView } from "react-native";
import type { PermissionManagerTab } from "./roles-permissions-types";

export interface PermissionManagerTabsProps {
  activeTab: PermissionManagerTab;
  onSelectTab: (tab: PermissionManagerTab) => void;
}

export function PermissionManagerTabs({ activeTab, onSelectTab }: PermissionManagerTabsProps) {
  const tabs: { key: PermissionManagerTab; step: string; label: string }[] = [
    { key: "matrix", step: "1", label: "Permission Matrix" },
    { key: "module", step: "2", label: "Module Permissions" },
    { key: "set", step: "3", label: "Set Permission" }
  ];

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.tabsContainer}
      accessibilityRole="tablist"
    >
      {tabs.map(t => {
        const isActive = activeTab === t.key;
        return (
          <Pressable
            key={t.key}
            accessibilityRole="tab"
            accessibilityLabel={`${t.step} ${t.label}`}
            accessibilityState={{ selected: isActive }}
            onPress={() => onSelectTab(t.key)}
            style={[styles.tabButton, isActive && styles.tabButtonActive]}
          >
            <View style={[styles.stepBadge, isActive && styles.stepBadgeActive]}>
              <Text style={[styles.stepText, isActive && styles.stepTextActive]}>{t.step}</Text>
            </View>
            <Text style={[styles.tabText, isActive && styles.tabTextActive]} numberOfLines={1}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tabsContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    marginBottom: 12
  },
  tabButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "transparent"
  },
  tabButtonActive: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE"
  },
  stepBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  stepBadgeActive: {
    backgroundColor: "#1D4ED8"
  },
  stepText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#475569"
  },
  stepTextActive: {
    color: "#FFFFFF"
  },
  tabText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569"
  },
  tabTextActive: {
    color: "#1D4ED8",
    fontWeight: "700"
  }
});
