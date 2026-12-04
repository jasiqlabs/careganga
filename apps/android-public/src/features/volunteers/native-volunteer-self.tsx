import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import type {
  CG04VolunteerApplication,
  CG04VolunteerEvidenceClass,
  CG04VolunteerEvidenceStatus,
  CG04VolunteerProfile
} from "@careganga/api-contracts";
import { NativeCommunityAuth } from "../membership/native-community-auth";
import { devUploadUrl, memberEndpoint, memberInvoke } from "../membership/member-native-api";
import { NativeVolunteerCard } from "./native-volunteer-card";

const SESSION_KEY = "cg_public_community_membership_session";

type Option = { value: string; label: string };
type RegOptions = {
  states: Option[];
  districts: Option[];
  departments: Option[];
  availabilities: string[];
};

type PickedDoc = {
  uri: string;
  name: string;
  mimeType: string;
  size: number;
  webFile?: Blob;
};

type GuestForm = {
  name: string;
  dobMonth: string;
  dobDay: string;
  dobYear: string;
  gender: string;
  bloodGroup: string;
  tshirtSize: string;
  mobile: string;
  email: string;
  pin: string;
  state: string;
  district: string;
  block: string;
  village: string;
  address: string;
  referral: string;
  identity: string;
  education: string;
  occupation: string;
  skills: string;
  department: string;
  location: string;
  availability: string;
  days: string;
  motivation: string;
  whatsappOptIn: boolean;
  consent: boolean;
};

const EMPTY_GUEST: GuestForm = {
  name: "",
  dobMonth: "",
  dobDay: "",
  dobYear: "",
  gender: "Male",
  bloodGroup: "",
  tshirtSize: "",
  mobile: "",
  email: "",
  pin: "",
  state: "",
  district: "",
  block: "",
  village: "",
  address: "",
  referral: "",
  identity: "Voter ID Card",
  education: "",
  occupation: "",
  skills: "",
  department: "",
  location: "",
  availability: "FULL_TIME",
  days: "",
  motivation: "",
  whatsappOptIn: false,
  consent: false
};

const DOC_SLOTS: {
  kind: CG04VolunteerEvidenceClass;
  label: string;
  portrait?: boolean;
}[] = [
  { kind: "VOLUNTEER_PORTRAIT", label: "Profile Photo *", portrait: true },
  { kind: "VOLUNTEER_IDENTITY_PROOF", label: "Identity Proof — Front Side *" },
  { kind: "VOLUNTEER_IDENTITY_BACK", label: "Identity Proof — Back Side *" },
  { kind: "VOLUNTEER_PAN_FRONT", label: "PAN Card — Front Side *" },
  { kind: "VOLUNTEER_PAN_BACK", label: "PAN Card — Back Side *" }
];

const MONTHS = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" }
];
const DAYS = Array.from({ length: 31 }, (_, i) => {
  const v = String(i + 1).padStart(2, "0");
  return { value: v, label: v };
});
const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 100 }, (_, i) => {
  const y = String(CURRENT_YEAR - i);
  return { value: y, label: y };
});

const GENDERS = ["Male", "Female", "Other"];
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const TSHIRT_SIZES = ["S", "M", "L", "XL", "XXL"];
const IDENTITY_TYPES = ["Voter ID Card", "Aadhaar Card", "Driving Licence", "Passport"];
const EDUCATIONS = [
  "Below 10th",
  "10th Pass",
  "12th Pass",
  "Diploma",
  "Graduate",
  "Postgraduate",
  "Other"
];
const OCCUPATIONS = [
  "Student",
  "Employed",
  "Self-employed",
  "Farmer",
  "Homemaker",
  "Retired",
  "Other"
];
const WORKING_DAYS = ["Monday - Friday", "Saturday - Sunday", "All Days", "Flexible"];

const STEP_LABELS = [
  "Personal Details",
  "Documents & Profile",
  "Volunteer Details",
  "Review & Submit"
];

function randomHex64(): string {
  const bytes = Crypto.getRandomBytes(32);
  return Array.from(bytes, x => x.toString(16).padStart(2, "0")).join("");
}

async function readPickedBytes(doc: PickedDoc): Promise<Uint8Array> {
  if (Platform.OS === "web") {
    if (doc.webFile) return new Uint8Array(await doc.webFile.arrayBuffer());
    const r = await fetch(doc.uri);
    return new Uint8Array(await r.arrayBuffer());
  }
  return await new File(doc.uri).bytes();
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.subtle) {
    const digest = await globalThis.crypto.subtle.digest(
      "SHA-256",
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
    );
    return Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join("");
  }
  const digest = await Crypto.digest(
    Crypto.CryptoDigestAlgorithm.SHA256,
    bytes as unknown as BufferSource
  );
  return Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join("");
}

