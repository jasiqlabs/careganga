import React, { useEffect, useRef } from "react";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ViewStyle
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { IconArrowLeft } from "../dashboard/dashboard-icons";

export const CG_HEALTH_FONT = Platform.select({
  web: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  default: undefined
});

export const CG_HEALTH_COLORS = {
  canvas: "#F4F7F6",
  surface: "#FFFFFF",
  border: "#E2E8F0",
  borderMint: "#BBF7D0",
  greenStart: "#0D5C2E",
  greenEnd: "#0A4623",
  greenPrimary: "#0F6E38",
  greenDark: "#0B3D24",
  mintBg: "#DCFCE7",
  mintSoft: "#F0FDF4",
  text: "#111827",
  textMuted: "#4B5563",
  textLight: "#6B7280",
  verified: "#16A34A",
  submitted: "#0284C7",
  pending: "#D97706",
  danger: "#DC2626",
  dangerBg: "#FEF2F2",
  dangerBorder: "#FECACA"
} as const;

export type KpiTone = "emerald" | "blue" | "purple" | "amber" | "red";

const KPI_TONE_STYLES: Record<KpiTone, { bg: string; border: string; accent: string }> = {
  emerald: { bg: "#F0FDF4", border: "#BBF7D0", accent: "#16A34A" },
  blue: { bg: "#EFF6FF", border: "#BFDBFE", accent: "#2563EB" },
  purple: { bg: "#F5F3FF", border: "#DDD6FE", accent: "#7C3AED" },
  amber: { bg: "#FFFBEB", border: "#FDE68A", accent: "#D97706" },
  red: { bg: "#FEF2F2", border: "#FECACA", accent: "#DC2626" }
};

export function useHealthResponsive() {
  const { width } = useWindowDimensions();
  const isTiny = width < 360;
  const isTablet = width >= 640;
  const isWide = width >= 900;
  return {
    width,
    isTiny,
    isTablet,
    isWide,
    pad: isTiny ? 10 : isTablet ? 16 : 12,
    kpiCols: isTiny ? 1 : isWide ? 4 : isTablet ? 3 : 2
  };
}

export function HealthHeroHeader({
  eyebrow = "CareGanga Healthcare",
  title,
  subtitle,
  onBack,
  rightAction
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightAction?: React.ReactNode;
}) {
  const { isTiny } = useHealthResponsive();
  return (
    <LinearGradient
      colors={[CG_HEALTH_COLORS.greenStart, CG_HEALTH_COLORS.greenEnd]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[styles.hero, { padding: isTiny ? 12 : 14 }]}
    >
      <View style={styles.heroTopRow}>
        <View style={styles.heroLeft}>
          {onBack && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={onBack}
              style={styles.backBtn}
            >
              <IconArrowLeft size={16} color="#0B3D24" />
            </Pressable>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.eyebrow} numberOfLines={1}>{eyebrow}</Text>
            <Text style={[styles.heroTitle, isTiny && { fontSize: 16 }]}>{title}</Text>
          </View>
        </View>
        {rightAction ? <View style={styles.heroAction}>{rightAction}</View> : null}
      </View>
      {!!subtitle && <Text style={styles.heroSub}>{subtitle}</Text>}
    </LinearGradient>
  );
}

