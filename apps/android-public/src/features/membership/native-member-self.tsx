import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { fetch as expoFetch } from "expo/fetch";
import type {
  CG04Application,
  CG04Member,
  CG04MemberHistory,
  CG04MembershipFee,
  CG04PublicTier,
  CG04PublicTierPage,
  CG19OwnMemberPacks,
} from "@careganga/api-contracts";
import { memberEndpoint, memberInvoke } from "./member-native-api";
import { NativeEligibleRewardsCatalogue } from "../referrals/native-eligible-rewards-catalogue";
import { NativeReferralCode } from "../referrals/native-referral-code";
import { NativeCommunityAuth } from "./native-community-auth";
import { NativeMemberApplication } from "./native-member-application";
import { NativeMemberCheckout } from "./native-member-checkout";
import { NativeMemberProof } from "./native-member-proof";

const KEY = "cg_public_community_membership_session";
const GUEST_KEY = "cg_public_membership_guest_session";

const rupees = (minor: string) => {
  if (!/^[0-9]{1,15}$/.test(minor)) return "Fee unavailable";
  const n = BigInt(minor);
  const p = (n % 100n).toString().padStart(2, "0");
  return "₹" + (n / 100n).toString() + (p === "00" ? "" : "." + p);
};

type Pending = { path: string; body: Record<string, unknown> };