export function NativeVolunteerSelf({ onExit }: { onExit: () => void }) {
  const [tab, setTab] = useState<"APPLICATION" | "VERIFY" | "SIGNIN">("APPLICATION");
  const [step, setStep] = useState(0);
  const [d, setD] = useState<GuestForm>(EMPTY_GUEST);
  const [docs, setDocs] = useState<Partial<Record<CG04VolunteerEvidenceClass, PickedDoc>>>({});

  const [opts, setOpts] = useState<RegOptions | null>(null);
  const [districts, setDistricts] = useState<Option[]>([]);
  const [pinHint, setPinHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [submittedApp, setSubmittedApp] = useState<{
    applicationNumber: string;
    reference: string;
    status: string;
  } | null>(null);

  // Post-submit optional account claim
  const [claimCode, setClaimCode] = useState("");
  const [claimPassword, setClaimPassword] = useState("");
  const [claimStarted, setClaimStarted] = useState(false);
  const [claimDone, setClaimDone] = useState("");

  // Verify Volunteer tab
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyStatus, setVerifyStatus] = useState<
    "IDLE" | "CHECKING" | "ACTIVE" | "NOT_VALID" | "UNAVAILABLE"
  >("IDLE");

  // Signed-in existing volunteer state
  const [token, setToken] = useState<string | null>(null);
  const [apps, setApps] = useState<CG04VolunteerApplication[]>([]);
  const [profile, setProfile] = useState<CG04VolunteerProfile | null>(null);

  // Picker modal
  const [pickerKind, setPickerKind] = useState<
    | null
    | "dobMonth"
    | "dobDay"
    | "dobYear"
    | "gender"
    | "blood"
    | "tshirt"
    | "state"
    | "district"
    | "identity"
    | "education"
    | "occupation"
    | "department"
    | "location"
    | "days"
  >(null);
  const [pickerSearch, setPickerSearch] = useState("");
  useEffect(() => {
    setPickerSearch("");
  }, [pickerKind]);

  const guestSessionRef = useRef<string | null>(null);
  const pendingRef = useRef<{
    sessionKey: string;
    requestKey: string;
    submitKey: string;
    record?: CG04VolunteerApplication;
    uploadKeys: Partial<Record<CG04VolunteerEvidenceClass, string>>;
    uploaded: Partial<Record<CG04VolunteerEvidenceClass, boolean>>;
  } | null>(null);
  const verifySeq = useRef(0);
  const foreground = useRef(true);

  const change = (k: keyof GuestForm, val: string | boolean) =>
    setD(prev =>
      k === "state" ? { ...prev, state: String(val), district: "" } : { ...prev, [k]: val }
    );

  // Fetch public options
  useEffect(() => {
    let active = true;
    void memberInvoke<RegOptions>("/api/v1/volunteers/applications/registration-options", "GET")
      .then(v => {
        if (active) setOpts(v);
      })
      .catch(e => {
        if (active) setError(e instanceof Error ? e.message : "Registration options unavailable.");
      });
    return () => {
      active = false;
    };
  }, []);

  // Fetch districts on state change
  useEffect(() => {
    setDistricts([]);
    if (!d.state) return;
    let active = true;
    void memberInvoke<RegOptions>(
      `/api/v1/volunteers/applications/registration-options?stateRef=${encodeURIComponent(d.state)}`,
      "GET"
    )
      .then(v => {
        if (active) setDistricts(v.districts);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [d.state]);

  // PIN lookup (debounced 400ms)
  useEffect(() => {
    if (!/^[1-9][0-9]{5}$/.test(d.pin)) {
      setPinHint("");
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      void memberInvoke<{
        matches: { stateRef: string; districtRef: string; state: string; district: string }[];
      }>(`/api/v1/volunteers/applications/registration-postal-lookup?pin=${d.pin}`, "GET")
        .then(v => {
          if (!active) return;
          const m = v.matches.length === 1 ? v.matches[0] : null;
          if (m) {
            setD(x =>
              x.pin === d.pin
                ? { ...x, state: m.stateRef, district: m.districtRef }
                : x
            );
            setPinHint(`${m.district}, ${m.state}`);
          } else {
            setPinHint("Select state and district manually.");
          }
        })
        .catch(() => {
          if (active) setPinHint("Select state and district manually.");
        });
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [d.pin]);

  const loadSignedIn = useCallback(async (session: string) => {
    setBusy(true);
    try {
      const [appList, me] = await Promise.all([
        memberInvoke<CG04VolunteerApplication[]>("/api/v1/volunteers/applications", "GET", undefined, session),
        memberInvoke<CG04VolunteerProfile | null>("/api/v1/volunteers/me", "GET", undefined, session).catch(
          () => null
        )
      ]);
      setToken(session);
      setApps(appList);
      setProfile(me);
    } catch {
      setToken(null);
      void SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener("change", s => {
      foreground.current = s === "active";
    });
    return () => sub.remove();
  }, []);

  const pickFile = async (kind: CG04VolunteerEvidenceClass, portrait = false) => {
    if (busy) return;
    const allowedMimes = portrait
      ? ["image/jpeg", "image/png", "image/webp"]
      : ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    const res = await DocumentPicker.getDocumentAsync({
      type: allowedMimes,
      multiple: false,
      copyToCacheDirectory: true
    });
    if (res.canceled) return;
    const asset = res.assets?.[0];
    if (!asset?.uri) return;
    const mime = asset.mimeType || "application/octet-stream";
    const size = asset.size ?? 0;
    const maxBytes = portrait ? 5242880 : 10485760;
    if (size < 1 || size > maxBytes || !allowedMimes.includes(mime)) {
      setError(`Choose a supported ${portrait ? "photo under 5 MB" : "document under 10 MB"}.`);
      return;
    }
    setError("");
    setDocs(prev => ({
      ...prev,
      [kind]: {
        uri: asset.uri,
        name: asset.name || kind,
        mimeType: mime,
        size,
        webFile: (asset as unknown as { file?: Blob }).file
      }
    }));
  };

  const dobString =
    d.dobYear && d.dobMonth && d.dobDay ? `${d.dobYear}-${d.dobMonth}-${d.dobDay}` : "";

  const validateAndAdvance = () => {
    setError("");
    if (step === 0) {
      if (d.name.trim().length < 2) {
        setError("Enter your full name as per ID.");
        return;
      }
      if (!dobString) {
        setError("Select your full Date of Birth (Month, Day, Year).");
        return;
      }
      if (!/^[6-9][0-9]{9}$/.test(d.mobile.trim())) {
        setError("Enter a valid 10-digit Indian mobile number.");
        return;
      }
      if (!d.email.includes("@")) {
        setError("Enter a valid email address.");
        return;
      }
      if (!/^[1-9][0-9]{5}$/.test(d.pin.trim()) || !d.state || !d.district) {
        setError("Enter a valid 6-digit PIN code and select State & District.");
        return;
      }
      if (!d.block.trim() || d.address.trim().length < 5) {
        setError("Enter your Block / Municipality and full address (min 5 chars).");
        return;
      }
      setStep(1);
    } else if (step === 1) {
      for (const slot of DOC_SLOTS) {
        if (!docs[slot.kind]) {
          setError(`Please upload: ${slot.label.replace(" *", "")}`);
          return;
        }
      }
      if (!d.education || !d.occupation) {
        setError("Select your Education Qualification and Current Occupation.");
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (!d.department || !d.location || !d.availability || !d.days || !d.motivation.trim()) {
        setError("Complete all required Volunteer Details fields.");
        return;
      }
      setStep(3);
    }
  };

  const handleSubmitGuest = async () => {
    if (busy) return;
    setError("");
    if (!d.consent) {
      setError("Please accept the declaration checkbox before submitting.");
      return;
    }

    setBusy(true);
    try {
      if (!pendingRef.current) {
        pendingRef.current = {
          sessionKey: "vg_" + randomHex64(),
          requestKey: Crypto.randomUUID(),
          submitKey: Crypto.randomUUID(),
          uploadKeys: {},
          uploaded: {}
        };
      }
      const p = pendingRef.current;
      guestSessionRef.current = p.sessionKey;

      if (!p.record) {
        setProgress("Creating volunteer application…");
        const parts = d.name.trim().split(/\s+/);
        const firstName = parts[0] || d.name.trim();
        const lastName = parts.slice(1).join(" ");
        const locationLabel =
          opts?.states.find(s => s.value === d.location)?.label ?? d.location;

        const payload = {
          contact: { mobile: d.mobile.trim(), email: d.email.trim().toLowerCase() },
          draft: {
            requestKey: p.requestKey,
            firstName,
            lastName,
            dateOfBirth: dobString,
            gender: d.gender,
            bloodGroup: d.bloodGroup || null,
            address: d.address.trim(),
            city: d.village.trim() || d.block.trim(),
            village: d.village.trim(),
            pinCode: d.pin.trim(),
            stateRef: d.state,
            districtRef: d.district,
            branchRef: null,
            departmentRef: d.department,
            availability: d.availability,
            skills: [],
            experience: d.skills.trim(),
            referral: d.referral.trim(),
            consent: true,
            profile: {
              blockMunicipality: d.block.trim(),
              education: d.education,
              occupation: d.occupation,
              identityType: d.identity,
              tshirtSize: d.tshirtSize || undefined,
              workingLocation: locationLabel,
              workingDays: d.days,
              motivation: d.motivation.trim()
            }
          },
          sessionKey: p.sessionKey
        };

        const saved = await memberInvoke<{ record: CG04VolunteerApplication }>(
          "/api/v1/volunteers/applications/guest-registration",
          "POST",
          payload
        );
        p.record = saved.record;
      }

      const app = p.record;
      for (const slot of DOC_SLOTS) {
        const doc = docs[slot.kind];
        if (!doc || p.uploaded[slot.kind]) continue;
        setProgress(`Uploading ${slot.label.replace(" *", "")}…`);
        const bytes = await readPickedBytes(doc);
        const hash = await sha256Hex(bytes);
        const reqKey = p.uploadKeys[slot.kind] ?? (p.uploadKeys[slot.kind] = Crypto.randomUUID());

        const intent = await memberInvoke<CG04VolunteerEvidenceStatus>(
          "/api/documents/volunteer/intents",
          "POST",
          {
            applicationRef: app.ref,
            applicationVersion: app.version,
            requestKey: reqKey,
            classification: slot.kind,
            mime: doc.mimeType,
            sizeBytes: bytes.byteLength,
            sha256: hash
          },
          p.sessionKey
        );

        if (!intent.cleanVerified) {
          if (intent.status === "STORAGE_UNAVAILABLE") {
            throw Error(
              "Document storage is not configured on the backend (STORAGE_UNAVAILABLE). Set CG19_STORAGE_PROVIDER on the server."
            );
          }
          if (intent.status !== "UPLOAD_READY" || !intent.uploadUrl || !intent.uploadHeaders) {
            throw Error(`Document upload is not ready (${intent.status}). Retry submission.`);
          }
          const upload = await fetch(devUploadUrl(intent.uploadUrl), {
            method: "PUT",
            headers: intent.uploadHeaders,
            body: (doc.webFile ?? bytes) as BodyInit
          });
          if (!upload.ok && ![409, 412].includes(upload.status)) {
            throw Error("Document upload failed. Retry submission.");
          }
          const checked = await memberInvoke<CG04VolunteerEvidenceStatus>(
            `/api/documents/volunteer/intents/${intent.uploadRef}/confirm`,
            "POST",
            {},
            p.sessionKey
          );
          if (!checked.cleanVerified) {
            throw Error("Document verification failed. Replace or retry.");
          }
        }
        p.uploaded[slot.kind] = true;
      }

      setProgress("Submitting application for review…");
      const submitted = await memberInvoke<{ reference: string; status: string }>(
        `/api/v1/volunteers/applications/${app.ref}/submit`,
        "POST",
        {
          requestKey: p.submitKey,
          expectedVersion: app.version,
          whatsappOptIn: d.whatsappOptIn
        },
        p.sessionKey
      );

      pendingRef.current = null;
      setSubmittedApp({
        applicationNumber: app.applicationNumber,
        reference: submitted.reference,
        status: submitted.status
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Volunteer application could not be submitted.");
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  const handleStartClaim = async () => {
    if (!guestSessionRef.current || busy) return;
    setBusy(true);
    setError("");
    try {
      await memberInvoke(
        "/api/identity/community/volunteer-claim/start",
        "POST",
        {},
        guestSessionRef.current
      );
      setClaimStarted(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send verification OTP.");
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteClaim = async () => {
    if (!guestSessionRef.current || busy) return;
    if (!/^\d{4,10}$/.test(claimCode.trim()) || claimPassword.length < 8) {
      setError("Enter the OTP code and a password (min 8 characters).");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await memberInvoke(
        "/api/identity/community/volunteer-claim/complete",
        "POST",
        { code: claimCode.trim(), password: claimPassword },
        guestSessionRef.current
      );
      setClaimDone("Account access created! You can now sign in to track your application.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not verify OTP or create account.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyVolunteer = async () => {
    const clean = verifyCode.trim().toUpperCase();
    setVerifyCode(clean);
    if (!/^CGV-[A-F0-9]{24}$/.test(clean)) {
      setVerifyStatus("NOT_VALID");
      return;
    }
    const seq = ++verifySeq.current;
    setVerifyStatus("CHECKING");
    try {
      const res = await fetch(memberEndpoint(`/api/v1/public/volunteers/verify/${clean}`), {
        cache: "no-store"
      });
      if (seq !== verifySeq.current) return;
      if (!res.ok) {
        setVerifyStatus("UNAVAILABLE");
        return;
      }
      const data = (await res.json()) as { valid?: boolean; status?: string };
      setVerifyStatus(data.valid === true && data.status === "ACTIVE" ? "ACTIVE" : "NOT_VALID");
    } catch {
      if (seq === verifySeq.current) setVerifyStatus("UNAVAILABLE");
    }
  };

  const pickerItems: Option[] =
    pickerKind === "dobMonth"
      ? MONTHS
      : pickerKind === "dobDay"
      ? DAYS
      : pickerKind === "dobYear"
      ? YEARS
      : pickerKind === "gender"
      ? GENDERS.map(v => ({ value: v, label: v }))
      : pickerKind === "blood"
      ? BLOOD_GROUPS.map(v => ({ value: v, label: v }))
      : pickerKind === "tshirt"
      ? TSHIRT_SIZES.map(v => ({ value: v, label: v }))
      : pickerKind === "state"
      ? opts?.states ?? []
      : pickerKind === "district"
      ? districts
      : pickerKind === "identity"
      ? IDENTITY_TYPES.map(v => ({ value: v, label: v }))
      : pickerKind === "education"
      ? EDUCATIONS.map(v => ({ value: v, label: v }))
      : pickerKind === "occupation"
      ? OCCUPATIONS.map(v => ({ value: v, label: v }))
      : pickerKind === "department"
      ? opts?.departments ?? []
      : pickerKind === "location"
      ? opts?.states ?? []
      : WORKING_DAYS.map(v => ({ value: v, label: v }));

  return (
    <SafeAreaView style={s.root}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
          <Pressable accessibilityRole="button" onPress={onExit} style={s.backBtn}>
            <Text style={s.backText}>← Back to CareGanga Foundation</Text>
          </Pressable>

          {/* Deep Forest Green Header */}
          <View style={s.hero}>
            <View style={s.heroRow}>
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" style={s.heroTitle}>
                  Volunteer Registration
                </Text>
                <Text style={s.heroSub}>
                  Be the Change. Join Hands for a Better Tomorrow.
                </Text>
              </View>
              <View style={s.freePill}>
                <Text style={s.freePillText}>FREE</Text>
              </View>
            </View>
          </View>

          {/* Functional Tabs */}
          <View style={s.tabBar}>
            <Pressable
              onPress={() => setTab("APPLICATION")}
              style={[s.tabBtn, tab === "APPLICATION" && s.tabBtnActive]}
            >
              <Text style={[s.tabTitle, tab === "APPLICATION" && s.tabTitleActive]}>
                Application Form
              </Text>
              <Text style={[s.tabSub, tab === "APPLICATION" && s.tabSubActive]}>
                Register as a new volunteer
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setTab("VERIFY")}
              style={[s.tabBtn, tab === "VERIFY" && s.tabBtnActive]}
            >
              <Text style={[s.tabTitle, tab === "VERIFY" && s.tabTitleActive]}>
                Verify Volunteer
              </Text>
              <Text style={[s.tabSub, tab === "VERIFY" && s.tabSubActive]}>
                Verify your ID card
              </Text>
            </Pressable>
          </View>

          {tab === "APPLICATION" && !submittedApp && (
            <>
              {/* 4-Step Stepper */}
              <View style={s.stepperCard}>
                <View style={s.stepperRow}>
                  {STEP_LABELS.map((lbl, idx) => {
                    const active = idx === step;
                    const done = idx < step;
                    return (
                      <View key={lbl} style={s.stepItem}>
                        <View
                          style={[
                            s.stepCircle,
                            active && s.stepCircleActive,
                            done && s.stepCircleDone
                          ]}
                        >
                          <Text
                            style={[
                              s.stepNum,
                              (active || done) && s.stepNumActive
                            ]}
                          >
                            {done ? "✓" : idx + 1}
                          </Text>
                        </View>
                        <Text
                          style={[s.stepLabel, active && s.stepLabelActive]}
                          numberOfLines={2}
                        >
                          {lbl}
                        </Text>
                      </View>
                    );
                  })}
                </View>
                <View style={s.stepPill}>
                  <Text style={s.stepPillText}>STEP {step + 1} OF 4</Text>
                </View>
              </View>

              {!!error && (
                <View style={s.errorBox}>
                  <Text style={s.errorText}>{error}</Text>
                </View>
              )}

              {/* STEP 1: PERSONAL DETAILS */}
              {step === 0 && (
                <View style={s.card}>
                  <Text style={s.sectionTitle}>Personal Details</Text>
                  <Text style={s.muted}>Please fill in your correct personal information.</Text>

                  <Text style={s.label}>Full Name (as per ID) *</Text>
                  <TextInput
                    value={d.name}
                    onChangeText={v => change("name", v)}
                    placeholder="Enter your full name"
                    placeholderTextColor="#94A3B8"
                    style={s.input}
                  />

                  <Text style={s.label}>Date of Birth *</Text>
                  <View style={s.row}>
                    <Pressable onPress={() => setPickerKind("dobMonth")} style={[s.dropdown, { flex: 1.3 }]}>
                      <Text style={s.dropdownText} numberOfLines={1}>
                        {MONTHS.find(m => m.value === d.dobMonth)?.label ?? "Month"}
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => setPickerKind("dobDay")} style={[s.dropdown, { flex: 0.8 }]}>
                      <Text style={s.dropdownText}>{d.dobDay || "Day"}</Text>
                    </Pressable>
                    <Pressable onPress={() => setPickerKind("dobYear")} style={[s.dropdown, { flex: 1 }]}>
                      <Text style={s.dropdownText}>{d.dobYear || "Year"}</Text>
                    </Pressable>
                  </View>

                  <Text style={s.label}>Gender *</Text>
                  <Pressable onPress={() => setPickerKind("gender")} style={s.dropdown}>
                    <Text style={s.dropdownText}>{d.gender}</Text>
                  </Pressable>

                  <View style={s.row}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.label}>Blood Group (Optional)</Text>
                      <Pressable onPress={() => setPickerKind("blood")} style={s.dropdown}>
                        <Text style={s.dropdownText}>{d.bloodGroup || "-- Select --"}</Text>
                      </Pressable>
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.label}>T-shirt Size (Optional)</Text>
                      <Pressable onPress={() => setPickerKind("tshirt")} style={s.dropdown}>
                        <Text style={s.dropdownText}>{d.tshirtSize || "-- Select --"}</Text>
                      </Pressable>
                    </View>
                  </View>

                  <Text style={s.label}>Mobile Number *</Text>
                  <View style={s.phoneRow}>
                    <View style={s.prefixBox}>
                      <Text style={s.prefixText}>+91</Text>
                    </View>
                    <TextInput
                      value={d.mobile}
                      onChangeText={v => change("mobile", v.replace(/\D/g, "").slice(0, 10))}
                      keyboardType="phone-pad"
                      placeholder="Enter your mobile number"
                      placeholderTextColor="#94A3B8"
                      style={[s.input, { flex: 1 }]}
                    />
                  </View>

                  <Text style={s.label}>Email Address *</Text>
                  <TextInput
                    value={d.email}
                    onChangeText={v => change("email", v)}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    placeholder="you@example.com"
                    placeholderTextColor="#94A3B8"
                    style={s.input}
                  />

                  <Text style={s.label}>PIN Code *</Text>
                  <TextInput
                    value={d.pin}
                    onChangeText={v => change("pin", v.replace(/\D/g, "").slice(0, 6))}
                    keyboardType="numeric"
                    placeholder="6-digit PIN code"
                    placeholderTextColor="#94A3B8"
                    style={s.input}
                  />
                  {!!pinHint && <Text style={s.pinHint}>{pinHint}</Text>}

                  <View style={s.row}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.label}>State *</Text>
                      <Pressable onPress={() => setPickerKind("state")} style={s.dropdown}>
                        <Text style={s.dropdownText} numberOfLines={1}>
                          {opts?.states.find(x => x.value === d.state)?.label ?? "Select state"}
                        </Text>
                      </Pressable>
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.label}>District *</Text>
                      <Pressable
                        disabled={!d.state}
                        onPress={() => setPickerKind("district")}
                        style={s.dropdown}
                      >
                        <Text style={s.dropdownText} numberOfLines={1}>
                          {districts.find(x => x.value === d.district)?.label ?? "Select district"}
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  <View style={s.row}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.label}>Block / Municipality *</Text>
                      <TextInput
                        value={d.block}
                        onChangeText={v => change("block", v)}
                        placeholder="Block / Municipality"
                        style={s.input}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.label}>Village / Town</Text>
                      <TextInput
                        value={d.village}
                        onChangeText={v => change("village", v)}
                        placeholder="Optional"
                        style={s.input}
                      />
                    </View>
                  </View>

                  <Text style={s.label}>Full Address *</Text>
                  <TextInput
                    value={d.address}
                    onChangeText={v => change("address", v)}
                    multiline
                    placeholder="House no., street, landmark"
                    style={[s.input, { minHeight: 72 }]}
                  />

                  <Text style={s.label}>Member ID or Referral Code (Optional)</Text>
                  <TextInput
                    value={d.referral}
                    onChangeText={v => change("referral", v)}
                    placeholder="Optional referral code"
                    style={s.input}
                  />

                  <Pressable onPress={validateAndAdvance} style={s.primaryBtn}>
                    <Text style={s.primaryBtnText}>Next: Documents &amp; Profile →</Text>
                  </Pressable>
                </View>
              )}

              {/* STEP 2: DOCUMENTS & PROFILE */}
              {step === 1 && (
                <View style={s.card}>
                  <Text style={s.sectionTitle}>Documents &amp; Profile</Text>
                  <Text style={s.muted}>Upload clear photos or PDFs of your ID and PAN card.</Text>

                  <Text style={s.label}>Identity Proof Type *</Text>
                  <Pressable onPress={() => setPickerKind("identity")} style={s.dropdown}>
                    <Text style={s.dropdownText}>{d.identity}</Text>
                  </Pressable>

                  {DOC_SLOTS.map(slot => {
                    const picked = docs[slot.kind];
                    return (
                      <Pressable
                        key={slot.kind}
                        onPress={() => void pickFile(slot.kind, slot.portrait)}
                        style={[s.fileBtn, picked && s.fileBtnDone]}
                      >
                        <Text style={[s.fileBtnText, picked && s.fileBtnTextDone]}>
                          {picked ? `✓ ${picked.name}` : `Upload ${slot.label}`}
                        </Text>
                      </Pressable>
                    );
                  })}

                  <Text style={s.label}>Education Qualification *</Text>
                  <Pressable onPress={() => setPickerKind("education")} style={s.dropdown}>
                    <Text style={s.dropdownText}>{d.education || "Select education"}</Text>
                  </Pressable>

                  <Text style={s.label}>Current Occupation *</Text>
                  <Pressable onPress={() => setPickerKind("occupation")} style={s.dropdown}>
                    <Text style={s.dropdownText}>{d.occupation || "Select occupation"}</Text>
                  </Pressable>

                  <Text style={s.label}>Skills &amp; Experience (Optional)</Text>
                  <TextInput
                    value={d.skills}
                    onChangeText={v => change("skills", v)}
                    multiline
                    placeholder="Teaching, medical aid, logistics, etc."
                    style={[s.input, { minHeight: 72 }]}
                  />

                  <View style={s.row}>
                    <Pressable onPress={() => setStep(0)} style={s.outlineBtn}>
                      <Text style={s.outlineBtnText}>← Back</Text>
                    </Pressable>
                    <Pressable onPress={validateAndAdvance} style={[s.primaryBtn, { flex: 1.5 }]}>
                      <Text style={s.primaryBtnText}>Next: Volunteer Details →</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {/* STEP 3: VOLUNTEER DETAILS */}
              {step === 2 && (
                <View style={s.card}>
                  <Text style={s.sectionTitle}>Volunteer Details</Text>
                  <Text style={s.muted}>Tell us how and where you would like to contribute.</Text>

                  <Text style={s.label}>Preferred Department *</Text>
                  <Pressable onPress={() => setPickerKind("department")} style={s.dropdown}>
                    <Text style={s.dropdownText}>
                      {opts?.departments.find(x => x.value === d.department)?.label ??
                        "Select department"}
                    </Text>
                  </Pressable>

                  <Text style={s.label}>Preferred Working Location *</Text>
                  <Pressable onPress={() => setPickerKind("location")} style={s.dropdown}>
                    <Text style={s.dropdownText}>
                      {opts?.states.find(x => x.value === d.location)?.label ?? "Select state"}
                    </Text>
                  </Pressable>

                  <Text style={s.label}>Availability *</Text>
                  <View style={s.row}>
                    {(
                      [
                        { v: "FULL_TIME", l: "Full-time" },
                        { v: "PART_TIME", l: "Part-time" },
                        { v: "WEEKENDS", l: "Weekends" }
                      ] as const
                    ).map(opt => (
                      <Pressable
                        key={opt.v}
                        onPress={() => change("availability", opt.v)}
                        style={[
                          s.radioChip,
                          d.availability === opt.v && s.radioChipActive
                        ]}
                      >
                        <Text
                          style={[
                            s.radioChipText,
                            d.availability === opt.v && s.radioChipTextActive
                          ]}
                        >
                          {opt.l}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={s.label}>Preferred Working Days *</Text>
                  <Pressable onPress={() => setPickerKind("days")} style={s.dropdown}>
                    <Text style={s.dropdownText}>{d.days || "Select working days"}</Text>
                  </Pressable>

                  <Text style={s.label}>Why do you want to join CareGanga Foundation? *</Text>
                  <TextInput
                    value={d.motivation}
                    onChangeText={v => change("motivation", v)}
                    multiline
                    placeholder="Share your motivation..."
                    style={[s.input, { minHeight: 90 }]}
                  />

                  <View style={s.row}>
                    <Pressable onPress={() => setStep(1)} style={s.outlineBtn}>
                      <Text style={s.outlineBtnText}>← Back</Text>
                    </Pressable>
                    <Pressable onPress={validateAndAdvance} style={[s.primaryBtn, { flex: 1.5 }]}>
                      <Text style={s.primaryBtnText}>Next: Review &amp; Submit →</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {/* STEP 4: REVIEW & SUBMIT */}
              {step === 3 && (
                <View style={s.card}>
                  <Text style={s.sectionTitle}>Review &amp; Submit</Text>

                  <View style={s.summaryBox}>
                    <View style={s.summaryHeader}>
                      <Text style={s.summaryTitle}>Personal Details</Text>
                      <Pressable onPress={() => setStep(0)}>
                        <Text style={s.editLink}>Edit</Text>
                      </Pressable>
                    </View>
                    <Text style={s.summaryLine}>Name: {d.name}</Text>
                    <Text style={s.summaryLine}>DOB: {dobString} · {d.gender}</Text>
                    <Text style={s.summaryLine}>Mobile: +91 {d.mobile} · {d.email}</Text>
                    <Text style={s.summaryLine}>
                      Address: {d.address}, {d.block}, PIN {d.pin}
                    </Text>
                  </View>

                  <View style={s.summaryBox}>
                    <View style={s.summaryHeader}>
                      <Text style={s.summaryTitle}>Documents &amp; Profile</Text>
                      <Pressable onPress={() => setStep(1)}>
                        <Text style={s.editLink}>Edit</Text>
                      </Pressable>
                    </View>
                    <Text style={s.summaryLine}>ID Type: {d.identity}</Text>
                    <Text style={s.summaryLine}>
                      Education: {d.education} · Occupation: {d.occupation}
                    </Text>
                    <Text style={s.summaryLine}>5/5 verification documents attached</Text>
                  </View>

                  <View style={s.summaryBox}>
                    <View style={s.summaryHeader}>
                      <Text style={s.summaryTitle}>Volunteer Details</Text>
                      <Pressable onPress={() => setStep(2)}>
                        <Text style={s.editLink}>Edit</Text>
                      </Pressable>
                    </View>
                    <Text style={s.summaryLine}>
                      Department:{" "}
                      {opts?.departments.find(x => x.value === d.department)?.label ?? d.department}
                    </Text>
                    <Text style={s.summaryLine}>
                      Availability: {d.availability} · {d.days}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => change("whatsappOptIn", !d.whatsappOptIn)}
                    style={s.checkRow}
                  >
                    <View style={[s.box, d.whatsappOptIn && s.boxChecked]}>
                      {d.whatsappOptIn && <Text style={s.checkMark}>✓</Text>}
                    </View>
                    <Text style={s.checkText}>
                      Receive application updates on WhatsApp (Optional)
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => change("consent", !d.consent)}
                    style={s.checkRow}
                  >
                    <View style={[s.box, d.consent && s.boxChecked]}>
                      {d.consent && <Text style={s.checkMark}>✓</Text>}
                    </View>
                    <Text style={s.checkText}>
                      I confirm all details and documents provided are authentic and authorize
                      CareGanga Foundation to review my volunteer application. *
                    </Text>
                  </Pressable>

                  {!!progress && (
                    <View style={s.progressRow}>
                      <ActivityIndicator size="small" color="#064E3B" />
                      <Text style={s.muted}>{progress}</Text>
                    </View>
                  )}

                  <View style={s.row}>
                    <Pressable disabled={busy} onPress={() => setStep(2)} style={s.outlineBtn}>
                      <Text style={s.outlineBtnText}>← Back</Text>
                    </Pressable>
                    <Pressable
                      disabled={busy}
                      onPress={() => void handleSubmitGuest()}
                      style={[s.primaryBtn, { flex: 1.6 }, busy && { opacity: 0.6 }]}
                    >
                      <Text style={s.primaryBtnText}>
                        {busy ? "Submitting…" : "Submit Application"}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}

              <Pressable onPress={() => setTab("SIGNIN")} style={s.signInLinkBtn}>
                <Text style={s.signInLinkText}>Already have a volunteer account? Sign in</Text>
              </Pressable>
            </>
          )}

          {/* SUBMISSION CONFIRMATION */}
          {tab === "APPLICATION" && submittedApp && (
            <View style={s.card}>
              <Text style={s.successTitle}>Application Submitted!</Text>
              <Text style={s.muted}>
                Your volunteer application has been submitted for independent Foundation review.
              </Text>
              <View style={s.appIdBanner}>
                <Text style={s.appIdLabel}>APPLICATION ID</Text>
                <Text style={s.appIdValue}>{submittedApp.applicationNumber}</Text>
                <Text style={s.muted}>Reference: {submittedApp.reference}</Text>
              </View>

              <View style={s.summaryBox}>
                <Text style={s.summaryTitle}>Set Up Account Access (Optional)</Text>
                {!claimStarted ? (
                  <Pressable onPress={() => void handleStartClaim()} style={s.outlineBtn}>
                    <Text style={s.outlineBtnText}>Send Verification OTP</Text>
                  </Pressable>
                ) : !claimDone ? (
                  <View style={{ gap: 8 }}>
                    <TextInput
                      value={claimCode}
                      onChangeText={setClaimCode}
                      placeholder="Enter OTP code"
                      keyboardType="numeric"
                      style={s.input}
                    />
                    <TextInput
                      value={claimPassword}
                      onChangeText={setClaimPassword}
                      placeholder="Choose password (min 8 chars)"
                      secureTextEntry
                      style={s.input}
                    />
                    <Pressable onPress={() => void handleCompleteClaim()} style={s.primaryBtn}>
                      <Text style={s.primaryBtnText}>Complete Account Setup</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Text style={s.successLine}>{claimDone}</Text>
                )}
              </View>

              <Pressable
                onPress={() => {
                  setSubmittedApp(null);
                  setD(EMPTY_GUEST);
                  setDocs({});
                  setStep(0);
                }}
                style={s.outlineBtn}
              >
                <Text style={s.outlineBtnText}>Submit Another Application</Text>
              </Pressable>
            </View>
          )}

          {/* VERIFY VOLUNTEER TAB */}
          {tab === "VERIFY" && (
            <View style={s.card}>
              <Text style={s.sectionTitle}>Verify Volunteer ID Card</Text>
              <Text style={s.muted}>
                Enter the Volunteer Verification Code (e.g. CGV-...) printed on the ID card.
              </Text>
              <TextInput
                value={verifyCode}
                onChangeText={setVerifyCode}
                autoCapitalize="characters"
                maxLength={28}
                placeholder="CGV-XXXXXXXXXXXXXXXXXXXXXXXX"
                placeholderTextColor="#94A3B8"
                style={s.input}
              />
              <Pressable onPress={() => void handleVerifyVolunteer()} style={s.primaryBtn}>
                <Text style={s.primaryBtnText}>
                  {verifyStatus === "CHECKING" ? "Checking…" : "Verify ID Card"}
                </Text>
              </Pressable>

              {verifyStatus === "ACTIVE" && (
                <View style={s.verifySuccess}>
                  <Text style={s.verifySuccessText}>
                    ✓ Active CareGanga Foundation Volunteer ID verified.
                  </Text>
                </View>
              )}
              {verifyStatus === "NOT_VALID" && (
                <View style={s.errorBox}>
                  <Text style={s.errorText}>
                    No active volunteer record matches this verification code.
                  </Text>
                </View>
              )}
              {verifyStatus === "UNAVAILABLE" && (
                <View style={s.errorBox}>
                  <Text style={s.errorText}>Verification service unavailable right now.</Text>
                </View>
              )}
            </View>
          )}

          {/* EXISTING ACCOUNT SIGN IN */}
          {tab === "SIGNIN" && (
            <View style={{ gap: 12 }}>
              <Pressable onPress={() => setTab("APPLICATION")} style={s.outlineBtn}>
                <Text style={s.outlineBtnText}>← Back to Volunteer Registration</Text>
              </Pressable>
              {!token ? (
                <NativeCommunityAuth
                  onSignedIn={async s => {
                    await SecureStore.setItemAsync(SESSION_KEY, s);
                    await loadSignedIn(s);
                  }}
                />
              ) : (
                <View style={s.card}>
                  <Text style={s.sectionTitle}>My Volunteer Applications</Text>
                  {apps.map(a => (
                    <View key={a.ref} style={s.summaryBox}>
                      <Text style={s.summaryTitle}>{a.applicationNumber}</Text>
                      <Text style={s.summaryLine}>Status: {a.status}</Text>
                    </View>
                  ))}
                  {profile && (
                    <NativeVolunteerCard
                      token={token}
                      onExpired={() => {
                        setToken(null);
                        setApps([]);
                        setProfile(null);
                        void SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined);
                      }}
                    />
                  )}
                  <Pressable
                    onPress={() => {
                      setToken(null);
                      setApps([]);
                      setProfile(null);
                      void SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined);
                    }}
                    style={s.outlineBtn}
                  >
                    <Text style={s.outlineBtnText}>Sign out</Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Dropdown Picker Modal */}
      <Modal
        visible={Boolean(pickerKind)}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerKind(null)}
      >
        <View style={s.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPickerKind(null)} />
          <View style={s.modalSheet}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>
                {pickerKind === "state"
                  ? "Select State"
                  : pickerKind === "district"
                  ? "Select District"
                  : pickerKind === "dobMonth"
                  ? "Select Month"
                  : pickerKind === "dobDay"
                  ? "Select Day"
                  : pickerKind === "dobYear"
                  ? "Select Year"
                  : pickerKind === "gender"
                  ? "Select Gender"
                  : pickerKind === "blood"
                  ? "Select Blood Group"
                  : pickerKind === "tshirt"
                  ? "Select T-shirt Size"
                  : pickerKind === "identity"
                  ? "Select ID Proof Type"
                  : pickerKind === "education"
                  ? "Select Education"
                  : pickerKind === "occupation"
                  ? "Select Occupation"
                  : pickerKind === "department"
                  ? "Select Department"
                  : pickerKind === "location"
                  ? "Select Preferred Location"
                  : "Select Availability"}
              </Text>
              <Pressable accessibilityRole="button" onPress={() => setPickerKind(null)} style={s.modalCloseBtn}>
                <Text style={s.modalCloseText}>Close</Text>
              </Pressable>
            </View>
            {(pickerItems.length > 6 || pickerKind === "state" || pickerKind === "district") && (
              <TextInput
                value={pickerSearch}
                onChangeText={setPickerSearch}
                placeholder="Type to search..."
                placeholderTextColor="#94A3B8"
                style={s.modalSearchInput}
                autoCorrect={false}
              />
            )}
            <ScrollView style={{ maxHeight: 340, flexGrow: 0 }} keyboardShouldPersistTaps="handled">
              {(() => {
                const q = pickerSearch.trim().toLowerCase();
                const filtered = q
                  ? pickerItems.filter(item => item.label.toLowerCase().includes(q))
                  : pickerItems;
                if (!filtered.length) {
                  return (
                    <Text style={s.modalEmptyText}>
                      {pickerKind === "district" && !d.state
                        ? "Please select a State first."
                        : pickerItems.length === 0
                        ? "No options available right now. Check connection."
                        : "No matching options found."}
                    </Text>
                  );
                }
                return filtered.map(item => (
                  <Pressable
                    key={item.value}
                    onPress={() => {
                      if (pickerKind === "dobMonth") change("dobMonth", item.value);
                      else if (pickerKind === "dobDay") change("dobDay", item.value);
                      else if (pickerKind === "dobYear") change("dobYear", item.value);
                      else if (pickerKind === "gender") change("gender", item.value);
                      else if (pickerKind === "blood") change("bloodGroup", item.value);
                      else if (pickerKind === "tshirt") change("tshirtSize", item.value);
                      else if (pickerKind === "state") change("state", item.value);
                      else if (pickerKind === "district") change("district", item.value);
                      else if (pickerKind === "identity") change("identity", item.value);
                      else if (pickerKind === "education") change("education", item.value);
                      else if (pickerKind === "occupation") change("occupation", item.value);
                      else if (pickerKind === "department") change("department", item.value);
                      else if (pickerKind === "location") change("location", item.value);
                      else if (pickerKind === "days") change("days", item.value);
                      setPickerKind(null);
                    }}
                    style={s.pickerRow}
                  >
                    <Text style={s.pickerText}>{item.label}</Text>
                  </Pressable>
                ));
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F8FAFC" },
  page: { padding: 14, gap: 12, paddingBottom: 40 },
  backBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  backText: { fontSize: 12.5, fontWeight: "700", color: "#064E3B" },
  hero: {
    backgroundColor: "#064E3B",
    borderRadius: 14,
    padding: 16
  },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  heroTitle: { fontSize: 20, fontWeight: "800", color: "#FFFFFF" },
  heroSub: { fontSize: 12.5, color: "#D1FAE5", marginTop: 3 },
  freePill: {
    backgroundColor: "#14532D",
    borderWidth: 1,
    borderColor: "#34D399",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8
  },
  freePillText: { fontSize: 11.5, fontWeight: "800", color: "#FFFFFF" },
  tabBar: { flexDirection: "row", gap: 8 },
  tabBtn: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 12,
    gap: 2
  },
  tabBtnActive: { backgroundColor: "#064E3B", borderColor: "#064E3B" },
  tabTitle: { fontSize: 13.5, fontWeight: "800", color: "#0F172A" },
  tabTitleActive: { color: "#FFFFFF" },
  tabSub: { fontSize: 11, color: "#64748B" },
  tabSubActive: { color: "#D1FAE5" },
  stepperCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    gap: 10
  },
  stepperRow: { flexDirection: "row", justifyContent: "space-between", gap: 4 },
  stepItem: { flex: 1, alignItems: "center", gap: 4 },
  stepCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center"
  },
  stepCircleActive: { backgroundColor: "#064E3B" },
  stepCircleDone: { backgroundColor: "#10B981" },
  stepNum: { fontSize: 12, fontWeight: "800", color: "#64748B" },
  stepNumActive: { color: "#FFFFFF" },
  stepLabel: { fontSize: 10.5, fontWeight: "600", color: "#64748B", textAlign: "center" },
  stepLabelActive: { color: "#064E3B", fontWeight: "700" },
  stepPill: {
    alignSelf: "flex-start",
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8
  },
  stepPillText: { fontSize: 11, fontWeight: "800", color: "#064E3B" },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    gap: 10
  },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A" },
  muted: { fontSize: 12, color: "#64748B" },
  label: { fontSize: 11.5, fontWeight: "700", color: "#334155", marginTop: 2 },
  input: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 48,
    fontSize: 14,
    color: "#0F172A",
    backgroundColor: "#FFFFFF"
  },
  row: { flexDirection: "row", gap: 8 },
  phoneRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  prefixBox: {
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    justifyContent: "center"
  },
  prefixText: { fontSize: 14, fontWeight: "700", color: "#0F172A" },
  pinHint: { fontSize: 12, fontWeight: "600", color: "#059669" },
  dropdown: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: "#FFFFFF"
  },
  dropdownText: { fontSize: 13.5, fontWeight: "600", color: "#0F172A" },
  fileBtn: {
    borderWidth: 1,
    borderColor: "#064E3B",
    borderStyle: "dashed",
    borderRadius: 10,
    minHeight: 48,
    paddingHorizontal: 12,
    justifyContent: "center",
    backgroundColor: "#ECFDF5"
  },
  fileBtnDone: { borderStyle: "solid", backgroundColor: "#DCFCE7", borderColor: "#16A34A" },
  fileBtnText: { fontSize: 13, fontWeight: "700", color: "#064E3B" },
  fileBtnTextDone: { color: "#166534" },
  radioChip: {
    flex: 1,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF"
  },
  radioChipActive: { backgroundColor: "#064E3B", borderColor: "#064E3B" },
  radioChipText: { fontSize: 12.5, fontWeight: "700", color: "#334155" },
  radioChipTextActive: { color: "#FFFFFF" },
  summaryBox: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 12,
    gap: 4
  },
  summaryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 2
  },
  summaryTitle: { fontSize: 13.5, fontWeight: "800", color: "#0F172A" },
  editLink: { fontSize: 12.5, fontWeight: "700", color: "#064E3B" },
  summaryLine: { fontSize: 12.5, color: "#334155" },
  checkRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingVertical: 4 },
  box: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2
  },
  boxChecked: { backgroundColor: "#064E3B", borderColor: "#064E3B" },
  checkMark: { fontSize: 11, fontWeight: "800", color: "#FFFFFF" },
  checkText: { flex: 1, fontSize: 12.5, color: "#334155", lineHeight: 18 },
  progressRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  primaryBtn: {
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: "#064E3B",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14
  },
  primaryBtnText: { fontSize: 14, fontWeight: "700", color: "#FFFFFF" },
  outlineBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12
  },
  outlineBtnText: { fontSize: 13.5, fontWeight: "700", color: "#334155" },
  errorBox: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 10,
    padding: 12
  },
  errorText: { fontSize: 12.5, fontWeight: "600", color: "#DC2626" },
  signInLinkBtn: { alignItems: "center", paddingVertical: 8 },
  signInLinkText: { fontSize: 13, fontWeight: "700", color: "#064E3B" },
  successTitle: { fontSize: 18, fontWeight: "800", color: "#064E3B" },
  successLine: { fontSize: 13, fontWeight: "700", color: "#166534" },
  appIdBanner: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 12,
    padding: 14,
    gap: 4
  },
  appIdLabel: { fontSize: 11, fontWeight: "700", color: "#064E3B" },
  appIdValue: { fontSize: 20, fontWeight: "800", color: "#064E3B" },
  verifySuccess: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 10,
    padding: 12
  },
  verifySuccessText: { fontSize: 13, fontWeight: "700", color: "#166534" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end"
  },
  modalSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    maxHeight: "75%",
    width: "100%",
    maxWidth: 560,
    alignSelf: "center"
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12
  },
  modalTitle: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  modalCloseBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: "#F1F5F9"
  },
  modalCloseText: { fontSize: 13, fontWeight: "700", color: "#334155" },
  modalSearchInput: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    color: "#0F172A",
    backgroundColor: "#F8FAFC",
    marginBottom: 10
  },
  modalEmptyText: {
    paddingVertical: 20,
    textAlign: "center",
    color: "#64748B",
    fontSize: 13,
    fontWeight: "600"
  },
  pickerRow: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#F1F5F9", minHeight: 48, justifyContent: "center" },
  pickerText: { fontSize: 14, fontWeight: "600", color: "#0F172A" }
});