export function HealthKpiGrid({
  items
}: {
  items: { label: string; value: string | number; tone: KpiTone; icon?: React.ReactNode }[];
}) {
  const { kpiCols } = useHealthResponsive();
  const pct = kpiCols === 1 ? "100%" : kpiCols === 2 ? "48.5%" : kpiCols === 3 ? "31.8%" : "23.6%";
  return (
    <View style={styles.kpiGrid}>
      {items.map((item) => {
        const t = KPI_TONE_STYLES[item.tone];
        return (
          <View
            key={item.label}
            style={[
              styles.kpiCard,
              { backgroundColor: t.bg, borderColor: t.border, width: pct as ViewStyle["width"] }
            ]}
          >
            {item.icon ? <View style={styles.kpiIcon}>{item.icon}</View> : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.kpiLabel} numberOfLines={1}>{item.label}</Text>
              <Text style={styles.kpiValue} numberOfLines={1}>{String(item.value)}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function HealthSectionCard({
  title,
  icon,
  rightSlot,
  children
}: {
  title: string;
  icon?: React.ReactNode;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.card}>
      <LinearGradient
        colors={[CG_HEALTH_COLORS.greenStart, CG_HEALTH_COLORS.greenEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.cardHeader}
      >
        <View style={styles.cardTitleRow}>
          {icon}
          <Text style={styles.cardTitle} numberOfLines={1}>{title}</Text>
        </View>
        {rightSlot}
      </LinearGradient>
      <View style={styles.cardBody}>{children}</View>
    </View>
  );
}

export function HealthStatusBadge({ status }: { status: string }) {
  const s = status.toUpperCase();
  const bg = ["VERIFIED", "ENABLED", "PUBLISHED", "ACTIVE", "APPROVED", "LINKED", "OWNER_COMPLETED"].includes(s)
    ? CG_HEALTH_COLORS.verified
    : ["SUBMITTED", "IN_REVIEW"].includes(s)
    ? CG_HEALTH_COLORS.submitted
    : ["SUSPENDED", "REJECTED", "DISABLED", "DECLINED", "WITHDRAWN"].includes(s)
    ? CG_HEALTH_COLORS.danger
    : CG_HEALTH_COLORS.pending;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={styles.badgeText}>{status.replaceAll("_", " ")}</Text>
    </View>
  );
}

export function HealthButton({
  label,
  onPress,
  disabled = false,
  variant = "primary",
  icon
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: "primary" | "outline" | "mint" | "danger";
  icon?: React.ReactNode;
}) {
  const bg = variant === "primary"
    ? CG_HEALTH_COLORS.greenPrimary
    : variant === "mint"
    ? CG_HEALTH_COLORS.mintBg
    : variant === "danger"
    ? CG_HEALTH_COLORS.dangerBg
    : "#FFFFFF";
  const border = variant === "primary"
    ? CG_HEALTH_COLORS.greenPrimary
    : variant === "mint"
    ? "#86EFAC"
    : variant === "danger"
    ? CG_HEALTH_COLORS.dangerBorder
    : "#CBD5E1";
  const color = variant === "primary"
    ? "#FFFFFF"
    : variant === "mint"
    ? CG_HEALTH_COLORS.greenDark
    : variant === "danger"
    ? CG_HEALTH_COLORS.danger
    : CG_HEALTH_COLORS.text;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.btn,
        { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.52 : 1 }
      ]}
    >
      {icon}
      <Text style={[styles.btnText, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function HealthNotice({ text, error = false }: { text: string; error?: boolean }) {
  if (!text) return null;
  return (
    <View style={[styles.notice, error ? styles.noticeError : styles.noticeInfo]}>
      <Text style={[styles.noticeText, error && { color: "#991B1B" }]}>{text}</Text>
    </View>
  );
}

export function HealthLoadingSkeleton({ rows = 3 }: { rows?: number }) {
  const pulse = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true })
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={{ gap: 8 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <Animated.View key={i} style={[styles.skelCard, { opacity: pulse }]}>
          <View style={[styles.skelLine, { width: "68%", height: 13 }]} />
          <View style={[styles.skelLine, { width: "44%", height: 10, marginTop: 6 }]} />
        </Animated.View>
      ))}
    </View>
  );
}

export const cgHealthSharedStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: CG_HEALTH_COLORS.canvas
  },
  content: {
    gap: 12,
    paddingBottom: 28
  },
  fieldWrap: {
    gap: 4,
    minWidth: 0
  },
  fieldLabel: {
    fontFamily: CG_HEALTH_FONT,
    fontSize: 12,
    fontWeight: "600",
    color: "#374151"
  },
  input: {
    fontFamily: CG_HEALTH_FONT,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    minHeight: 40,
    fontSize: 13.5,
    color: CG_HEALTH_COLORS.text
  },
  rowWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    alignItems: "center"
  },
  itemCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: CG_HEALTH_COLORS.border,
    borderRadius: 10,
    padding: 11,
    gap: 6
  },
  itemCardSelected: {
    backgroundColor: CG_HEALTH_COLORS.mintSoft,
    borderColor: CG_HEALTH_COLORS.greenPrimary
  },
  itemTitle: {
    fontFamily: CG_HEALTH_FONT,
    fontSize: 14,
    fontWeight: "700",
    color: CG_HEALTH_COLORS.greenDark,
    flexShrink: 1
  },
  itemMeta: {
    fontFamily: CG_HEALTH_FONT,
    fontSize: 12,
    color: CG_HEALTH_COLORS.textMuted
  },
  pillTab: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: CG_HEALTH_COLORS.border,
    backgroundColor: "#FFFFFF"
  },
  pillTabActive: {
    backgroundColor: CG_HEALTH_COLORS.greenPrimary,
    borderColor: CG_HEALTH_COLORS.greenStart
  },
  pillTabText: {
    fontFamily: CG_HEALTH_FONT,
    fontSize: 12.5,
    fontWeight: "600",
    color: "#1F2937"
  },
  pillTabTextActive: {
    color: "#FFFFFF",
    fontWeight: "700"
  }
});

