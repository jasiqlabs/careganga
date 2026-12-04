import React, { useEffect, useRef, useState, useMemo } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  Pressable,
  ScrollView,
  Animated,
  Dimensions,
  Modal,
  TextInput,
  Platform,
  StatusBar
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { DashboardModuleItem } from "./dashboard-modules";
import { DRAWER_SUBMENUS, groupModulesByCategory } from "./dashboard-modules";
import {
  IconClose,
  IconHome,
  IconUser,
  IconUsers,
  IconShield,
  IconLock,
  IconApprovals,
  IconFileText,
  IconCoins,
  IconReceipt,
  IconBuilding,
  IconHelpCircle,
  IconBarChart3,
  IconWallet,
  IconSliders,
  IconKey,
  IconMail,
  IconSend,
  IconBell,
  IconLogOut,
  IconSearch,
  IconChevronDown,
  IconChevronRight
} from "./dashboard-icons";

export interface NavigationDrawerProps {
  visible: boolean;
  onClose: () => void;
  displayName: string;
  roleName: string;
  scope: string;
  authorizedModules: DashboardModuleItem[];
  activeKey?: string;
  onOpenDashboard: () => void;
  onSignOut: () => void;
}

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const DRAWER_WIDTH = Math.min(SCREEN_WIDTH * 0.84, 324);

const ACTIVE_KEY_ALIASES: Record<string, string> = {
  foundationWebsiteCms: "cms",
  foundationOurImpactPage: "cmsImpact",
  foundationNgoInfo: "cmsNgo",
  foundationFinancialReports: "cmsFinancial",
  foundationWebsiteGallery: "cmsGallery",
  foundationHeroBanners: "cmsHero",
  foundationMediaLibrary: "cmsMedia",
  foundationBlogManagement: "cmsBlog",
  foundationTeamMembers: "cmsTeam",
  foundationUpcomingProjects: "cmsProjects",
  platformConfiguration: "settings",
  healthLabTestMaster: "healthDiagnostics",
  healthMyLabPricing: "healthLabPricing",
  healthcareProviderSettlements: "healthSettlements",
  healthDoctorManagement: "healthDoctors",
  healthProviderManagement: "healthNetwork",
  centerContentPublisher: "healthNetwork",
  healthReviews: "healthNetwork",
  healthOwnCenterPortal: "healthCenter",
  healthcareFoundationLiabilities: "healthLiabilities",
  healthPatientBooking: "healthPatientIntake",
  healthDoctorLeave: "healthSchedules",
  hrSelf: "hrProfile"
};

function resolveInitials(displayName: string, roleName: string): string {
  const source = (displayName || roleName || "AD").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase() || "AD";
}

type DrawerRowEntry =
  | { kind: "item"; item: DashboardModuleItem }
  | {
      kind: "submenu";
      key: string;
      label: string;
      iconName: DashboardModuleItem["iconName"];
      children: DashboardModuleItem[];
      selected: boolean;
    };