export function NativeMemberSelf({
  onExit,
  initialPlan,
}: {
  onExit: () => void;
  initialPlan?: string | null;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [guestKey, setGuestKey] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"guest" | "signin">("guest");
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [apps, setApps] = useState<CG04Application[]>([]);
  const [selected, setSelected] = useState<CG04Application | null>(null);
  const [member, setMember] = useState<CG04Member | null>(null);
  const [history, setHistory] = useState<CG04MemberHistory | null>(null);
  const [issued, setIssued] = useState<CG19OwnMemberPacks | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [feeResult, setFee] = useState<{ ref: string; version: number; value: CG04MembershipFee } | null>(null);
  const [plans, setPlans] = useState<CG04PublicTier[]>([]);
  const [otp, setOtp] = useState("");
  const [feeEpoch, setFeeEpoch] = useState(0);
  const [proofReady, setProofReady] = useState(false);
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);

  const activeToken = token ?? guestKey;
  const isGuest = !token;

  useEffect(() => {
    setProofReady(false);
  }, [selected?.ref, selected?.version, activeToken, verified]);

  const fee =
    selected && feeResult?.ref === selected.ref && feeResult.version === selected.version
      ? feeResult.value
      : null;

  const pending = useRef<Pending | null>(null);
  const sequence = useRef(0);
  const foreground = useRef(true);

  const clear = useCallback(() => {
    sequence.current++;
    setToken(null);
    setVerified(false);
    setApps([]);
    setSelected(null);
    setMember(null);
    setHistory(null);
    setIssued(null);
    setShowHistory(false);
    setFee(null);
    pending.current = null;
    void SecureStore.deleteItemAsync(KEY).catch(() => undefined);
  }, []);

  const clearGuest = useCallback(() => {
    sequence.current++;
    setGuestKey(null);
    setApps([]);
    setSelected(null);
    setFee(null);
    pending.current = null;
    void SecureStore.deleteItemAsync(GUEST_KEY).catch(() => undefined);
  }, []);

  const refresh = useCallback(
    async (key: string) => {
      const n = ++sequence.current;
      try {
        const phone = await memberInvoke<{ verified: boolean }>("/api/identity/mobile/status", "GET", undefined, key);
        if (n !== sequence.current || !foreground.current) return;
        setToken(key);
        setVerified(phone.verified);
        if (!phone.verified) {
          setApps([]);
          setSelected(null);
          setMember(null);
          setHistory(null);
          setIssued(null);
          return;
        }
        const [list, self, terms, documents] = await Promise.all([
          memberInvoke<{ items: CG04Application[] }>("/api/v1/membership/applications", "GET", undefined, key),
          memberInvoke<{ member: CG04Member | null }>("/api/v1/membership/me", "GET", undefined, key),
          memberInvoke<CG04MemberHistory>("/api/v1/membership/me/history", "GET", undefined, key),
          memberInvoke<CG19OwnMemberPacks>("/api/v1/membership/documents/me", "GET", undefined, key).catch(() => null),
        ]);
        if (n !== sequence.current || !foreground.current) return;
        setApps(list.items);
        setMember(self.member);
        setHistory(terms);
        setIssued(documents);
        setFeeEpoch((x) => x + 1);
        setSelected(
          (old) =>
            list.items.find((x) => x.ref === old?.ref) ??
            list.items.find((x) => ["DRAFT", "RETURNED", "SUBMITTED"].includes(x.status)) ??
            list.items[0] ??
            null,
        );
      } catch (e) {
        if (e && typeof e === "object" && "status" in e && e.status === 401) {
          clear();
          throw Error("Your membership session expired. Sign in again.");
        }
        throw e;
      }
    },
    [clear],
  );

  const refreshGuest = useCallback(
    async (gKey: string) => {
      const n = ++sequence.current;
      try {
        const list = await memberInvoke<{ items: CG04Application[] }>(
          "/api/v1/membership/applications",
          "GET",
          undefined,
          gKey,
        );
        if (n !== sequence.current || !foreground.current) return;
        setGuestKey(gKey);
        setApps(list.items);
        setFeeEpoch((x) => x + 1);
        setSelected(
          (old) =>
            list.items.find((x) => x.ref === old?.ref) ??
            list.items.find((x) => ["DRAFT", "RETURNED", "SUBMITTED"].includes(x.status)) ??
            list.items[0] ??
            null,
        );
      } catch (e) {
        if (e && typeof e === "object" && "status" in e && e.status === 401) {
          clearGuest();
          return;
        }
        throw e;
      }
    },
    [clearGuest],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const stored = await SecureStore.getItemAsync(KEY);
        if (stored && active) {
          await refresh(stored);
        } else if (active) {
          const storedGuest = await SecureStore.getItemAsync(GUEST_KEY);
          if (storedGuest && active) {
            await refreshGuest(storedGuest);
          }
        }
      } catch (e) {
        if (active) setMessage(e instanceof Error ? e.message : "Membership status unavailable. Retry.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      sequence.current++;
    };
  }, [refresh, refreshGuest]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onExit();
      return true;
    });
    return () => sub.remove();
  }, [onExit]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      foreground.current = state === "active";
      if (state !== "active") {
        sequence.current++;
        setApps([]);
        setSelected(null);
        setMember(null);
        setHistory(null);
        setIssued(null);
        setFee(null);
        setVerified(false);
        setOtp("");
        return;
      }
      if (token) {
        void refresh(token).catch(() => setMessage("Private membership status unavailable. Retry when connected."));
      } else if (guestKey) {
        void refreshGuest(guestKey).catch(() => setMessage("Guest application status unavailable. Retry when connected."));
      }
    });
    return () => sub.remove();
  }, [token, guestKey, refresh, refreshGuest]);

  useEffect(() => {
    if (!selected || !activeToken || (token && !verified)) {
      setFee(null);
      return;
    }
    let active = true;
    void memberInvoke<CG04MembershipFee>(
      "/api/v1/membership/applications/" + selected.ref + "/fee",
      "GET",
      undefined,
      activeToken,
    )
      .then((v) => {
        if (active && foreground.current) setFee({ ref: selected.ref, version: selected.version, value: v });
      })
      .catch(() => {
        if (active && foreground.current) setFee(null);
      });
    return () => {
      active = false;
    };
  }, [selected?.ref, selected?.version, activeToken, token, verified, feeEpoch]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const all: CG04PublicTier[] = [];
      let cursor = "";
      for (let i = 0; i < 4; i++) {
        const uri = "/api/v1/public/membership/tiers?" + new URLSearchParams({ cursor });
        const v = await memberInvoke<CG04PublicTierPage>(uri);
        if (!Array.isArray(v.items)) throw Error("Current plans unavailable.");
        all.push(...v.items);
        if (!v.nextCursor) break;
        cursor = v.nextCursor;
      }
      if (active) setPlans(all);
    })().catch(() => {
      if (active) setMessage("Current plans unavailable. Refresh before applying.");
    });
    return () => {
      active = false;
    };
  }, []);

  const act = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await job();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "The outcome is uncertain. Refresh before retrying.");
    } finally {
      setBusy(false);
    }
  };

  const button = (label: string, fn: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={fn}
      style={[s.button, (busy || disabled) && { opacity: 0.45 }]}
    >
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );

  const command = (c: Pending) =>
    void act(async () => {
      if (!activeToken) throw Error("Session unavailable.");
      pending.current = c;
      await memberInvoke(c.path, "POST", c.body, activeToken);
      pending.current = null;
      if (token) {
        await refresh(token);
      } else if (guestKey) {
        await refreshGuest(guestKey);
      }
      setMessage("Membership action confirmed.");
    });

  const openOfficialPdf = (ref: string, kind: "CARD" | "CERTIFICATE" | "WELCOME" | "PAYMENT_SLIP") =>
    void act(async () => {
      if (!activeToken) throw Error("Sign in or open your guest session to view official membership documents.");
      let file: File | null = null;
      try {
        const url = memberEndpoint(
          kind === "PAYMENT_SLIP"
            ? "/api/v1/membership/documents/applications/" + ref + "/payment-slip/download"
            : "/api/v1/membership/documents/packs/" + ref + "/" + kind + "/download",
        );
        const result = await expoFetch(url, { headers: { Authorization: "Bearer " + activeToken } });
        if (!result.ok) throw Error("This official membership document is no longer available. Refresh your status.");
        if ((result.headers.get("content-type") ?? "").split(";")[0].trim() !== "application/pdf")
          throw Error("Official document format could not be confirmed.");
        const bytes = new Uint8Array(await result.arrayBuffer());
        if (!bytes.length || bytes.length > 10485760)
          throw Error("Private membership document could not be verified.");
        if (!(await Sharing.isAvailableAsync()))
          throw Error("Protected PDF sharing is unavailable on this device.");
        file = new File(Paths.cache, "careganga-official-member-" + Crypto.randomUUID() + ".pdf");
        file.create();
        file.write(bytes);
        await Sharing.shareAsync(file.uri, {
          mimeType: "application/pdf",
          dialogTitle: "Open private CareGanga membership document",
        });
        setMessage("Private official PDF opened. Share only with trusted recipients.");
      } finally {
        try {
          file?.delete();
        } catch {}
      }
    });

  const action = (kind: "submit" | "cancel" | "activate") => {
    if (!activeToken || !selected || pending.current || busy || (kind === "submit" && !proofReady)) return;
    command({
      path: "/api/v1/membership/applications/" + selected.ref + "/" + kind,
      body: {
        requestKey: Crypto.randomUUID(),
        ...(kind === "activate" ? {} : { expectedVersion: selected.version }),
        ...(kind === "submit" ? { whatsappOptIn } : {}),
      },
    });
  };

  const logout = () =>
    void act(async () => {
      if (token) {
        try {
          await memberInvoke("/api/identity/logout", "POST", {}, token);
        } catch {}
      }
      clear();
      setMessage("Membership session removed from this device.");
    });

  const onSignedIn = async (key: string) => {
    await SecureStore.setItemAsync(KEY, key);
    setAuthMode("guest");
    await refresh(key);
  };

  const onGuestCreated = async (sessionKey: string, record: CG04Application) => {
    await SecureStore.setItemAsync(GUEST_KEY, sessionKey);
    setGuestKey(sessionKey);
    setApps((prev) => [record, ...prev.filter((a) => a.ref !== record.ref)]);
    setSelected(record);
    setFeeEpoch((x) => x + 1);
  };

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
        <View style={s.banner}>
          <View style={s.bannerTop}>
            <Pressable accessibilityRole="button" onPress={onExit} style={s.backBtn}>
              <Text style={s.backBtnText}>← Back</Text>
            </Pressable>
            {!token && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setAuthMode((m) => (m === "guest" ? "signin" : "guest"))}
                style={s.authToggle}
              >
                <Text style={s.authToggleText}>
                  {authMode === "guest" ? "Already have an account? Sign in" : "Apply as Guest"}
                </Text>
              </Pressable>
            )}
          </View>
          <Text accessibilityRole="header" style={s.bannerTitle}>
            CareGanga Membership
          </Text>
          <Text style={s.bannerSub}>
            Apply directly without creating an account first. Upload ID proof, pay securely, and track your status.
          </Text>
        </View>

        {!!message && (
          <Text accessibilityRole="alert" style={s.message}>
            {message}
          </Text>
        )}

        {loading ? (
          <ActivityIndicator accessibilityLabel="Checking membership status" color="#064E3B" />
        ) : !token && authMode === "signin" ? (
          <NativeCommunityAuth onSignedIn={onSignedIn} />
        ) : !token ? (
          <>
            {apps.length > 0 && (
              <View style={s.card}>
                <Text style={s.heading}>Your guest applications</Text>
                {apps.map((a) =>
                  button(a.applicationNumber + " · " + a.status, () => setSelected(a)),
                )}
                {button(
                  "Start new guest application",
                  () => setSelected(null),
                  apps.some((a) => ["DRAFT", "RETURNED", "SUBMITTED"].includes(a.status)),
                )}
                {button("Clear guest session on this device", clearGuest)}
              </View>
            )}

            {(!selected || ["DRAFT", "RETURNED"].includes(selected.status)) && (
              <NativeMemberApplication
                token={guestKey}
                application={selected}
                initialPlan={initialPlan}
                plans={plans}
                isGuest
                guestSessionKey={guestKey}
                onSaved={async () => {
                  if (guestKey) await refreshGuest(guestKey);
                }}
                onGuestCreated={onGuestCreated}
              />
            )}

            {selected && activeToken && (
              <View style={s.card}>
                <Text style={s.heading}>{selected.applicationNumber}</Text>
                <Text>
                  Status: {selected.status} · {selected.plan}
                </Text>
                <Text>Accepted fee: {rupees(selected.feeMinor)}</Text>
                {!!selected.reviewReference && (
                  <Text>
                    Review {selected.reviewReference} · {selected.reviewStatus}
                  </Text>
                )}
                {!!selected.reviewRemarks && <Text>Reviewer notes: {selected.reviewRemarks}</Text>}
                <Text>
                  Payment:{" "}
                  {fee?.paymentStatus === "GATEWAY_CAPTURED" || fee?.paymentStatus === "VERIFIED"
                    ? "Paid"
                    : fee?.paymentStatus.replaceAll("_", " ") ?? "Not confirmed"}
                  .{" "}
                  {fee?.paymentStatus === "GATEWAY_CAPTURED"
                    ? "Razorpay payment confirmed. Bank reconciliation is pending. Do not pay again."
                    : ""}
                </Text>
                {["SUBMITTED", "APPROVED"].includes(selected.status) &&
                  fee &&
                  ["NOT_DUE", "VERIFIED", "GATEWAY_CAPTURED"].includes(fee.paymentStatus) &&
                  button("Open membership payment slip PDF", () => openOfficialPdf(selected.ref, "PAYMENT_SLIP"))}

                {["DRAFT", "RETURNED"].includes(selected.status) && (
                  <>
                    <NativeMemberProof
                      key={selected.ref + ":" + selected.version}
                      token={activeToken}
                      applicationRef={selected.ref}
                      version={selected.version}
                      editable
                      onReady={setProofReady}
                      onChange={() =>
                        void refreshGuest(activeToken).catch(() =>
                          setMessage("Refresh application status before submitting."),
                        )
                      }
                    />
                    <Text>Application updates will be sent to your supplied email address.</Text>
                    {button(
                      whatsappOptIn ? "WhatsApp updates: enabled" : "WhatsApp updates: optional — enable",
                      () => setWhatsappOptIn((v) => !v),
                    )}
                    {button("Submit for review", () => action("submit"), !proofReady)}
                    {button("Cancel draft", () => action("cancel"))}
                  </>
                )}

                {selected.status === "SUBMITTED" && fee?.paymentStatus === "PENDING" && (
                  <NativeMemberCheckout
                    key={selected.ref + ":" + selected.version}
                    token={activeToken}
                    applicationRef={selected.ref}
                    onRefresh={() =>
                      void refreshGuest(activeToken).catch(() =>
                        setMessage("Refresh membership status to confirm finance verification."),
                      )
                    }
                  />
                )}

                {selected.status === "SUBMITTED" &&
                  selected.reviewStatus === "PENDING_OWNER" &&
                  fee &&
                  ["NOT_DUE", "VERIFIED"].includes(fee.paymentStatus) &&
                  button("Complete approved membership", () => action("activate"))}
              </View>
            )}
          </>
        ) : (
          <>
            {button("Sign out", () => void logout())}
            {!verified ? (
              <View style={s.card}>
                <Text style={s.heading}>Verify your mobile contact</Text>
                <Text>Your current contact must be verified before joining.</Text>
                {button("Request code", () =>
                  void act(async () => {
                    await memberInvoke("/api/identity/mobile/verify/start", "POST", {}, token);
                    setMessage("Verification code requested. Delivery is not guaranteed.");
                  }),
                )}
                <TextInput
                  accessibilityLabel="Received SMS code"
                  value={otp}
                  onChangeText={setOtp}
                  style={s.input}
                  maxLength={10}
                  keyboardType="number-pad"
                />
                {button(
                  "Confirm code",
                  () =>
                    void act(async () => {
                      const v = await memberInvoke<{ status: string }>(
                        "/api/identity/mobile/verify/confirm",
                        "POST",
                        { code: otp },
                        token,
                      );
                      if (v.status !== "VERIFIED") throw Error("Code not verified.");
                      setOtp("");
                      await refresh(token);
                    }),
                  !otp,
                )}
              </View>
            ) : (
              <>
                <View style={s.card}>
                  <Text style={s.heading}>Current membership</Text>
                  <Text>
                    {member
                      ? member.memberNumber + " · " + member.plan + " · " + member.status
                      : "No approved member yet."}
                  </Text>
                  {member && (
                    <Text>
                      Validity: {member.startsOn} to {member.expiresOn ?? "Lifetime"}
                    </Text>
                  )}
                  {member &&
                    history &&
                    button(showHistory ? "Hide history" : "Renewals and branch history", () =>
                      setShowHistory((x) => !x),
                    )}
                  {member && history && showHistory && (
                    <View style={s.history}>
                      <Text style={s.heading}>Recorded terms</Text>
                      {!history.terms.length && <Text>No recorded membership terms yet.</Text>}
                      {history.terms.map((t) => (
                        <View key={t.applicationNumber} style={s.historyItem}>
                          <Text style={s.heading}>
                            {t.plan} · {t.category}
                          </Text>
                          <Text>
                            {t.startsOn} to {t.expiresOn ?? "Lifetime"}
                          </Text>
                          <Text>Accepted fee: {rupees(t.feeMinor)}</Text>
                          <Text>{t.applicationNumber}</Text>
                        </View>
                      ))}
                      {history.termsHasMore && <Text>More older terms are available from the Foundation.</Text>}
                      <Text style={s.heading}>Foundation branch history</Text>
                      {!history.branches.length && <Text>No recorded branch history yet.</Text>}
                      {history.branches.map((h, i) => (
                        <View key={h.effectiveFrom + ":" + i} style={s.historyItem}>
                          <Text style={s.heading}>{h.branch ?? "Foundation"}</Text>
                          <Text>
                            {new Date(h.effectiveFrom).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} to{" "}
                            {h.effectiveTo
                              ? new Date(h.effectiveTo).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })
                              : "Current"}
                          </Text>
                          <Text>{h.reason}</Text>
                        </View>
                      ))}
                      {history.branchesHasMore && <Text>Older affiliations are available from the Foundation.</Text>}
                    </View>
                  )}
                </View>

                {member && (
                  <View style={s.card} accessibilityLabel="Your official membership documents">
                    <Text style={s.heading}>Official membership documents</Text>
                    <Text>Only issued, currently eligible documents may be opened. Pending approval does not issue a card.</Text>
                    {!issued ? (
                      <Text>Official document status cannot be confirmed. Refresh your account.</Text>
                    ) : !issued.items.length ? (
                      <Text>No signed documents have been issued yet.</Text>
                    ) : (
                      issued.items.map((pack) => (
                        <View key={pack.packRef} style={s.historyItem}>
                          <Text style={s.heading}>
                            {pack.status === "ISSUED"
                              ? "Official PDF pack issued"
                              : pack.status === "REVOKED"
                                ? "Revoked document pack"
                                : pack.status === "UNKNOWN"
                                  ? "Issue outcome uncertain"
                                  : "Documents pending verification"}
                          </Text>
                          <Text>Issue revision {pack.issueRevision}</Text>
                          {pack.canDownload && (
                            <View style={s.history}>
                              {button("Open front/back membership card PDF", () => openOfficialPdf(pack.packRef, "CARD"))}
                              {button("Open membership certificate PDF", () =>
                                openOfficialPdf(pack.packRef, "CERTIFICATE"),
                              )}
                              {button("Open welcome letter PDF", () => openOfficialPdf(pack.packRef, "WELCOME"))}
                            </View>
                          )}
                        </View>
                      ))
                    )}
                    {issued?.hasMore && <Text>Request older document revisions from the Foundation.</Text>}
                  </View>
                )}

                <View style={s.card}>
                  <Text style={s.heading}>My applications</Text>
                  {apps.map((a) => button(a.applicationNumber + " · " + a.status, () => setSelected(a)))}
                  {button(
                    "New membership / renewal",
                    () => setSelected(null),
                    apps.some((a) => ["DRAFT", "RETURNED", "SUBMITTED"].includes(a.status)),
                  )}
                </View>

                {(!selected || ["DRAFT", "RETURNED"].includes(selected.status)) && (
                  <NativeMemberApplication
                    token={token}
                    application={selected}
                    initialPlan={initialPlan}
                    plans={plans}
                    onSaved={() => refresh(token)}
                  />
                )}

                {selected && (
                  <View style={s.card}>
                    <Text style={s.heading}>{selected.applicationNumber}</Text>
                    <Text>
                      Status: {selected.status} · {selected.plan}
                    </Text>
                    <Text>Accepted fee: {rupees(selected.feeMinor)}</Text>
                    {!!selected.reviewReference && (
                      <Text>
                        Review {selected.reviewReference} · {selected.reviewStatus}
                      </Text>
                    )}
                    {!!selected.reviewRemarks && <Text>Reviewer notes: {selected.reviewRemarks}</Text>}
                    <Text>
                      Payment:{" "}
                      {fee?.paymentStatus === "GATEWAY_CAPTURED" || fee?.paymentStatus === "VERIFIED"
                        ? "Paid"
                        : fee?.paymentStatus.replaceAll("_", " ") ?? "Not confirmed"}
                      .{" "}
                      {fee?.paymentStatus === "GATEWAY_CAPTURED"
                        ? "Razorpay payment confirmed. Bank reconciliation is pending. Do not pay again."
                        : ""}
                    </Text>
                    {["SUBMITTED", "APPROVED"].includes(selected.status) &&
                      fee &&
                      ["NOT_DUE", "VERIFIED", "GATEWAY_CAPTURED"].includes(fee.paymentStatus) &&
                      button("Open membership payment slip PDF", () => openOfficialPdf(selected.ref, "PAYMENT_SLIP"))}
                    {["DRAFT", "RETURNED"].includes(selected.status) && (
                      <>
                        <NativeMemberProof
                          key={selected.ref + ":" + selected.version}
                          token={token}
                          applicationRef={selected.ref}
                          version={selected.version}
                          editable
                          onReady={setProofReady}
                          onChange={() =>
                            void refresh(token).catch(() =>
                              setMessage("Refresh application status before submitting."),
                            )
                          }
                        />
                        <Text>Application updates will be sent to your supplied email address.</Text>
                        {button(
                          whatsappOptIn ? "WhatsApp updates: enabled" : "WhatsApp updates: optional — enable",
                          () => setWhatsappOptIn((v) => !v),
                        )}
                        {button("Submit for review", () => action("submit"), !proofReady)}
                        {button("Cancel draft", () => action("cancel"))}
                      </>
                    )}
                    {selected.status === "SUBMITTED" && fee?.paymentStatus === "PENDING" && (
                      <NativeMemberCheckout
                        key={selected.ref + ":" + selected.version}
                        token={token}
                        applicationRef={selected.ref}
                        onRefresh={() =>
                          void refresh(token).catch(() =>
                            setMessage("Refresh membership status to confirm finance verification."),
                          )
                        }
                      />
                    )}
                    {selected.status === "SUBMITTED" &&
                      selected.reviewStatus === "PENDING_OWNER" &&
                      fee &&
                      ["NOT_DUE", "VERIFIED"].includes(fee.paymentStatus) &&
                      button("Complete approved membership", () => action("activate"))}
                  </View>
                )}

                {pending.current && (
                  <View style={s.card}>
                    <Text>Outcome uncertain. Refresh, then retry the exact same request if needed.</Text>
                    {button("Refresh original status", () => void act(() => refresh(token)))}
                    {button("Retry original request", () => command(pending.current!))}
                  </View>
                )}

                <NativeEligibleRewardsCatalogue token={token} onExpired={clear} />
                <NativeReferralCode token={token} onExpired={clear} />
                {button("Refresh membership", () => void act(() => refresh(token)))}
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f5f7f9" },
  content: { padding: 16, paddingBottom: 48, gap: 14, width: "100%", maxWidth: 740, alignSelf: "center" },
  banner: { backgroundColor: "#064E3B", borderRadius: 14, padding: 16, gap: 8 },
  bannerTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 },
  backBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: "rgba(255,255,255,0.14)",
    justifyContent: "center",
  },
  backBtnText: { color: "#fff", fontWeight: "700" },
  authToggle: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: "rgba(255,255,255,0.22)",
    justifyContent: "center",
  },
  authToggleText: { color: "#fff", fontWeight: "600", fontSize: 13 },
  bannerTitle: { fontSize: 22, fontWeight: "800", color: "#fff" },
  bannerSub: { color: "#d1fae5", fontSize: 13, lineHeight: 18 },
  heading: { fontSize: 18, fontWeight: "700", color: "#064E3B" },
  card: { backgroundColor: "white", borderRadius: 13, borderWidth: 1, borderColor: "#d9e5df", padding: 15, gap: 11 },
  button: {
    minHeight: 48,
    padding: 12,
    borderWidth: 1,
    borderColor: "#a7c6b4",
    borderRadius: 9,
    justifyContent: "center",
  },
  buttonText: { fontWeight: "700", color: "#064E3B" },
  input: { minHeight: 48, padding: 10, borderWidth: 1, borderColor: "#c4d6cd", borderRadius: 8, color: "#12324d" },
  message: { padding: 12, backgroundColor: "white", color: "#993b28", borderRadius: 9, fontWeight: "600" },
  history: { gap: 9 },
  historyItem: { paddingVertical: 9, borderBottomWidth: 1, borderColor: "#d9e5df", gap: 5 },
});