const styles = StyleSheet.create({
  hero: {
    borderRadius: 12,
    gap: 6
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    flexWrap: "wrap"
  },
  heroLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: CG_HEALTH_COLORS.mintBg,
    borderWidth: 1,
    borderColor: "#86EFAC",
    alignItems: "center",
    justifyContent: "center"
  },
  eyebrow: {
    fontFamily: CG_HEALTH_FONT,
    fontSize: 10.5,
    fontWeight: "700",
    color: "#BBF7D0",
    textTransform: "uppercase",
    letterSpacing: 0.6
  },
  heroTitle: {
    fontFamily: CG_HEALTH_FONT,
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  heroAction: {
    flexShrink: 0
  },
  heroSub: {
    fontFamily: CG_HEALTH_FONT,
    fontSize: 12,
    color: "#E2F5EA",
    lineHeight: 17
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "space-between"
  },
  kpiCard: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minWidth: 0
  },
  kpiIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.88)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0
  },
  kpiLabel: {
    fontFamily: CG_HEALTH_FONT,
    fontSize: 11,
    fontWeight: "600",
    color: "#4B5563"
  },
  kpiValue: {
    fontFamily: CG_HEALTH_FONT,
    fontSize: 17,
    fontWeight: "700",
    color: "#111827",
    fontVariant: ["tabular-nums"],
    marginTop: 1
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: CG_HEALTH_COLORS.border,
    borderRadius: 12,
    overflow: "hidden"
  },
  cardHeader: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap"
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flex: 1,
    minWidth: 0
  },
  cardTitle: {
    fontFamily: CG_HEALTH_FONT,
    fontSize: 13.5,
    fontWeight: "700",
    color: "#FFFFFF",
    flexShrink: 1
  },
  cardBody: {
    padding: 12,
    gap: 10
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    alignSelf: "flex-start"
  },
  badgeText: {
    fontFamily: CG_HEALTH_FONT,
    fontSize: 10.5,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 38
  },
  btnText: {
    fontFamily: CG_HEALTH_FONT,
    fontSize: 12.5,
    fontWeight: "600"
  },
  notice: {
    padding: 10,
    borderRadius: 9,
    borderWidth: 1
  },
  noticeInfo: {
    backgroundColor: CG_HEALTH_COLORS.mintSoft,
    borderColor: CG_HEALTH_COLORS.borderMint
  },
  noticeError: {
    backgroundColor: CG_HEALTH_COLORS.dangerBg,
    borderColor: CG_HEALTH_COLORS.dangerBorder
  },
  noticeText: {
    fontFamily: CG_HEALTH_FONT,
    fontSize: 12.5,
    fontWeight: "600",
    color: CG_HEALTH_COLORS.greenDark
  },
  skelCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 12
  },
  skelLine: {
    backgroundColor: "#E5E7EB",
    borderRadius: 6
  }
});