export function NavigationDrawer({
  visible,
  onClose,
  displayName,
  roleName,
  authorizedModules,
  activeKey = "dashboard",
  onSignOut
}: NavigationDrawerProps) {
  const insets = useSafeAreaInsets();
  const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const [drawerSearchQuery, setDrawerSearchQuery] = useState("");
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});

  const resolvedActiveKey = ACTIVE_KEY_ALIASES[activeKey] ?? activeKey;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 240,
          useNativeDriver: true
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 260,
          useNativeDriver: true
        })
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true
        }),
        Animated.timing(slideAnim, {
          toValue: -DRAWER_WIDTH,
          duration: 220,
          useNativeDriver: true
        })
      ]).start();
      setDrawerSearchQuery("");
    }
  }, [visible, fadeAnim, slideAnim]);

  const statusBarHeight =
    Platform.OS === "android"
      ? StatusBar.currentHeight ?? insets.top ?? 24
      : insets.top;
  const topPadding = Math.max(statusBarHeight, 16) + 8;
  const needle = drawerSearchQuery.trim().toLowerCase();

  // Group all authorized modules in exact Web Admin order, then apply submenu disclosure & search filtering
  const groupedSections = useMemo(() => {
    const rawGroups = groupModulesByCategory(authorizedModules);
    const submenuChildKeys = new Set(
      Object.values(DRAWER_SUBMENUS).flatMap(sub => [sub.key, ...sub.extra])
    );

    return rawGroups
      .map(grp => {
        const byKey = new Map(grp.modules.map(m => [m.key, m]));
        const consumed = new Set<string>();
        const entries: DrawerRowEntry[] = [];

        for (const mod of grp.modules) {
          if (consumed.has(mod.key)) continue;

          // Check if this key starts a submenu
          const submenu = Object.values(DRAWER_SUBMENUS).find(
            sub => sub.key === mod.key || (!byKey.has(sub.key) && sub.extra.includes(mod.key))
          );

          if (submenu && submenuChildKeys.has(mod.key)) {
            const primary = byKey.get(submenu.key);
            const extras = submenu.extra.flatMap(k => {
              const found = byKey.get(k);
              return found ? [found] : [];
            });
            const allChildren: DashboardModuleItem[] = [
              ...(primary ? [{ ...primary, title: submenu.listLabel }] : []),
              ...extras
            ];
            for (const c of allChildren) consumed.add(c.key);

            const parentLabel = submenu.label ?? primary?.title ?? submenu.listLabel;
            const parentMatches = !needle || parentLabel.toLowerCase().includes(needle);
            const filteredChildren = parentMatches
              ? allChildren
              : allChildren.filter(
                  c =>
                    c.title.toLowerCase().includes(needle) ||
                    c.shortLabel.toLowerCase().includes(needle)
                );

            if (filteredChildren.length > 0) {
              entries.push({
                kind: "submenu",
                key: submenu.key,
                label: parentLabel,
                iconName: primary?.iconName ?? filteredChildren[0].iconName,
                children: filteredChildren,
                selected: allChildren.some(c => c.key === resolvedActiveKey)
              });
            }
            continue;
          }

          consumed.add(mod.key);
          const matches =
            !needle ||
            mod.title.toLowerCase().includes(needle) ||
            mod.shortLabel.toLowerCase().includes(needle) ||
            grp.category.toLowerCase().includes(needle);
          if (matches) {
            entries.push({ kind: "item", item: mod });
          }
        }

        return {
          category: grp.category,
          heading: grp.heading,
          entries
        };
      })
      .filter(grp => grp.entries.length > 0);
  }, [authorizedModules, needle, resolvedActiveKey]);

  if (!visible) return null;

  const renderModuleIcon = (
    iconName: DashboardModuleItem["iconName"],
    isActive: boolean,
    size = 18
  ) => {
    const color = isActive ? "#FFFFFF" : "#CBD5E1";

    switch (iconName) {
      case "home":
        return <IconHome size={size} color={color} />;
      case "user":
        return <IconUser size={size} color={color} />;
      case "users":
        return <IconUsers size={size} color={color} />;
      case "shield":
        return <IconShield size={size} color={color} />;
      case "lock":
        return <IconLock size={size} color={color} />;
      case "approvals":
        return <IconApprovals size={size} color={color} />;
      case "documents":
      case "file-text":
        return <IconFileText size={size} color={color} />;
      case "coins":
        return <IconCoins size={size} color={color} />;
      case "receipt":
        return <IconReceipt size={size} color={color} />;
      case "building":
        return <IconBuilding size={size} color={color} />;
      case "support":
        return <IconHelpCircle size={size} color={color} />;
      case "bar-chart":
        return <IconBarChart3 size={size} color={color} />;
      case "wallet":
        return <IconWallet size={size} color={color} />;
      case "sliders":
        return <IconSliders size={size} color={color} />;
      case "key":
        return <IconKey size={size} color={color} />;
      case "mail":
        return <IconMail size={size} color={color} />;
      case "send":
        return <IconSend size={size} color={color} />;
      case "notifications":
        return <IconBell size={size} color={color} />;
      default:
        return <IconFileText size={size} color={color} />;
    }
  };

  const avatarInitials = resolveInitials(displayName, roleName);

  return (
    <Modal
      transparent
      statusBarTranslucent
      visible={visible}
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.overlayContainer}>
        {/* Backdrop overlay */}
        <Animated.View
          style={[
            styles.backdrop,
            {
              opacity: fadeAnim
            }
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityLabel="Close navigation menu"
          />
        </Animated.View>

        {/* Slide-in Drawer Container */}
        <Animated.View
          style={[
            styles.drawerContainer,
            {
              width: DRAWER_WIDTH,
              paddingTop: topPadding,
              paddingBottom: Math.max(14, insets.bottom + 8),
              transform: [{ translateX: slideAnim }]
            }
          ]}
        >
          {/* Pinned Top Brand Header */}
          <View style={styles.drawerHeader}>
            <View style={styles.drawerBrandRow}>
              <Image
                source={require("../../../assets/careganga-mark.png")}
                accessibilityLabel="CareGanga Foundation Logo"
                style={styles.drawerLogo}
              />
              <View>
                <View style={styles.drawerBrandTitleRow}>
                  <Text style={styles.drawerBrandCare}>CAREGANGA</Text>
                </View>
                <Text style={styles.drawerBrandSub}>FOUNDATION</Text>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close navigation drawer"
              onPress={onClose}
              style={styles.drawerCloseButton}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <IconClose size={17} color="#CBD5E1" />
            </Pressable>
          </View>

          {/* Pinned Sidebar Search Input */}
          <View style={styles.sidebarSearchWrap}>
            <View style={styles.sidebarSearchBox}>
              <IconSearch size={15} color="#94A3B8" />
              <TextInput
                style={styles.sidebarSearchInput}
                placeholder="Search menu..."
                placeholderTextColor="#94A3B8"
                value={drawerSearchQuery}
                onChangeText={setDrawerSearchQuery}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {drawerSearchQuery.length > 0 && (
                <Pressable
                  onPress={() => setDrawerSearchQuery("")}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={styles.searchClearButton}
                  accessibilityLabel="Clear search text"
                >
                  <IconClose size={13} color="#94A3B8" />
                </Pressable>
              )}
            </View>
          </View>

          {/* Scrollable Navigation Groups matching exact Web Admin hierarchy */}
          <ScrollView
            style={styles.navScroll}
            contentContainerStyle={styles.navScrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {groupedSections.length > 0 ? (
              groupedSections.map(grp => (
                <View key={grp.category} style={styles.groupContainer}>
                  {grp.heading && <Text style={styles.groupTitle}>{grp.category}</Text>}
                  {grp.entries.map(entry => {
                    if (entry.kind === "item") {
                      const mod = entry.item;
                      const isActive = resolvedActiveKey === mod.key;
                      return (
                        <Pressable
                          key={mod.key}
                          accessibilityRole="button"
                          accessibilityLabel={mod.title}
                          onPress={() => {
                            onClose();
                            mod.onOpen();
                          }}
                          style={({ pressed }) => [
                            styles.navItem,
                            pressed && !isActive && styles.navItemPressed,
                            isActive && styles.navItemActive
                          ]}
                        >
                          {renderModuleIcon(mod.iconName, isActive)}
                          <Text
                            style={[styles.navItemLabel, isActive && styles.navItemLabelActive]}
                            numberOfLines={2}
                          >
                            {mod.title}
                          </Text>
                        </Pressable>
                      );
                    }

                    const isExpanded =
                      Boolean(needle) ||
                      (expandedOverrides[entry.key] ?? entry.selected);

                    return (
                      <View key={entry.key}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={entry.label}
                          accessibilityState={{ expanded: isExpanded }}
                          onPress={() => {
                            if (needle) return;
                            setExpandedOverrides(prev => ({
                              ...prev,
                              [entry.key]: !isExpanded
                            }));
                          }}
                          style={({ pressed }) => [
                            styles.navItem,
                            pressed && !entry.selected && styles.navItemPressed,
                            entry.selected && styles.navItemSubmenuSelected
                          ]}
                        >
                          {renderModuleIcon(entry.iconName, entry.selected)}
                          <Text
                            style={[
                              styles.navItemLabel,
                              entry.selected && styles.navItemLabelActive
                            ]}
                            numberOfLines={2}
                          >
                            {entry.label}
                          </Text>
                          {isExpanded ? (
                            <IconChevronDown
                              size={15}
                              color={entry.selected ? "#FFFFFF" : "#94A3B8"}
                            />
                          ) : (
                            <IconChevronRight
                              size={15}
                              color={entry.selected ? "#FFFFFF" : "#94A3B8"}
                            />
                          )}
                        </Pressable>

                        {isExpanded && (
                          <View style={styles.submenuChildrenWrap}>
                            {entry.children.map(child => {
                              const childActive = resolvedActiveKey === child.key;
                              return (
                                <Pressable
                                  key={child.key}
                                  accessibilityRole="button"
                                  accessibilityLabel={child.title}
                                  onPress={() => {
                                    onClose();
                                    child.onOpen();
                                  }}
                                  style={({ pressed }) => [
                                    styles.navItemNested,
                                    pressed && !childActive && styles.navItemPressed,
                                    childActive && styles.navItemActive
                                  ]}
                                >
                                  {renderModuleIcon(child.iconName, childActive, 16)}
                                  <Text
                                    style={[
                                      styles.navItemNestedLabel,
                                      childActive && styles.navItemLabelActive
                                    ]}
                                    numberOfLines={2}
                                  >
                                    {child.title}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              ))
            ) : (
              <View style={styles.noResultsBox}>
                <Text style={styles.noResultsTitle}>No matching menu items</Text>
                <Text style={styles.noResultsSubtitle}>
                  No authorized navigation destinations match &quot;{drawerSearchQuery}&quot;.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setDrawerSearchQuery("")}
                  style={styles.noResultsClearBtn}
                >
                  <Text style={styles.noResultsClearText}>Clear Search</Text>
                </Pressable>
              </View>
            )}
          </ScrollView>

          {/* Pinned Bottom Admin Profile & Logout Footer */}
          <View style={styles.drawerFooter}>
            <View style={styles.footerProfileRow}>
              <View style={styles.footerAvatarBadge}>
                <Text style={styles.footerAvatarText}>{avatarInitials}</Text>
              </View>
              <View style={styles.footerProfileMeta}>
                <Text style={styles.footerRoleText} numberOfLines={1}>
                  {roleName?.trim() || "Staff Member"}
                </Text>
                <Text style={styles.footerNameText} numberOfLines={1}>
                  {displayName?.trim() || roleName?.trim() || "Staff Member"}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Sign out of account"
                onPress={() => {
                  onClose();
                  onSignOut();
                }}
                style={({ pressed }) => [
                  styles.footerLogoutIconBtn,
                  pressed && styles.footerLogoutIconBtnPressed
                ]}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <IconLogOut size={18} color="#FCA5A5" />
              </Pressable>
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlayContainer: {
    flex: 1,
    flexDirection: "row"
  },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15, 23, 42, 0.65)"
  },
  drawerContainer: {
    height: "100%",
    backgroundColor: "#0F172A",
    borderTopRightRadius: 18,
    borderBottomRightRadius: 18,
    shadowColor: "#000",
    shadowOffset: { width: 6, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 18,
    elevation: 20,
    paddingHorizontal: 14
  },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: "#1E293B"
  },
  drawerBrandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  drawerLogo: {
    width: 34,
    height: 34,
    borderRadius: 10,
    resizeMode: "contain"
  },
  drawerBrandTitleRow: {
    flexDirection: "row",
    alignItems: "center"
  },
  drawerBrandCare: {
    fontSize: 14,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.6
  },
  drawerBrandSub: {
    fontSize: 10,
    fontWeight: "700",
    color: "#94A3B8",
    letterSpacing: 1.4,
    marginTop: 1
  },
  drawerCloseButton: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1E293B"
  },
  sidebarSearchWrap: {
    marginTop: 12,
    marginBottom: 8
  },
  sidebarSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1E293B",
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 38,
    gap: 8,
    borderWidth: 1,
    borderColor: "#334155"
  },
  sidebarSearchInput: {
    flex: 1,
    fontSize: 13,
    color: "#FFFFFF",
    paddingVertical: 0
  },
  searchClearButton: {
    padding: 4
  },
  navScroll: {
    flex: 1
  },
  navScrollContent: {
    paddingTop: 4,
    paddingBottom: 12
  },
  groupContainer: {
    marginBottom: 12
  },
  groupTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94A3B8",
    letterSpacing: 0.88,
    textTransform: "uppercase",
    marginTop: 4,
    marginBottom: 6,
    paddingHorizontal: 8
  },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 9,
    gap: 10,
    marginBottom: 2
  },
  navItemPressed: {
    backgroundColor: "#1E293B"
  },
  navItemActive: {
    backgroundColor: "#2563EB"
  },
  navItemSubmenuSelected: {
    backgroundColor: "#1E3A8A"
  },
  navItemLabel: {
    fontSize: 13.5,
    fontWeight: "500",
    color: "#CBD5E1",
    flex: 1,
    lineHeight: 18
  },
  navItemLabelActive: {
    color: "#FFFFFF",
    fontWeight: "700"
  },
  submenuChildrenWrap: {
    marginLeft: 16,
    paddingLeft: 10,
    borderLeftWidth: 1,
    borderLeftColor: "#334155",
    marginTop: 2,
    marginBottom: 4
  },
  navItemNested: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 7.5,
    paddingHorizontal: 10,
    borderRadius: 8,
    gap: 9,
    marginBottom: 2
  },
  navItemNestedLabel: {
    fontSize: 13,
    fontWeight: "500",
    color: "#CBD5E1",
    flex: 1,
    lineHeight: 17
  },
  noResultsBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
    paddingHorizontal: 12
  },
  noResultsTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
    marginBottom: 4
  },
  noResultsSubtitle: {
    fontSize: 12,
    color: "#94A3B8",
    textAlign: "center",
    marginBottom: 12
  },
  noResultsClearBtn: {
    backgroundColor: "#2563EB",
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 8
  },
  noResultsClearText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  drawerFooter: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: "#1E293B"
  },
  footerProfileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#1E293B",
    borderRadius: 11,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: "#334155"
  },
  footerAvatarBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center"
  },
  footerAvatarText: {
    fontSize: 12.5,
    fontWeight: "800",
    color: "#FFFFFF"
  },
  footerProfileMeta: {
    flex: 1,
    minWidth: 0
  },
  footerRoleText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF"
  },
  footerNameText: {
    fontSize: 11.5,
    fontWeight: "500",
    color: "#94A3B8",
    marginTop: 1
  },
  footerLogoutIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(239, 68, 68, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.3)"
  },
  footerLogoutIconBtnPressed: {
    backgroundColor: "rgba(239, 68, 68, 0.25)"
  }
});
