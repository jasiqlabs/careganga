import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { File, Paths } from "expo-file-system";
import * as Crypto from "expo-crypto";
import { identityRequest } from "../identity-access/http-client";
import { NativeCustomDropdown } from "../../shared/native-custom-dropdown";
import {
  IconCheckCircle,
  IconChevronDown,
  IconChevronRight,
  IconClose,
  IconFileText,
  IconRefresh
} from "../dashboard/dashboard-icons";
import { NativeCmsMediaUploader, type CmsPlacement } from "./native-cms-media-uploader";

type Section = { kind: string; order: number; fields: Record<string, unknown> };
type Draft = {
  kind: string;
  slug: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  sections: Section[];
  assets: CmsPlacement[];
};
type Detail = {
  pageRef: string;
  kind: string;
  slug: string;
  version: number;
  revisionRef: string;
  status: string;
  approvalCaseRef: string | null;
  title: string;
  seoTitle: string;
  seoDescription: string;
  canonicalPath: string;
  sections: Section[];
  assets: CmsPlacement[];
  bundledAssets?: { key: string; role: string; order: number; altText: string }[];
  publicationStatus: string;
  scheduledAt: string | null;
};

type Props = {
  token: string;
  selected: Detail;
  canManage: boolean;
  canPublish: boolean;
  onReload: (pageRef: string) => Promise<void>;
  onBack: () => void;
  onExpired: () => void;
};

const IMPACT_GROUPS = [
  "HERO",
  "PILLARS",
  "STATS",
  "GROWTH",
  "GEOGRAPHY",
  "BREAKDOWN",
  "FOCUS",
  "STORIES",
  "UPDATES",
  "CTA"
] as const;

const GROUP_DEFAULT_HEADINGS: Record<string, string> = {
  HERO: "Real People. Real Stories.",
  PILLARS: "Our Pillars of Action",
  STATS: "Impact Statistics",
  GROWTH: "Impact Growth",
  GEOGRAPHY: "Geographical Reach",
  BREAKDOWN: "Impact by Category",
  FOCUS: "Key Impact Areas",
  STORIES: "Success Stories",
  UPDATES: "Latest Updates",
  CTA: "Be a Part of Our Impact"
};

const VALID_CTA_PATHS = [
  { value: "/", label: "Home (/)" },
  { value: "/about", label: "About (/about)" },
  { value: "/our-impact", label: "Our Impact (/our-impact)" },
  { value: "/healthcare", label: "Healthcare (/healthcare)" },
  { value: "/gallery", label: "Gallery (/gallery)" },
  { value: "/ngo-information", label: "NGO Information (/ngo-information)" },
  { value: "/contact", label: "Contact (/contact)" }
];

const BREAKDOWN_COLORS = ["#15803D", "#2563EB", "#EAB308", "#DC2626", "#7C3AED", "#0D9488"];

const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const numStr = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? String(v) : "";
const items = (v: unknown) =>
  Array.isArray(v)
    ? (v.filter(x => !!x && typeof x === "object" && !Array.isArray(x)) as Record<
        string,
        unknown
      >[])
    : [];

function normalizeSections(existing: Section[]): Section[] {
  const map = new Map<string, Section>();
  for (const s of existing) {
    if (s.kind === "IMPACT_GROUP" && typeof s.fields?.group === "string") {
      map.set(s.fields.group, s);
    }
  }
  return IMPACT_GROUPS.map((g, i) => {
    const found = map.get(g);
    if (!found) {
      return {
        kind: "IMPACT_GROUP",
        order: i,
        fields: {
          group: g,
          heading: GROUP_DEFAULT_HEADINGS[g] ?? g,
          intro: "",
          source: "CareGanga Foundation",
          asOfDate: today(),
          items: []
        }
      };
    }
    return {
      kind: "IMPACT_GROUP",
      order: i,
      fields: {
        ...found.fields,
        group: g,
        heading: str(found.fields.heading) || GROUP_DEFAULT_HEADINGS[g] || g,
        asOfDate: str(found.fields.asOfDate) || today(),
        items: Array.isArray(found.fields.items) ? found.fields.items : []
      }
    };
  });
}

function toPayload(d: Draft) {
  return {
    kind: "IMPACT",
    slug: d.slug || "our-impact",
    title: d.title.trim() || "Our Impact",
    seoTitle: d.seoTitle.trim() || d.title.trim() || "Our Impact",
    seoDescription: d.seoDescription,
    canonicalPath: "/our-impact",
    sections: d.sections.map((s, i) => {
      const fields = { ...s.fields };
      const g = str(fields.group);
      const list = items(fields.items);
      if (
        !["GROWTH", "GEOGRAPHY", "BREAKDOWN"].includes(g) &&
        list.length > 0 &&
        str(fields.source).trim().length < 3
      ) {
        fields.source = "CareGanga Foundation";
      }
      const lbl = str(fields.ctaLabel).trim();
      const p = str(fields.ctaPath).trim();
      if (!lbl && !p) {
        delete fields.ctaLabel;
        delete fields.ctaPath;
      } else {
        fields.ctaLabel = lbl;
        fields.ctaPath = p;
      }
      return { ...s, order: i, fields };
    }),
    assets: d.assets
  };
}

async function cmsApi<T>(
  token: string,
  path: string,
  method: "GET" | "PUT" | "POST" = "GET",
  body?: Record<string, unknown>
): Promise<T> {
  const response = await identityRequest("/api/cms/" + path, {
    method,
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + token,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  if (!response.ok) {
    const data: unknown = await response.json().catch(() => null);
    const msg =
      data && typeof data === "object" && "message" in data && typeof data.message === "string"
        ? data.message
        : response.status === 409
          ? "The page changed on the server. Refresh before retrying."
          : "The website operation could not be confirmed.";
    throw Object.assign(new Error(msg), { status: response.status });
  }
  return response.json() as Promise<T>;
}

export function NativeImpactPageEditor({
  token,
  selected,
  canManage,
  canPublish,
  onReload,
  onBack,
  onExpired
}: Props) {
  const initialDraft = useMemo<Draft>(
    () => ({
      kind: "IMPACT",
      slug: selected.slug,
      title: selected.title,
      seoTitle: selected.seoTitle,
      seoDescription: selected.seoDescription,
      sections: normalizeSections(selected.sections),
      assets: selected.assets
    }),
    [selected]
  );

  const [draft, setDraft] = useState<Draft>(initialDraft);
  const baseline = useRef<string>(JSON.stringify(toPayload(initialDraft)));
  useEffect(() => {
    setDraft(initialDraft);
    baseline.current = JSON.stringify(toPayload(initialDraft));
  }, [initialDraft]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mediaBusy, setMediaBusy] = useState(false);
  const [showDisable, setShowDisable] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState("");
  const [showSeo, setShowSeo] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [viewImageOpen, setViewImageOpen] = useState(false);

  // Accordion open state: Section 1 (Header) open by default for fast access
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    HERO: true,
    PILLARS: true,
    STATS: true,
    GROWTH: false,
    GEOGRAPHY: false,
    BREAKDOWN: false,
    FOCUS: true,
    STORIES: true,
    UPDATES: true,
    CTA: false
  });
  const toggleSection = (key: string) =>
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));

  // Authenticated Hero image preview cache
  const [heroPreviewUri, setHeroPreviewUri] = useState<string | null>(null);
  const [heroPreviewLoading, setHeroPreviewLoading] = useState(false);

  const unsaved = useMemo(
    () => JSON.stringify(toPayload(draft)) !== baseline.current,
    [draft]
  );
  const isLive = selected.publicationStatus === "EFFECTIVE";
  const isScheduled =
    Boolean(selected.scheduledAt) || selected.publicationStatus === "SCHEDULED";
  const isSubmitted = selected.status === "SUBMITTED";
  const isDraft = selected.status === "DRAFT";
  const editable = canManage && isDraft && !busy && !mediaBusy;

  const getSec = (group: string) => draft.sections.find(s => s.fields.group === group);
  const groupIndex = (group: string) =>
    Math.max(
      0,
      draft.sections.findIndex(s => s.fields.group === group)
    );

  const heroOrder = groupIndex("HERO");
  const heroAsset = draft.assets.find(a => a.role === "IMPACT" && a.order === heroOrder);
  const heroBundled = selected.bundledAssets?.find(
    a => a.role === "IMPACT" && a.order === heroOrder
  );
  const heroPreviewKey = heroAsset
    ? `media:${heroAsset.fileRef}`
    : heroBundled
      ? `release:${heroBundled.key}`
      : null;

  useEffect(() => {
    let active = true;
    let cachedFile: File | null = null;
    if (!heroPreviewKey) {
      setHeroPreviewUri(null);
      return;
    }
    const loadPreview = async () => {
      setHeroPreviewLoading(true);
      try {
        const isRelease = heroPreviewKey.startsWith("release:");
        const refId = heroPreviewKey.slice(heroPreviewKey.indexOf(":") + 1);
        const path = isRelease
          ? `/api/cms/release-media/preview/${encodeURIComponent(refId)}`
          : `/api/cms/media/preview/${encodeURIComponent(refId)}`;
        const response = await identityRequest(path, {
          method: "GET",
          cache: "no-store",
          headers: { Authorization: "Bearer " + token }
        });
        if (!response.ok) {
          if (active) setHeroPreviewUri(null);
          return;
        }
        const mime = response.headers.get("content-type")?.split(";")[0]?.trim() || "image/jpeg";
        const suffix = mime === "image/png" ? ".png" : mime === "image/webp" ? ".webp" : ".jpg";
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.length < 1) {
          if (active) setHeroPreviewUri(null);
          return;
        }
        cachedFile = new File(Paths.cache, `careganga-impact-hero-${Crypto.randomUUID()}${suffix}`);
        cachedFile.create();
        await cachedFile.write(bytes);
        if (active) setHeroPreviewUri(cachedFile.uri);
      } catch {
        if (active) setHeroPreviewUri(null);
      } finally {
        if (active) setHeroPreviewLoading(false);
      }
    };
    void loadPreview();
    return () => {
      active = false;
      try {
        cachedFile?.delete();
      } catch {
        // ignore cleanup error
      }
    };
  }, [heroPreviewKey, token]);

  const setGroupField = (group: string, key: string, value: unknown) => {
    setDraft(d => ({
      ...d,
      sections: d.sections.map(s =>
        s.fields.group === group ? { ...s, fields: { ...s.fields, [key]: value } } : s
      )
    }));
  };

  const addItem = (group: string, starter: Record<string, unknown>) => {
    setDraft(d => ({
      ...d,
      sections: d.sections.map(s => {
        if (s.fields.group !== group) return s;
        const cur = items(s.fields.items);
        if (cur.length >= 16) return s;
        return { ...s, fields: { ...s.fields, items: [...cur, starter] } };
      })
    }));
  };

  const updateItem = (group: string, idx: number, patch: Record<string, unknown>) => {
    setDraft(d => ({
      ...d,
      sections: d.sections.map(s => {
        if (s.fields.group !== group) return s;
        const cur = items(s.fields.items);
        return {
          ...s,
          fields: {
            ...s.fields,
            items: cur.map((r, i) => (i === idx ? { ...r, ...patch } : r))
          }
        };
      })
    }));
  };

  const removeItem = (group: string, idx: number) => {
    setDraft(d => ({
      ...d,
      sections: d.sections.map(s => {
        if (s.fields.group !== group) return s;
        return {
          ...s,
          fields: {
            ...s.fields,
            items: items(s.fields.items).filter((_, i) => i !== idx)
          }
        };
      })
    }));
  };

  const validateSubmit = (): string | null => {
    if (draft.title.trim().length < 3) return "Page title must be at least 3 characters.";
    const curToday = today();
    for (const s of draft.sections) {
      const f = s.fields;
      const g = str(f.group);
      const list = items(f.items);
      if (str(f.heading).trim().length < 3) {
        return `${g}: Heading must be at least 3 characters.`;
      }
      if (
        ["GROWTH", "GEOGRAPHY", "BREAKDOWN"].includes(g) &&
        list.length > 0 &&
        str(f.source).trim().length < 3
      ) {
        return `${g}: Data Source is required when items are added (min 3 characters).`;
      }
      const asOf = str(f.asOfDate);
      if (!asOf || asOf > curToday) return `${g}: As-of date must be today or earlier.`;
      if (g === "BREAKDOWN" && f.claimsFullBreakdown === true) {
        const total = list.reduce(
          (sum, it) => sum + (typeof it.percentage === "number" ? it.percentage : 0),
          0
        );
        if (Math.abs(total - 100) > 0.001) {
          return `Impact by Category: Percentages must total 100% (currently ${total}%).`;
        }
      }
      if (g === "HERO" || g === "CTA") {
        const hasL = str(f.ctaLabel).trim().length > 0;
        const hasP = str(f.ctaPath).trim().length > 0;
        if (hasL !== hasP) {
          return `${g}: Provide both button label and button link, or leave both empty.`;
        }
        if (hasL && str(f.ctaLabel).trim().length < 2) {
          return `${g}: Button label must be at least 2 characters.`;
        }
      }
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        if (str(it.title).trim().length < 2) {
          return `${g} item ${i + 1}: Title must be at least 2 characters.`;
        }
        if (g === "STORIES" && it.consentConfirmed !== true) {
          return `Success Stories item ${i + 1}: Please confirm consent before submitting.`;
        }
        if (g === "GEOGRAPHY" && (it.latitude !== undefined) !== (it.longitude !== undefined)) {
          return `Geographical Reach item ${i + 1}: Provide both Latitude and Longitude for a map pin, or leave both empty.`;
        }
      }
    }
    return null;
  };

  const run = async (path: string, method: "PUT" | "POST", body: Record<string, unknown>) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await cmsApi<{ confirmed: boolean; status?: string }>(token, path, method, {
        requestKey: Crypto.randomUUID(),
        ...body
      });
      if (!res.confirmed) throw Error("Server did not confirm this change.");
      setNotice("Confirmed: " + str(res.status).replaceAll("_", " "));
      setShowDisable(false);
      setWithdrawReason("");
      await onReload(selected.pageRef);
    } catch (e) {
      const err = e as { status?: number; message?: string };
      if (err.status === 401) {
        onExpired();
        return;
      }
      setError(err.message ?? "Operation failed.");
    } finally {
      setBusy(false);
    }
  };

  const confirmPublish = () => {
    if (!selected.approvalCaseRef) return;
    Alert.alert(
      "Publish Changes",
      "Publish this revision to the live /our-impact page?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Publish",
          onPress: () =>
            void run(`pages/${selected.pageRef}/publish`, "POST", {
              expectedVersion: selected.version,
              caseRef: selected.approvalCaseRef
            })
        }
      ]
    );
  };

  const heroSec = getSec("HERO");
  const pillarsSec = getSec("PILLARS");
  const statsSec = getSec("STATS");
  const growthSec = getSec("GROWTH");
  const geoSec = getSec("GEOGRAPHY");
  const bdSec = getSec("BREAKDOWN");
  const focusSec = getSec("FOCUS");
  const storiesSec = getSec("STORIES");
  const updatesSec = getSec("UPDATES");
  const ctaSec = getSec("CTA");

  const statCount = items(statsSec?.fields.items).length;
  const focusCount = items(focusSec?.fields.items).length;
  const storyCount = items(storiesSec?.fields.items).length;
  const updateCount = items(updatesSec?.fields.items).length;
  const mapPins = items(geoSec?.fields.items).filter(
    x => typeof x.latitude === "number" && typeof x.longitude === "number"
  ).length;

  const renderSectionHeader = (
    step: number,
    groupKey: string,
    title: string,
    desc: string,
    action?: React.ReactNode
  ) => {
    const isOpen = !!openSections[groupKey];
    return (
      <View style={styles.sectionHeadWrap}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
          onPress={() => toggleSection(groupKey)}
          style={styles.sectionToggleBtn}
        >
          <View style={styles.stepBadge}>
            <Text style={styles.stepNum}>{step}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{title}</Text>
            <Text style={styles.cardSub}>{desc}</Text>
          </View>
          {isOpen ? (
            <IconChevronDown size={18} color="#64748B" />
          ) : (
            <IconChevronRight size={18} color="#64748B" />
          )}
        </Pressable>
        {isOpen && action ? <View style={styles.sectionActionRow}>{action}</View> : null}
      </View>
    );
  };

  return (
    <View style={styles.root}>
      {/* Module Header Card */}
      <View style={styles.headerCard}>
        <View style={styles.headerRow}>
          <View style={styles.headerIcon}>
            <IconFileText size={20} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Our Impact Page</Text>
            <Text style={styles.headerSub}>
              Everything on the public Our Impact page. Changes go live for visitors who open the
              page after you publish.
            </Text>
          </View>
        </View>
        <View style={styles.headerActions}>
          <View
            style={[
              styles.badge,
              isLive ? styles.badgeLive : isSubmitted ? styles.badgeReview : styles.badgeDraft
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                isLive
                  ? styles.badgeTextLive
                  : isSubmitted
                    ? styles.badgeTextReview
                    : styles.badgeTextDraft
              ]}
            >
              {isLive
                ? "Live on Website"
                : isScheduled
                  ? "Scheduled"
                  : isSubmitted
                    ? "Awaiting Publish"
                    : "Draft"}
            </Text>
          </View>
          {canPublish && (isLive || isScheduled) && (
            <Pressable
              style={[styles.btn, styles.btnDanger]}
              disabled={busy}
              onPress={() => setShowDisable(v => !v)}
            >
              <Text style={styles.btnDangerText}>Disable Page</Text>
            </Pressable>
          )}
          {canPublish && isSubmitted && selected.approvalCaseRef && !isLive && (
            <Pressable
              style={[styles.btn, styles.btnSuccess, unsaved && styles.disabled]}
              disabled={busy || unsaved}
              onPress={confirmPublish}
            >
              <Text style={styles.btnSuccessText}>Enable &amp; Publish</Text>
            </Pressable>
          )}
          <Pressable
            style={styles.btn}
            disabled={busy}
            onPress={() => setPreviewOpen(true)}
          >
            <Text style={styles.btnText}>Live Preview</Text>
          </Pressable>
          <Pressable
            style={[styles.btn, styles.iconBtn]}
            disabled={busy}
            onPress={() => void onReload(selected.pageRef)}
            accessibilityLabel="Refresh from server"
          >
            <IconRefresh size={16} color="#0F172A" />
          </Pressable>
          <Pressable style={styles.btn} disabled={busy} onPress={onBack}>
            <Text style={styles.btnText}>All Pages</Text>
          </Pressable>
        </View>
      </View>

      {!!error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}
      {!!notice && (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}

      {/* Disable Page Confirmation Box */}
      {showDisable && canPublish && (isLive || isScheduled) && (
        <View style={[styles.card, { borderColor: "#FECACA", backgroundColor: "#FEF2F2" }]}>
          <Text style={[styles.cardTitle, { color: "#991B1B" }]}>
            Disable Public Our Impact Page
          </Text>
          <TextInput
            style={styles.input}
            value={withdrawReason}
            onChangeText={setWithdrawReason}
            placeholder="Reason for hiding page (min 8 characters)"
            placeholderTextColor="#94A3B8"
          />
          <Pressable
            style={[
              styles.btn,
              styles.btnDanger,
              withdrawReason.trim().length < 8 && styles.disabled
            ]}
            disabled={busy || withdrawReason.trim().length < 8}
            onPress={() =>
              void run(`pages/${selected.pageRef}/withdraw`, "POST", {
                expectedVersion: selected.version,
                reason: withdrawReason
              })
            }
          >
            <Text style={styles.btnDangerText}>Confirm Disable</Text>
          </Pressable>
        </View>
      )}

      {/* Revision Lock Banner */}
      {!isDraft && canManage && (
        <View style={[styles.card, { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }]}>
          <Text style={styles.lockBannerText}>
            Editing locked on current {selected.status.toLowerCase()} revision. Start a new draft
            revision to make changes while keeping the live page unchanged.
          </Text>
          <Pressable
            style={[styles.btn, styles.btnPrimary]}
            disabled={busy}
            onPress={() =>
              void run(`pages/${selected.pageRef}/draft`, "PUT", {
                content: toPayload(draft),
                expectedVersion: selected.version
              })
            }
          >
            <Text style={styles.btnPrimaryText}>Start New Draft Revision</Text>
          </Pressable>
        </View>
      )}

      {/* Page Facts & SEO Summary Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Page Facts</Text>
        <View style={styles.factsList}>
          {(
            [
              ["STAT CARDS", statCount],
              ["KEY IMPACT AREAS", focusCount],
              ["SUCCESS STORIES", storyCount],
              ["LATEST UPDATES", updateCount],
              ["MAP PINS", mapPins]
            ] as const
          ).map(([lbl, val]) => (
            <View key={lbl} style={styles.factsRow}>
              <Text style={styles.factLbl}>{lbl}</Text>
              <Text style={styles.factVal}>{val}</Text>
            </View>
          ))}
        </View>
        <View style={styles.factsDivider} />
        <Text style={styles.pubLabel}>PUBLICATION STATUS</Text>
        <Text style={styles.pubValue}>
          {isLive
            ? "Live on /our-impact"
            : isScheduled
              ? "Scheduled"
              : selected.publicationStatus.replaceAll("_", " ")}
        </Text>
        <Pressable
          style={[styles.btn, styles.seoToggleBtn]}
          onPress={() => setShowSeo(v => !v)}
        >
          <Text style={styles.btnText}>Page Title &amp; SEO</Text>
          <Text style={styles.seoToggleSign}>{showSeo ? "−" : "+"}</Text>
        </Pressable>
        {showSeo && (
          <View style={styles.gap8}>
            <Text style={styles.label}>Page Title</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={draft.title}
              onChangeText={v => setDraft(d => ({ ...d, title: v }))}
            />
            <Text style={styles.label}>SEO Title</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={draft.seoTitle}
              onChangeText={v => setDraft(d => ({ ...d, seoTitle: v }))}
            />
            <Text style={styles.label}>SEO Description</Text>
            <TextInput
              style={[styles.input, styles.multiline, !editable && styles.inputDisabled]}
              multiline
              editable={editable}
              value={draft.seoDescription}
              onChangeText={v => setDraft(d => ({ ...d, seoDescription: v }))}
            />
          </View>
        )}
      </View>

      {/* 1. Header */}
      <View style={styles.card}>
        {renderSectionHeader(
          1,
          "HERO",
          "Header",
          "The eyebrow, headline and intro at the top of the page."
        )}
        {openSections.HERO && (
          <View style={styles.sectionBody}>
            <Text style={styles.label}>Eyebrow</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(heroSec?.fields.eyebrow)}
              placeholder="OUR IMPACT"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("HERO", "eyebrow", v)}
            />
            <Text style={styles.label}>Heading</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(heroSec?.fields.heading)}
              placeholder="Real People. Real Stories."
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("HERO", "heading", v)}
            />
            <Text style={styles.label}>Highlighted words (shown in green)</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(heroSec?.fields.highlight)}
              placeholder="Real Change."
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("HERO", "highlight", v)}
            />
            <Text style={styles.label}>Handwritten quote</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(heroSec?.fields.quote)}
              placeholder="Optional quote"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("HERO", "quote", v)}
            />
            <Text style={styles.label}>Sub-heading</Text>
            <TextInput
              style={[styles.input, styles.multiline, !editable && styles.inputDisabled]}
              multiline
              editable={editable}
              value={str(heroSec?.fields.intro)}
              placeholder="Together we are building a healthier, educated and empowered society..."
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("HERO", "intro", v)}
            />

            {/* Hero Image Box matching Web */}
            <Text style={styles.label}>Hero image</Text>
            <View style={styles.heroMediaBox}>
              <View style={styles.heroPreviewThumb}>
                {heroPreviewLoading ? (
                  <ActivityIndicator color="#2563EB" />
                ) : heroPreviewUri ? (
                  <Image
                    source={{ uri: heroPreviewUri }}
                    accessibilityLabel={heroAsset?.altText ?? heroBundled?.altText ?? "Hero image"}
                    style={styles.heroPreviewImg}
                    resizeMode="cover"
                  />
                ) : (
                  <Text style={styles.emptyHint}>No hero image attached</Text>
                )}
              </View>
              <View style={styles.heroMediaBtns}>
                <Pressable
                  style={[styles.btn, styles.btnPrimary, !editable && styles.disabled]}
                  disabled={!editable}
                  onPress={() => setUploadModalOpen(true)}
                >
                  <Text style={styles.btnPrimaryText}>
                    {heroPreviewUri || heroAsset || heroBundled ? "Replace" : "Upload"}
                  </Text>
                </Pressable>
                {heroPreviewUri && (
                  <Pressable style={styles.btn} onPress={() => setViewImageOpen(true)}>
                    <Text style={styles.btnText}>View</Text>
                  </Pressable>
                )}
                {heroAsset && (
                  <Pressable
                    style={[styles.btn, styles.btnDanger, !editable && styles.disabled]}
                    disabled={!editable}
                    onPress={() =>
                      setDraft(d => ({
                        ...d,
                        assets: d.assets.filter(a => !(a.role === "IMPACT" && a.order === heroOrder))
                      }))
                    }
                  >
                    <Text style={styles.btnDangerText}>Remove</Text>
                  </Pressable>
                )}
              </View>
            </View>

            <Text style={styles.label}>Mobile hero button label</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(heroSec?.fields.ctaLabel)}
              placeholder="Watch Our Journey"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("HERO", "ctaLabel", v)}
            />
            <NativeCustomDropdown
              label="Mobile hero button link"
              value={str(heroSec?.fields.ctaPath)}
              disabled={!editable}
              onChange={v => setGroupField("HERO", "ctaPath", v)}
              options={[{ value: "", label: "Select destination (optional)" }, ...VALID_CTA_PATHS]}
            />
          </View>
        )}
      </View>

      {/* 2. Pillars */}
      <View style={styles.card}>
        {renderSectionHeader(
          2,
          "PILLARS",
          "Pillars",
          "The Educate / Care / Empower / Serve row under the headline.",
          <Pressable
            style={[styles.addBtn, !editable && styles.disabled]}
            disabled={!editable}
            onPress={() => addItem("PILLARS", { title: "", description: "" })}
          >
            <Text style={styles.addBtnText}>+ Add pillar</Text>
          </Pressable>
        )}
        {openSections.PILLARS && (
          <View style={styles.sectionBody}>
            {items(pillarsSec?.fields.items).length === 0 ? (
              <Text style={styles.emptyHint}>
                No pillars added yet. Tap &quot;+ Add pillar&quot; to add one.
              </Text>
            ) : (
              items(pillarsSec?.fields.items).map((it, idx) => (
                <View key={idx} style={styles.repeatRow}>
                  <Text style={styles.label}>Pillar title</Text>
                  <TextInput
                    style={[styles.input, !editable && styles.inputDisabled]}
                    editable={editable}
                    value={str(it.title)}
                    placeholder="e.g. Educate"
                    placeholderTextColor="#94A3B8"
                    onChangeText={v => updateItem("PILLARS", idx, { title: v })}
                  />
                  <Text style={styles.label}>Description</Text>
                  <TextInput
                    style={[styles.input, !editable && styles.inputDisabled]}
                    editable={editable}
                    value={str(it.description)}
                    placeholder="Short description"
                    placeholderTextColor="#94A3B8"
                    onChangeText={v => updateItem("PILLARS", idx, { description: v })}
                  />
                  {editable && (
                    <Pressable style={styles.delBtn} onPress={() => removeItem("PILLARS", idx)}>
                      <Text style={styles.delText}>Remove</Text>
                    </Pressable>
                  )}
                </View>
              ))
            )}
          </View>
        )}
      </View>

      {/* 3. Stat cards */}
      <View style={styles.card}>
        {renderSectionHeader(
          3,
          "STATS",
          "Stat cards",
          "The headline numbers shown at the top of the dashboard.",
          <View style={styles.rowWrap}>
            {editable && (
              <Pressable
                style={styles.btn}
                onPress={() =>
                  void cmsApi<{ fields: Record<string, unknown> | null }>(
                    token,
                    "beneficiary-impact-source"
                  )
                    .then(v => {
                      if (!v.fields) {
                        setError("No verified beneficiary aggregate available yet.");
                        return;
                      }
                      setDraft(d => ({
                        ...d,
                        sections: d.sections.map(s =>
                          s.fields.group === "STATS" ? { ...s, fields: { ...s.fields, ...v.fields } } : s
                        )
                      }));
                      setNotice("Loaded verified beneficiary statistics into draft.");
                    })
                    .catch(() => setError("Could not load verified beneficiary impact."))
                }
              >
                <Text style={styles.btnText}>Use Verified Stats</Text>
              </Pressable>
            )}
            <Pressable
              style={[styles.addBtn, !editable && styles.disabled]}
              disabled={!editable}
              onPress={() => addItem("STATS", { title: "", value: 0, unit: "+", description: "" })}
            >
              <Text style={styles.addBtnText}>+ Add stat card</Text>
            </Pressable>
          </View>
        )}
        {openSections.STATS && (
          <View style={styles.sectionBody}>
            {items(statsSec?.fields.items).length === 0 ? (
              <Text style={styles.emptyHint}>No stat cards added yet.</Text>
            ) : (
              items(statsSec?.fields.items).map((it, idx) => (
                <View key={idx} style={styles.repeatRow}>
                  <Text style={styles.label}>Label</Text>
                  <TextInput
                    style={[styles.input, !editable && styles.inputDisabled]}
                    editable={editable}
                    value={str(it.title)}
                    placeholder="e.g. Lives Impacted"
                    placeholderTextColor="#94A3B8"
                    onChangeText={v => updateItem("STATS", idx, { title: v })}
                  />
                  <Text style={styles.label}>Number</Text>
                  <TextInput
                    style={[styles.input, !editable && styles.inputDisabled]}
                    keyboardType="numeric"
                    editable={editable}
                    value={numStr(it.value)}
                    placeholder="25680"
                    placeholderTextColor="#94A3B8"
                    onChangeText={v =>
                      updateItem("STATS", idx, { value: v === "" ? 0 : Number(v) })
                    }
                  />
                  <Text style={styles.label}>Suffix / Unit</Text>
                  <TextInput
                    style={[styles.input, !editable && styles.inputDisabled]}
                    editable={editable}
                    value={str(it.unit)}
                    placeholder="+"
                    placeholderTextColor="#94A3B8"
                    onChangeText={v => updateItem("STATS", idx, { unit: v })}
                  />
                  <Text style={styles.label}>Sub-text (optional)</Text>
                  <TextInput
                    style={[styles.input, !editable && styles.inputDisabled]}
                    editable={editable}
                    value={str(it.description)}
                    placeholder="Across river-belt communities"
                    placeholderTextColor="#94A3B8"
                    onChangeText={v => updateItem("STATS", idx, { description: v })}
                  />
                  {editable && (
                    <Pressable style={styles.delBtn} onPress={() => removeItem("STATS", idx)}>
                      <Text style={styles.delText}>Remove</Text>
                    </Pressable>
                  )}
                </View>
              ))
            )}
          </View>
        )}
      </View>

      {/* 4. Impact growth chart */}
      <View style={styles.card}>
        {renderSectionHeader(
          4,
          "GROWTH",
          "Impact growth chart",
          "Bar & trend chart on the left of the middle row.",
          <Pressable
            style={[styles.addBtn, !editable && styles.disabled]}
            disabled={!editable}
            onPress={() => {
              const yr = new Date().getFullYear();
              addItem("GROWTH", { title: String(yr), year: yr, value: 0, description: "" });
            }}
          >
            <Text style={styles.addBtnText}>+ Add year</Text>
          </Pressable>
        )}
        {openSections.GROWTH && (
          <View style={styles.sectionBody}>
            <Text style={styles.label}>Title</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(growthSec?.fields.heading)}
              placeholder="Impact Growth"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("GROWTH", "heading", v)}
            />
            <Text style={styles.label}>Caption</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(growthSec?.fields.intro)}
              placeholder="A steady journey of trust"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("GROWTH", "intro", v)}
            />
            <Text style={styles.label}>Data Source</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(growthSec?.fields.source)}
              placeholder="CareGanga Annual Records"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("GROWTH", "source", v)}
            />
            <Text style={styles.label}>As of Date (YYYY-MM-DD)</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(growthSec?.fields.asOfDate)}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("GROWTH", "asOfDate", v)}
            />
            {items(growthSec?.fields.items).map((it, idx) => (
              <View key={idx} style={styles.repeatRow}>
                <Text style={styles.label}>Year</Text>
                <TextInput
                  style={[styles.input, !editable && styles.inputDisabled]}
                  keyboardType="numeric"
                  editable={editable}
                  value={numStr(it.year)}
                  onChangeText={v => {
                    const yr = Number(v) || new Date().getFullYear();
                    updateItem("GROWTH", idx, { year: yr, title: String(yr) });
                  }}
                />
                <Text style={styles.label}>Value</Text>
                <TextInput
                  style={[styles.input, !editable && styles.inputDisabled]}
                  keyboardType="numeric"
                  editable={editable}
                  value={numStr(it.value)}
                  onChangeText={v =>
                    updateItem("GROWTH", idx, { value: v === "" ? 0 : Number(v) })
                  }
                />
                <Text style={styles.label}>Label</Text>
                <TextInput
                  style={[styles.input, !editable && styles.inputDisabled]}
                  editable={editable}
                  value={str(it.title)}
                  placeholder="e.g. 2026"
                  placeholderTextColor="#94A3B8"
                  onChangeText={v => updateItem("GROWTH", idx, { title: v })}
                />
                {editable && (
                  <Pressable style={styles.delBtn} onPress={() => removeItem("GROWTH", idx)}>
                    <Text style={styles.delText}>Remove</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        )}
      </View>

      {/* 5. Geographical reach */}
      <View style={styles.card}>
        {renderSectionHeader(
          5,
          "GEOGRAPHY",
          "Geographical reach",
          "Map shading, pins and the States / Districts / Villages figures.",
          <Pressable
            style={[styles.addBtn, !editable && styles.disabled]}
            disabled={!editable}
            onPress={() =>
              addItem("GEOGRAPHY", { title: "", description: "", level: "HIGH", value: 1 })
            }
          >
            <Text style={styles.addBtnText}>+ Add state / pin</Text>
          </Pressable>
        )}
        {openSections.GEOGRAPHY && (
          <View style={styles.sectionBody}>
            <Text style={styles.label}>Title</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(geoSec?.fields.heading)}
              placeholder="Geographical Reach"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("GEOGRAPHY", "heading", v)}
            />
            <Text style={styles.label}>Data Source</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(geoSec?.fields.source)}
              placeholder="Field Operations"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("GEOGRAPHY", "source", v)}
            />
            <Text style={styles.label}>As of Date (YYYY-MM-DD)</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(geoSec?.fields.asOfDate)}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("GEOGRAPHY", "asOfDate", v)}
            />
            {items(geoSec?.fields.items).map((it, idx) => (
              <View key={idx} style={styles.repeatRow}>
                <Text style={styles.label}>State / Region / Figure</Text>
                <TextInput
                  style={[styles.input, !editable && styles.inputDisabled]}
                  editable={editable}
                  value={str(it.title)}
                  placeholder="e.g. West Bengal or States"
                  placeholderTextColor="#94A3B8"
                  onChangeText={v => updateItem("GEOGRAPHY", idx, { title: v })}
                />
                <NativeCustomDropdown
                  label="Level"
                  value={str(it.level) || "HIGH"}
                  disabled={!editable}
                  onChange={v => updateItem("GEOGRAPHY", idx, { level: v })}
                  options={[
                    { value: "HIGH", label: "High Impact" },
                    { value: "MEDIUM", label: "Medium" },
                    { value: "EXPANDING", label: "Expanding" }
                  ]}
                />
                <Text style={styles.label}>Count (optional)</Text>
                <TextInput
                  style={[styles.input, !editable && styles.inputDisabled]}
                  keyboardType="numeric"
                  editable={editable}
                  value={numStr(it.value)}
                  onChangeText={v =>
                    updateItem("GEOGRAPHY", idx, {
                      value: v === "" ? undefined : Number(v)
                    })
                  }
                />
                <Text style={styles.label}>Latitude (pin)</Text>
                <TextInput
                  style={[styles.input, !editable && styles.inputDisabled]}
                  keyboardType="numeric"
                  editable={editable}
                  value={numStr(it.latitude)}
                  placeholder="22.57"
                  placeholderTextColor="#94A3B8"
                  onChangeText={v =>
                    updateItem("GEOGRAPHY", idx, {
                      latitude: v === "" ? undefined : Number(v)
                    })
                  }
                />
                <Text style={styles.label}>Longitude (pin)</Text>
                <TextInput
                  style={[styles.input, !editable && styles.inputDisabled]}
                  keyboardType="numeric"
                  editable={editable}
                  value={numStr(it.longitude)}
                  placeholder="88.36"
                  placeholderTextColor="#94A3B8"
                  onChangeText={v =>
                    updateItem("GEOGRAPHY", idx, {
                      longitude: v === "" ? undefined : Number(v)
                    })
                  }
                />
                {editable && (
                  <Pressable style={styles.delBtn} onPress={() => removeItem("GEOGRAPHY", idx)}>
                    <Text style={styles.delText}>Remove</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        )}
      </View>

      {/* 6. Impact by category */}
      <View style={styles.card}>
        {renderSectionHeader(
          6,
          "BREAKDOWN",
          "Impact by category",
          "The donut chart on the right of the middle row.",
          <Pressable
            style={[styles.addBtn, !editable && styles.disabled]}
            disabled={!editable}
            onPress={() => addItem("BREAKDOWN", { title: "", percentage: 0, description: "" })}
          >
            <Text style={styles.addBtnText}>+ Add category</Text>
          </Pressable>
        )}
        {openSections.BREAKDOWN && (
          <View style={styles.sectionBody}>
            <Text style={styles.label}>Title</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(bdSec?.fields.heading)}
              placeholder="Impact by Category"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("BREAKDOWN", "heading", v)}
            />
            <Text style={styles.label}>Data Source</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(bdSec?.fields.source)}
              placeholder="Program Reports"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("BREAKDOWN", "source", v)}
            />
            <Text style={styles.label}>As of Date (YYYY-MM-DD)</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(bdSec?.fields.asOfDate)}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("BREAKDOWN", "asOfDate", v)}
            />
            <Pressable
              disabled={!editable}
              onPress={() =>
                setGroupField(
                  "BREAKDOWN",
                  "claimsFullBreakdown",
                  !(bdSec?.fields.claimsFullBreakdown === true)
                )
              }
              style={styles.checkRow}
            >
              <Text style={styles.btnText}>
                {bdSec?.fields.claimsFullBreakdown === true ? "☑" : "☐"} Complete 100% breakdown
              </Text>
            </Pressable>
            {items(bdSec?.fields.items).map((it, idx) => (
              <View key={idx} style={styles.repeatRow}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <View
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: 7,
                      backgroundColor: BREAKDOWN_COLORS[idx % BREAKDOWN_COLORS.length]
                    }}
                  />
                  <Text style={styles.label}>Category Label</Text>
                </View>
                <TextInput
                  style={[styles.input, !editable && styles.inputDisabled]}
                  editable={editable}
                  value={str(it.title)}
                  placeholder="e.g. Healthcare"
                  placeholderTextColor="#94A3B8"
                  onChangeText={v => updateItem("BREAKDOWN", idx, { title: v })}
                />
                <Text style={styles.label}>Percent (%)</Text>
                <TextInput
                  style={[styles.input, !editable && styles.inputDisabled]}
                  keyboardType="numeric"
                  editable={editable}
                  value={numStr(it.percentage)}
                  onChangeText={v =>
                    updateItem("BREAKDOWN", idx, { percentage: v === "" ? 0 : Number(v) })
                  }
                />
                <Text style={styles.label}>Notes (optional)</Text>
                <TextInput
                  style={[styles.input, !editable && styles.inputDisabled]}
                  editable={editable}
                  value={str(it.description)}
                  placeholder="Brief context"
                  placeholderTextColor="#94A3B8"
                  onChangeText={v => updateItem("BREAKDOWN", idx, { description: v })}
                />
                {editable && (
                  <Pressable style={styles.delBtn} onPress={() => removeItem("BREAKDOWN", idx)}>
                    <Text style={styles.delText}>Remove</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        )}
      </View>

      {/* 7. Key impact areas */}
      <View style={styles.card}>
        {renderSectionHeader(
          7,
          "FOCUS",
          "Key impact areas",
          "The four cards at the bottom left.",
          <Pressable
            style={[styles.addBtn, !editable && styles.disabled]}
            disabled={!editable}
            onPress={() => addItem("FOCUS", { title: "", description: "" })}
          >
            <Text style={styles.addBtnText}>+ Add impact area</Text>
          </Pressable>
        )}
        {openSections.FOCUS && (
          <View style={styles.sectionBody}>
            {items(focusSec?.fields.items).length === 0 ? (
              <Text style={styles.emptyHint}>No impact areas added yet.</Text>
            ) : (
              items(focusSec?.fields.items).map((it, idx) => (
                <View key={idx} style={styles.repeatRow}>
                  <Text style={styles.label}>Area Title</Text>
                  <TextInput
                    style={[styles.input, !editable && styles.inputDisabled]}
                    editable={editable}
                    value={str(it.title)}
                    placeholder="e.g. Maternal Healthcare"
                    placeholderTextColor="#94A3B8"
                    onChangeText={v => updateItem("FOCUS", idx, { title: v })}
                  />
                  <Text style={styles.label}>Description</Text>
                  <TextInput
                    style={[styles.input, !editable && styles.inputDisabled]}
                    editable={editable}
                    value={str(it.description)}
                    placeholder="Summary"
                    placeholderTextColor="#94A3B8"
                    onChangeText={v => updateItem("FOCUS", idx, { description: v })}
                  />
                  {editable && (
                    <Pressable style={styles.delBtn} onPress={() => removeItem("FOCUS", idx)}>
                      <Text style={styles.delText}>Remove</Text>
                    </Pressable>
                  )}
                </View>
              ))
            )}
          </View>
        )}
      </View>

      {/* 8. Success stories */}
      <View style={styles.card}>
        {renderSectionHeader(
          8,
          "STORIES",
          "Success stories",
          "Shown in the carousel at the bottom middle.",
          <Pressable
            style={[styles.addBtn, !editable && styles.disabled]}
            disabled={!editable}
            onPress={() =>
              addItem("STORIES", { title: "", description: "", consentConfirmed: false })
            }
          >
            <Text style={styles.addBtnText}>+ Add story</Text>
          </Pressable>
        )}
        {openSections.STORIES && (
          <View style={styles.sectionBody}>
            {items(storiesSec?.fields.items).length === 0 ? (
              <Text style={styles.emptyHint}>No success stories added yet.</Text>
            ) : (
              items(storiesSec?.fields.items).map((it, idx) => (
                <View key={idx} style={styles.repeatRow}>
                  <Text style={styles.label}>Story Title / Name</Text>
                  <TextInput
                    style={[styles.input, !editable && styles.inputDisabled]}
                    editable={editable}
                    value={str(it.title)}
                    placeholder="e.g. Asha's Recovery"
                    placeholderTextColor="#94A3B8"
                    onChangeText={v => updateItem("STORIES", idx, { title: v })}
                  />
                  <Text style={styles.label}>Story Summary</Text>
                  <TextInput
                    style={[styles.input, !editable && styles.inputDisabled]}
                    editable={editable}
                    value={str(it.description)}
                    placeholder="Short story"
                    placeholderTextColor="#94A3B8"
                    onChangeText={v => updateItem("STORIES", idx, { description: v })}
                  />
                  <Pressable
                    disabled={!editable}
                    onPress={() =>
                      updateItem("STORIES", idx, {
                        consentConfirmed: !(it.consentConfirmed === true)
                      })
                    }
                    style={styles.checkRow}
                  >
                    <Text style={styles.btnText}>
                      {it.consentConfirmed === true ? "☑" : "☐"} Informed public-sharing consent
                      confirmed
                    </Text>
                  </Pressable>
                  {editable && (
                    <Pressable style={styles.delBtn} onPress={() => removeItem("STORIES", idx)}>
                      <Text style={styles.delText}>Remove</Text>
                    </Pressable>
                  )}
                </View>
              ))
            )}
          </View>
        )}
      </View>

      {/* 9. Latest updates */}
      <View style={styles.card}>
        {renderSectionHeader(
          9,
          "UPDATES",
          "Latest updates",
          "The news list at the bottom right.",
          <Pressable
            style={[styles.addBtn, !editable && styles.disabled]}
            disabled={!editable}
            onPress={() => addItem("UPDATES", { title: "", description: "" })}
          >
            <Text style={styles.addBtnText}>+ Add update</Text>
          </Pressable>
        )}
        {openSections.UPDATES && (
          <View style={styles.sectionBody}>
            {items(updatesSec?.fields.items).length === 0 ? (
              <Text style={styles.emptyHint}>No updates added yet.</Text>
            ) : (
              items(updatesSec?.fields.items).map((it, idx) => (
                <View key={idx} style={styles.repeatRow}>
                  <Text style={styles.label}>Update Headline</Text>
                  <TextInput
                    style={[styles.input, !editable && styles.inputDisabled]}
                    editable={editable}
                    value={str(it.title)}
                    placeholder="e.g. Mobile Health Camp in Nadia"
                    placeholderTextColor="#94A3B8"
                    onChangeText={v => updateItem("UPDATES", idx, { title: v })}
                  />
                  <Text style={styles.label}>Details</Text>
                  <TextInput
                    style={[styles.input, !editable && styles.inputDisabled]}
                    editable={editable}
                    value={str(it.description)}
                    placeholder="Brief summary"
                    placeholderTextColor="#94A3B8"
                    onChangeText={v => updateItem("UPDATES", idx, { description: v })}
                  />
                  {editable && (
                    <Pressable style={styles.delBtn} onPress={() => removeItem("UPDATES", idx)}>
                      <Text style={styles.delText}>Remove</Text>
                    </Pressable>
                  )}
                </View>
              ))
            )}
          </View>
        )}
      </View>

      {/* 10. Call to action */}
      <View style={styles.card}>
        {renderSectionHeader(
          10,
          "CTA",
          "Call to action",
          "The donate band across the bottom of the page.",
          <Pressable
            style={[styles.addBtn, !editable && styles.disabled]}
            disabled={!editable}
            onPress={() => addItem("CTA", { title: "", description: "" })}
          >
            <Text style={styles.addBtnText}>+ Add badge</Text>
          </Pressable>
        )}
        {openSections.CTA && (
          <View style={styles.sectionBody}>
            <Text style={styles.label}>Title</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(ctaSec?.fields.heading)}
              placeholder="Be a Part of Our Impact"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("CTA", "heading", v)}
            />
            <Text style={styles.label}>Subtitle</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(ctaSec?.fields.intro)}
              placeholder="Your support can change lives"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("CTA", "intro", v)}
            />
            <Text style={styles.label}>Button label</Text>
            <TextInput
              style={[styles.input, !editable && styles.inputDisabled]}
              editable={editable}
              value={str(ctaSec?.fields.ctaLabel)}
              placeholder="Donate Now"
              placeholderTextColor="#94A3B8"
              onChangeText={v => setGroupField("CTA", "ctaLabel", v)}
            />
            <NativeCustomDropdown
              label="Button link"
              value={str(ctaSec?.fields.ctaPath)}
              disabled={!editable}
              onChange={v => setGroupField("CTA", "ctaPath", v)}
              options={[{ value: "", label: "Select destination (optional)" }, ...VALID_CTA_PATHS]}
            />
            {items(ctaSec?.fields.items).map((it, idx) => (
              <View key={idx} style={styles.repeatRow}>
                <Text style={styles.label}>Trust Badge Title</Text>
                <TextInput
                  style={[styles.input, !editable && styles.inputDisabled]}
                  editable={editable}
                  value={str(it.title)}
                  placeholder="e.g. Secure Donation"
                  placeholderTextColor="#94A3B8"
                  onChangeText={v => updateItem("CTA", idx, { title: v })}
                />
                <Text style={styles.label}>Badge Subtitle</Text>
                <TextInput
                  style={[styles.input, !editable && styles.inputDisabled]}
                  editable={editable}
                  value={str(it.description)}
                  placeholder="e.g. 100% Safe & Secure"
                  placeholderTextColor="#94A3B8"
                  onChangeText={v => updateItem("CTA", idx, { description: v })}
                />
                {editable && (
                  <Pressable style={styles.delBtn} onPress={() => removeItem("CTA", idx)}>
                    <Text style={styles.delText}>Remove</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Bottom Save & Publish Bar */}
      <View style={styles.saveBar}>
        <View
          style={[
            styles.saveStatePill,
            unsaved ? styles.saveStateDirty : styles.saveStateClean
          ]}
        >
          <IconCheckCircle size={16} color={unsaved ? "#B45309" : "#16A34A"} />
          <Text
            style={{
              fontSize: 13,
              fontWeight: "700",
              color: unsaved ? "#B45309" : "#16A34A"
            }}
          >
            {unsaved ? "Unsaved changes in draft" : "All changes saved"}
          </Text>
        </View>
        <View style={styles.saveActions}>
          {editable && unsaved && (
            <Pressable
              style={styles.btn}
              disabled={busy}
              onPress={() => {
                setDraft(initialDraft);
                setError("");
                setNotice("Unsaved edits reset.");
              }}
            >
              <Text style={styles.btnText}>Reset</Text>
            </Pressable>
          )}
          {editable && (
            <Pressable
              style={[styles.btn, styles.btnPrimary]}
              disabled={busy}
              onPress={() =>
                void run(`pages/${selected.pageRef}/draft`, "PUT", {
                  content: toPayload(draft),
                  expectedVersion: selected.version
                })
              }
            >
              <Text style={styles.btnPrimaryText}>Save Draft</Text>
            </Pressable>
          )}
          {editable && (
            <Pressable
              style={[styles.btn, unsaved && styles.disabled]}
              disabled={busy || unsaved}
              onPress={() => {
                const err = validateSubmit();
                if (err) {
                  setError(err);
                  return;
                }
                void run(`pages/${selected.pageRef}/submit`, "POST", {
                  expectedVersion: selected.version
                });
              }}
            >
              <Text style={styles.btnText}>Submit for Review</Text>
            </Pressable>
          )}
          {canPublish && isSubmitted && selected.approvalCaseRef && (
            <Pressable
              style={[styles.btn, styles.btnPrimary, unsaved && styles.disabled]}
              disabled={busy || unsaved}
              onPress={confirmPublish}
            >
              <Text style={styles.btnPrimaryText}>Publish Changes</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Hero Image Upload Modal */}
      <Modal
        visible={uploadModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setUploadModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.cardTitle}>Upload Hero Image</Text>
              <Pressable
                style={styles.iconBtn}
                onPress={() => setUploadModalOpen(false)}
                accessibilityLabel="Close upload modal"
              >
                <IconClose size={18} color="#0F172A" />
              </Pressable>
            </View>
            <NativeCmsMediaUploader
              token={token}
              pageRef={selected.pageRef}
              revisionRef={selected.revisionRef}
              kind="IMPACT"
              sections={draft.sections}
              assets={draft.assets}
              disabled={!editable}
              onAttemptChange={setMediaBusy}
              onExpired={onExpired}
              onChange={assets => {
                setDraft(d => ({ ...d, assets }));
                setUploadModalOpen(false);
                setNotice("Hero image attached to draft. Tap Save Draft to keep it.");
              }}
            />
          </View>
        </View>
      </Modal>

      {/* Full-Screen Hero Image Preview Modal */}
      <Modal
        visible={viewImageOpen && Boolean(heroPreviewUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setViewImageOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.cardTitle}>Hero Image</Text>
              <Pressable
                style={styles.iconBtn}
                onPress={() => setViewImageOpen(false)}
                accessibilityLabel="Close image preview"
              >
                <IconClose size={18} color="#0F172A" />
              </Pressable>
            </View>
            {heroPreviewUri && (
              <Image
                source={{ uri: heroPreviewUri }}
                style={styles.fullPreviewImg}
                resizeMode="contain"
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Live Preview Modal */}
      <Modal
        visible={previewOpen}
        animationType="slide"
        onRequestClose={() => setPreviewOpen(false)}
      >
        <View style={styles.previewModalRoot}>
          <View style={styles.previewModalHeader}>
            <Text style={styles.cardTitle}>Private Preview (/our-impact)</Text>
            <Pressable
              style={styles.btn}
              onPress={() => setPreviewOpen(false)}
            >
              <Text style={styles.btnText}>Back to Editor</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.previewScroll}>
            <View style={styles.previewHero}>
              {!!str(heroSec?.fields.eyebrow) && (
                <Text style={styles.previewEyebrow}>{str(heroSec?.fields.eyebrow)}</Text>
              )}
              <Text style={styles.previewHeading}>
                {str(heroSec?.fields.heading)}{" "}
                <Text style={{ color: "#15803D" }}>{str(heroSec?.fields.highlight)}</Text>
              </Text>
              {!!str(heroSec?.fields.quote) && (
                <Text style={styles.previewQuote}>{str(heroSec?.fields.quote)}</Text>
              )}
              <Text style={styles.previewIntro}>{str(heroSec?.fields.intro)}</Text>
              {heroPreviewUri && (
                <Image
                  source={{ uri: heroPreviewUri }}
                  style={styles.previewHeroImg}
                  resizeMode="cover"
                />
              )}
            </View>

            {statCount > 0 && (
              <View style={styles.previewBlock}>
                <Text style={styles.previewBlockTitle}>Stat Cards ({statCount})</Text>
                {items(statsSec?.fields.items).map((it, i) => (
                  <View key={i} style={styles.previewItem}>
                    <Text style={styles.previewItemVal}>
                      {numStr(it.value)}
                      {str(it.unit)}
                    </Text>
                    <Text style={styles.previewItemTitle}>{str(it.title)}</Text>
                    {!!str(it.description) && (
                      <Text style={styles.cardSub}>{str(it.description)}</Text>
                    )}
                  </View>
                ))}
              </View>
            )}

            {focusCount > 0 && (
              <View style={styles.previewBlock}>
                <Text style={styles.previewBlockTitle}>Key Impact Areas ({focusCount})</Text>
                {items(focusSec?.fields.items).map((it, i) => (
                  <View key={i} style={styles.previewItem}>
                    <Text style={styles.previewItemTitle}>{str(it.title)}</Text>
                    <Text style={styles.cardSub}>{str(it.description)}</Text>
                  </View>
                ))}
              </View>
            )}

            {storyCount > 0 && (
              <View style={styles.previewBlock}>
                <Text style={styles.previewBlockTitle}>Success Stories ({storyCount})</Text>
                {items(storiesSec?.fields.items).map((it, i) => (
                  <View key={i} style={styles.previewItem}>
                    <Text style={styles.previewItemTitle}>{str(it.title)}</Text>
                    <Text style={styles.cardSub}>{str(it.description)}</Text>
                  </View>
                ))}
              </View>
            )}

            {updateCount > 0 && (
              <View style={styles.previewBlock}>
                <Text style={styles.previewBlockTitle}>Latest Updates ({updateCount})</Text>
                {items(updatesSec?.fields.items).map((it, i) => (
                  <View key={i} style={styles.previewItem}>
                    <Text style={styles.previewItemTitle}>{str(it.title)}</Text>
                    <Text style={styles.cardSub}>{str(it.description)}</Text>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 14, paddingBottom: 28 },
  gap8: { gap: 8 },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  headerCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 14,
    gap: 12
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center"
  },
  headerTitle: { fontSize: 17, fontWeight: "800", color: "#0F172A" },
  headerSub: { fontSize: 12.5, color: "#64748B", marginTop: 2, lineHeight: 17 },
  headerActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  badgeLive: { backgroundColor: "#DCFCE7", borderColor: "#BBF7D0" },
  badgeReview: { backgroundColor: "#FFFBEB", borderColor: "#FDE68A" },
  badgeDraft: { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" },
  badgeText: { fontSize: 11.5, fontWeight: "700" },
  badgeTextLive: { color: "#166534" },
  badgeTextReview: { color: "#B45309" },
  badgeTextDraft: { color: "#1D4ED8" },
  card: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 14,
    gap: 10
  },
  lockBannerText: { fontSize: 13, color: "#1E40AF", fontWeight: "600", lineHeight: 18 },
  sectionHeadWrap: { gap: 8 },
  sectionToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48
  },
  sectionActionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingTop: 2
  },
  sectionBody: { gap: 8, paddingTop: 4 },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center"
  },
  stepNum: { color: "#FFFFFF", fontSize: 12.5, fontWeight: "800" },
  cardTitle: { fontSize: 15, fontWeight: "700", color: "#0F172A" },
  cardSub: { fontSize: 12, color: "#64748B", marginTop: 1 },
  label: { fontSize: 12, fontWeight: "600", color: "#334155", marginTop: 2 },
  input: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 48,
    fontSize: 14,
    color: "#0F172A",
    backgroundColor: "#FFFFFF"
  },
  inputDisabled: { backgroundColor: "#F8FAFC", color: "#64748B" },
  multiline: { minHeight: 80, textAlignVertical: "top" },
  heroMediaBox: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 10,
    backgroundColor: "#F8FAFC",
    gap: 10
  },
  heroPreviewThumb: {
    width: "100%",
    height: 150,
    borderRadius: 8,
    backgroundColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden"
  },
  heroPreviewImg: { width: "100%", height: "100%" },
  heroMediaBtns: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  addBtn: {
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 9,
    paddingHorizontal: 12,
    minHeight: 44,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  addBtnText: { color: "#2563EB", fontSize: 13, fontWeight: "700" },
  btn: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 9,
    paddingHorizontal: 14,
    minHeight: 48,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  iconBtn: { width: 48, paddingHorizontal: 0 },
  btnText: { color: "#0F172A", fontSize: 13, fontWeight: "600" },
  btnPrimary: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  btnPrimaryText: { color: "#FFFFFF", fontSize: 13.5, fontWeight: "700" },
  btnDanger: { backgroundColor: "#FEE2E2", borderColor: "#FECACA" },
  btnDangerText: { color: "#DC2626", fontSize: 13, fontWeight: "700" },
  btnSuccess: { backgroundColor: "#DCFCE7", borderColor: "#BBF7D0" },
  btnSuccessText: { color: "#166534", fontSize: 13, fontWeight: "700" },
  disabled: { opacity: 0.5 },
  repeatRow: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 12,
    gap: 6
  },
  delBtn: {
    alignSelf: "flex-end",
    paddingHorizontal: 12,
    minHeight: 40,
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    marginTop: 4
  },
  delText: { color: "#DC2626", fontSize: 12.5, fontWeight: "700" },
  checkRow: { minHeight: 48, justifyContent: "center", paddingVertical: 6 },
  emptyHint: { fontSize: 12.5, color: "#64748B", fontStyle: "italic" },
  factsList: { gap: 8 },
  factsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4
  },
  factLbl: { fontSize: 11.5, fontWeight: "700", color: "#64748B", letterSpacing: 0.5 },
  factVal: { fontSize: 15, fontWeight: "800", color: "#0F172A" },
  factsDivider: { height: 1, backgroundColor: "#E2E8F0", marginVertical: 4 },
  pubLabel: { fontSize: 11, fontWeight: "700", color: "#64748B", letterSpacing: 0.5 },
  pubValue: { fontSize: 13.5, fontWeight: "700", color: "#0F172A" },
  seoToggleBtn: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14
  },
  seoToggleSign: { fontSize: 16, fontWeight: "700", color: "#475569" },
  errorBox: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 10,
    padding: 12
  },
  errorText: { color: "#991B1B", fontSize: 13, fontWeight: "600" },
  noticeBox: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 10,
    padding: 12
  },
  noticeText: { color: "#047857", fontSize: 13, fontWeight: "600" },
  saveBar: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 12,
    gap: 10
  },
  saveStatePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10
  },
  saveStateClean: { backgroundColor: "#ECFDF5" },
  saveStateDirty: { backgroundColor: "#FFFBEB" },
  saveActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.7)",
    justifyContent: "center",
    padding: 16
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    gap: 12,
    maxHeight: "88%"
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  fullPreviewImg: { width: "100%", height: 340, borderRadius: 10 },
  previewModalRoot: { flex: 1, backgroundColor: "#F8FAFC" },
  previewModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderColor: "#E2E8F0"
  },
  previewScroll: { padding: 16, gap: 16 },
  previewHero: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  previewEyebrow: { fontSize: 11, fontWeight: "800", color: "#2563EB", letterSpacing: 1 },
  previewHeading: { fontSize: 22, fontWeight: "800", color: "#0F172A" },
  previewQuote: { fontSize: 13, fontStyle: "italic", color: "#15803D" },
  previewIntro: { fontSize: 13.5, color: "#475569", lineHeight: 20 },
  previewHeroImg: { width: "100%", height: 180, borderRadius: 10, marginTop: 6 },
  previewBlock: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  previewBlockTitle: { fontSize: 14, fontWeight: "800", color: "#0F172A" },
  previewItem: {
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  previewItemVal: { fontSize: 18, fontWeight: "800", color: "#2563EB" },
  previewItemTitle: { fontSize: 13.5, fontWeight: "700", color: "#0F172A" }
});
