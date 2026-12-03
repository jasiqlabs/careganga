import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import type {
  CG04VolunteerApplication,
  CG04VolunteerEvidenceClass,
  CG04VolunteerEvidenceStatus
} from "@careganga/api-contracts";
import { identityRequest } from "../identity-access/http-client";

type Option = { value: string; label: string };
type Options = {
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

type Form = {
  firstName: string;
  lastName: string;
  mobile: string;
  email: string;
  dob: string;
  gender: string;
  blood: string;
  address: string;
  city: string;
  state: string;
  district: string;
  pin: string;
  department: string;
  availability: string;
  referral: string;
  experience: string;
  identity: string;
  consent: boolean;
};

const EMPTY_FORM: Form = {
  firstName: "",
  lastName: "",
  mobile: "",
  email: "",
  dob: "",
  gender: "",
  blood: "",
  address: "",
  city: "",
  state: "",
  district: "",
  pin: "",
  department: "",
  availability: "",
  referral: "",
  experience: "",
  identity: "Voter ID Card",
  consent: false
};

const FILE_KINDS: CG04VolunteerEvidenceClass[] = [
  "VOLUNTEER_IDENTITY_PROOF",
  "VOLUNTEER_IDENTITY_BACK",
  "VOLUNTEER_PORTRAIT",
  "VOLUNTEER_PAN_FRONT",
  "VOLUNTEER_PAN_BACK"
];

const IDENTITY_TYPES = [
  "Voter ID Card",
  "Aadhaar Card",
  "PAN Card",
  "Passport",
  "Driving Licence",
  "Ration Card",
  "Other"
];

const GENDERS = ["Male", "Female", "Other"];
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function human(v: string): string {
  return v
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b[a-z]/g, c => c.toUpperCase());
}

async function readBytes(doc: PickedDoc): Promise<Uint8Array> {
  if (Platform.OS === "web") {
    if (doc.webFile) {
      return new Uint8Array(await doc.webFile.arrayBuffer());
    }
    const res = await fetch(doc.uri);
    return new Uint8Array(await res.arrayBuffer());
  }
  const f = new File(doc.uri);
  return await f.bytes();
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

function randomHex64(): string {
  const bytes = Crypto.getRandomBytes(32);
  return Array.from(bytes, x => x.toString(16).padStart(2, "0")).join("");
}

export function NativeVolunteerStaffRegistration({
  token,
  onCancel,
  onSaved,
  onExpired
}: {
  token: string;
  onCancel: () => void;
  onSaved: (applicationNumber: string) => void;
  onExpired: () => void;
}) {
  const [d, setD] = useState<Form>(EMPTY_FORM);
  const [opts, setOpts] = useState<Options | null>(null);
  const [districts, setDistricts] = useState<Option[]>([]);
  const [files, setFiles] = useState<Partial<Record<CG04VolunteerEvidenceClass, PickedDoc>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [pinHint, setPinHint] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [pickerKind, setPickerKind] = useState<
    null | "gender" | "blood" | "state" | "district" | "department" | "availability" | "identity"
  >(null);

  const pending = useRef<{
    key: string;
    requestKey: string;
    submitKey: string;
    whatsappOptIn: boolean;
    record?: CG04VolunteerApplication;
    uploadKeys: Partial<Record<CG04VolunteerEvidenceClass, string>>;
    uploaded: Partial<Record<CG04VolunteerEvidenceClass, boolean>>;
  } | null>(null);
  const running = useRef(false);
  const alive = useRef(true);

  async function req<T>(
    path: string,
    body?: Record<string, unknown>,
    regKey?: string
  ): Promise<T> {
    const r = await identityRequest(path, {
      method: body ? "POST" : "GET",
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + token,
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(regKey ? { "x-volunteer-registration": regKey } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    if (r.status === 401) {
      onExpired();
      throw Error("Sign in again.");
    }
    const result = await r.json().catch(() => null);
    if (!r.ok || !result) {
      throw Object.assign(
        Error(
          typeof result?.message === "string"
            ? result.message
            : "Volunteer registration could not be confirmed."
        ),
        { status: r.status }
      );
    }
    return result as T;
  }

  useEffect(() => {
    alive.current = true;
    let active = true;
    void req<Options>("/api/v1/volunteers/applications/registration-options")
      .then(v => {
        if (active) setOpts(v);
      })
      .catch(e => {
        if (active) setError(e instanceof Error ? e.message : "Registration options unavailable.");
      });
    return () => {
      active = false;
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    setDistricts([]);
    if (!d.state) return;
    let active = true;
    void req<Options>(
      "/api/v1/volunteers/applications/registration-options?stateRef=" +
        encodeURIComponent(d.state)
    )
      .then(v => {
        if (active) setDistricts(v.districts);
      })
      .catch(e => {
        if (active) setError(e instanceof Error ? e.message : "Districts unavailable.");
      });
    return () => {
      active = false;
    };
  }, [d.state]);

  useEffect(() => {
    if (!/^[1-9][0-9]{5}$/.test(d.pin) || pending.current) {
      setPinHint("");
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      void req<{
        matches: { stateRef: string; districtRef: string; state: string; district: string }[];
      }>("/api/v1/volunteers/applications/registration-postal-lookup?pin=" + d.pin)
        .then(v => {
          if (!active) return;
          const m = v.matches.length === 1 ? v.matches[0] : null;
          if (m) {
            setD(x =>
              x.pin === d.pin && !x.state && !x.district
                ? { ...x, state: m.stateRef, district: m.districtRef }
                : x
            );
            setPinHint(`${m.district}, ${m.state} · check the selected location.`);
          } else {
            setPinHint("Select the state and district manually.");
          }
        })
        .catch(() => {
          if (active) setPinHint("PIN lookup unavailable. Select the location manually.");
        });
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [d.pin]);

  const locked = busy || Boolean(pending.current);
  const change = (k: keyof Form, v: string | boolean) =>
    setD(x => (k === "state" ? { ...x, state: String(v), district: "" } : { ...x, [k]: v }));

  const pickFile = async (kind: CG04VolunteerEvidenceClass) => {
    if (locked) return;
    const portrait = kind === "VOLUNTEER_PORTRAIT";
    const allowedMimes = portrait
      ? ["image/jpeg", "image/png", "image/webp"]
      : ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    const result = await DocumentPicker.getDocumentAsync({
      type: allowedMimes,
      multiple: false,
      copyToCacheDirectory: true
    });
    if (result.canceled) return;
    const asset = result.assets?.[0];
    if (!asset?.uri) return;
    const mime = asset.mimeType || "application/octet-stream";
    const size = asset.size ?? 0;
    const maxBytes = portrait ? 5242880 : 10485760;
    if (size < 1 || size > maxBytes || !allowedMimes.includes(mime)) {
      setError(`Choose a supported ${portrait ? "photo under 5 MB." : "document under 10 MB."}`);
      return;
    }
    setError("");
    setFiles(prev => ({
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

  const handleSubmit = async () => {
    if (running.current) return;
    setError("");
    if (!d.firstName.trim()) {
      setError("First name is required.");
      return;
    }
    if (!/^[6-9][0-9]{9}$/.test(d.mobile.trim())) {
      setError("A valid 10-digit mobile number (starting with 6–9) is required.");
      return;
    }
    if (!d.email.trim()) {
      setError("Email address is required.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.dob.trim())) {
      setError("Date of birth must be in YYYY-MM-DD format.");
      return;
    }
    if (!d.gender || !d.state || !d.district || !d.department || !d.availability) {
      setError("Select gender, state, district, department, and availability.");
      return;
    }
    if (d.address.trim().length < 5 || d.city.trim().length < 2 || !/^[1-9][0-9]{5}$/.test(d.pin)) {
      setError("Enter a valid address (min 5 chars), city, and 6-digit PIN code.");
      return;
    }
    if (!d.consent || !files.VOLUNTEER_IDENTITY_PROOF) {
      setError("Confirm applicant consent and select the front identity document.");
      return;
    }

    running.current = true;
    setBusy(true);
    try {
      if (!pending.current) {
        pending.current = {
          key: "vg_" + randomHex64(),
          requestKey: Crypto.randomUUID(),
          submitKey: Crypto.randomUUID(),
          whatsappOptIn,
          uploadKeys: {},
          uploaded: {}
        };
      }
      const p = pending.current;
      if (!p.record) {
        setProgress("Creating volunteer application…");
        const draft = {
          requestKey: p.requestKey,
          firstName: d.firstName.trim(),
          lastName: d.lastName.trim(),
          dateOfBirth: d.dob.trim(),
          gender: d.gender,
          bloodGroup: d.blood || null,
          address: d.address.trim(),
          city: d.city.trim(),
          village: "",
          pinCode: d.pin.trim(),
          stateRef: d.state,
          districtRef: d.district,
          branchRef: null,
          departmentRef: d.department,
          availability: d.availability,
          skills: [],
          experience: d.experience.trim(),
          referral: d.referral.trim(),
          consent: true,
          profile: { identityType: d.identity }
        };
        const saved = await req<{ record: CG04VolunteerApplication }>(
          "/api/v1/volunteers/applications/staff-registration",
          { contact: { mobile: d.mobile.trim(), email: d.email.trim() }, draft, sessionKey: p.key }
        );
        p.record = saved.record;
      }

      const app = p.record;
      for (const kind of FILE_KINDS) {
        const doc = files[kind];
        if (!doc || p.uploaded[kind]) continue;
        setProgress("Securing " + human(kind.replace(/^VOLUNTEER_/, "")) + "…");
        const bytes = await readBytes(doc);
        const hash = await sha256Hex(bytes);
        const requestKey = p.uploadKeys[kind] ?? (p.uploadKeys[kind] = Crypto.randomUUID());
        const intent = await req<CG04VolunteerEvidenceStatus>(
          "/api/v1/volunteers/applications/staff-registration/intents",
          {
            applicationRef: app.ref,
            applicationVersion: app.version,
            requestKey,
            classification: kind,
            mime: doc.mimeType,
            sizeBytes: bytes.byteLength,
            sha256: hash
          },
          p.key
        );
        if (intent.cleanVerified) {
          p.uploaded[kind] = true;
          continue;
        }
        if (intent.status !== "UPLOAD_READY" || !intent.uploadUrl || !intent.uploadHeaders) {
          throw Error("Document upload is not ready. Retry the same registration.");
        }
        const uploadBody = doc.webFile ?? bytes;
        const upload = await fetch(intent.uploadUrl, {
          method: "PUT",
          headers: intent.uploadHeaders,
          body: uploadBody as BodyInit
        });
        if (!upload.ok && ![409, 412].includes(upload.status)) {
          throw Error("Document transfer failed. Retry the same registration.");
        }
        const checked = await req<CG04VolunteerEvidenceStatus>(
          `/api/v1/volunteers/applications/staff-registration/intents/${intent.uploadRef}/confirm`,
          {},
          p.key
        );
        if (!checked.cleanVerified) {
          throw Error("Document security verification is not confirmed. Retry or replace the file.");
        }
        p.uploaded[kind] = true;
      }

      setProgress("Submitting for independent review…");
      const result = await req<{ reference: string; status: string }>(
        `/api/v1/volunteers/applications/staff-registration/${app.ref}/submit`,
        {
          requestKey: p.submitKey,
          expectedVersion: app.version,
          whatsappOptIn: p.whatsappOptIn
        },
        p.key
      );
      if (!result.reference || !result.status) {
        throw Error("Submission not confirmed. Retry the same registration.");
      }
      pending.current = null;
      if (alive.current) onSaved(app.applicationNumber);
    } catch (e) {
      if (!pending.current?.record && e && typeof e === "object" && "status" in e && e.status === 400) {
        pending.current = null;
      }
      if (alive.current) {
        setError(e instanceof Error ? e.message : "Registration could not be confirmed.");
      }
    } finally {
      running.current = false;
      if (alive.current) {
        setBusy(false);
        setProgress("");
      }
    }
  };

  const pickerItems: Option[] =
    pickerKind === "gender"
      ? GENDERS.map(v => ({ value: v, label: v }))
      : pickerKind === "blood"
      ? BLOOD_GROUPS.map(v => ({ value: v, label: v }))
      : pickerKind === "state"
      ? opts?.states ?? []
      : pickerKind === "district"
      ? districts
      : pickerKind === "department"
      ? opts?.departments ?? []
      : pickerKind === "availability"
      ? (opts?.availabilities ?? []).map(v => ({ value: v, label: human(v) }))
      : IDENTITY_TYPES.map(v => ({ value: v, label: v }));

  return (
    <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
      <View style={s.card}>
        <Text style={s.title}>Add Volunteer (Staff Registration)</Text>
        <Text style={s.muted}>
          Submits a real volunteer application for independent review in the Foundation directory.
        </Text>

        <Text style={s.label}>FIRST NAME *</Text>
        <TextInput
          value={d.firstName}
          onChangeText={v => change("firstName", v)}
          editable={!locked}
          placeholder="e.g. Aarav"
          style={s.input}
        />

        <Text style={s.label}>LAST NAME</Text>
        <TextInput
          value={d.lastName}
          onChangeText={v => change("lastName", v)}
          editable={!locked}
          placeholder="e.g. Sharma"
          style={s.input}
        />

        <Text style={s.label}>MOBILE NUMBER *</Text>
        <TextInput
          value={d.mobile}
          onChangeText={v => change("mobile", v.replace(/\D/g, "").slice(0, 10))}
          editable={!locked}
          keyboardType="phone-pad"
          placeholder="10-digit mobile"
          style={s.input}
        />

        <Text style={s.label}>EMAIL *</Text>
        <TextInput
          value={d.email}
          onChangeText={v => change("email", v)}
          editable={!locked}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="volunteer@example.org"
          style={s.input}
        />

        <Text style={s.label}>DATE OF BIRTH (YYYY-MM-DD) *</Text>
        <TextInput
          value={d.dob}
          onChangeText={v => change("dob", v)}
          editable={!locked}
          placeholder="YYYY-MM-DD"
          style={s.input}
        />

        <View style={s.row}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.label}>GENDER *</Text>
            <Pressable
              disabled={locked}
              onPress={() => setPickerKind("gender")}
              style={s.dropdown}
            >
              <Text style={s.dropdownText}>{d.gender || "Select"}</Text>
            </Pressable>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.label}>BLOOD GROUP</Text>
            <Pressable
              disabled={locked}
              onPress={() => setPickerKind("blood")}
              style={s.dropdown}
            >
              <Text style={s.dropdownText}>{d.blood || "Optional"}</Text>
            </Pressable>
          </View>
        </View>

        <Text style={s.label}>ADDRESS (MIN 5 CHARS) *</Text>
        <TextInput
          value={d.address}
          onChangeText={v => change("address", v)}
          editable={!locked}
          placeholder="House / street / village"
          style={s.input}
        />

        <View style={s.row}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.label}>CITY / VILLAGE *</Text>
            <TextInput
              value={d.city}
              onChangeText={v => change("city", v)}
              editable={!locked}
              placeholder="City"
              style={s.input}
            />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.label}>PIN CODE *</Text>
            <TextInput
              value={d.pin}
              onChangeText={v => change("pin", v.replace(/\D/g, "").slice(0, 6))}
              editable={!locked}
              keyboardType="numeric"
              placeholder="6-digit PIN"
              style={s.input}
            />
          </View>
        </View>
        {!!pinHint && <Text style={s.muted}>{pinHint}</Text>}

        <View style={s.row}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.label}>STATE *</Text>
            <Pressable
              disabled={locked}
              onPress={() => setPickerKind("state")}
              style={s.dropdown}
            >
              <Text style={s.dropdownText} numberOfLines={1}>
                {opts?.states.find(x => x.value === d.state)?.label ?? "Select state"}
              </Text>
            </Pressable>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.label}>DISTRICT *</Text>
            <Pressable
              disabled={locked || !d.state}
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
            <Text style={s.label}>PREFERRED DEPARTMENT *</Text>
            <Pressable
              disabled={locked}
              onPress={() => setPickerKind("department")}
              style={s.dropdown}
            >
              <Text style={s.dropdownText} numberOfLines={1}>
                {opts?.departments.find(x => x.value === d.department)?.label ?? "Select department"}
              </Text>
            </Pressable>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.label}>AVAILABILITY *</Text>
            <Pressable
              disabled={locked}
              onPress={() => setPickerKind("availability")}
              style={s.dropdown}
            >
              <Text style={s.dropdownText} numberOfLines={1}>
                {d.availability ? human(d.availability) : "Select"}
              </Text>
            </Pressable>
          </View>
        </View>

        <Text style={s.label}>IDENTITY DOCUMENT TYPE *</Text>
        <Pressable
          disabled={locked}
          onPress={() => setPickerKind("identity")}
          style={s.dropdown}
        >
          <Text style={s.dropdownText}>{d.identity}</Text>
        </Pressable>

        <Pressable
          disabled={locked}
          onPress={() => void pickFile("VOLUNTEER_IDENTITY_PROOF")}
          style={s.fileBtn}
        >
          <Text style={s.fileBtnText}>
            {files.VOLUNTEER_IDENTITY_PROOF
              ? `✓ ${files.VOLUNTEER_IDENTITY_PROOF.name}`
              : `Choose ${d.identity} Front *`}
          </Text>
        </Pressable>

        <Pressable
          disabled={locked}
          onPress={() => void pickFile("VOLUNTEER_PORTRAIT")}
          style={s.fileBtn}
        >
          <Text style={s.fileBtnText}>
            {files.VOLUNTEER_PORTRAIT
              ? `✓ ${files.VOLUNTEER_PORTRAIT.name}`
              : "Choose Profile Photo (Optional)"}
          </Text>
        </Pressable>

        <Pressable
          disabled={locked}
          onPress={() => setWhatsappOptIn(v => !v)}
          style={s.checkRow}
        >
          <View style={[s.box, whatsappOptIn && s.boxChecked]}>
            {whatsappOptIn && <Text style={s.checkMark}>✓</Text>}
          </View>
          <Text style={s.checkText}>
            Applicant agreed to receive application updates on WhatsApp (optional).
          </Text>
        </Pressable>

        <Pressable
          disabled={locked}
          onPress={() => change("consent", !d.consent)}
          style={s.checkRow}
        >
          <View style={[s.box, d.consent && s.boxChecked]}>
            {d.consent && <Text style={s.checkMark}>✓</Text>}
          </View>
          <Text style={s.checkText}>
            I confirm the applicant authorized this registration and use of their identity
            documents for Foundation review. *
          </Text>
        </Pressable>

        {!!error && <Text style={s.error}>{error}</Text>}
        {!!progress && (
          <View style={s.progressRow}>
            <ActivityIndicator size="small" color="#10B981" />
            <Text style={s.muted}>{progress}</Text>
          </View>
        )}

        <View style={s.row}>
          <Pressable disabled={busy} onPress={onCancel} style={s.cancelBtn}>
            <Text style={s.cancelBtnText}>Cancel</Text>
          </Pressable>
          <Pressable
            disabled={busy || !opts}
            onPress={() => void handleSubmit()}
            style={[s.submitBtn, (busy || !opts) && { opacity: 0.5 }]}
          >
            <Text style={s.submitBtnText}>
              {busy ? "Submitting…" : pending.current ? "Retry Add Volunteer" : "Add Volunteer"}
            </Text>
          </Pressable>
        </View>
      </View>

      <Modal
        visible={Boolean(pickerKind)}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerKind(null)}
      >
        <View style={s.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPickerKind(null)} />
          <View style={s.modalSheet}>
            <ScrollView style={{ maxHeight: 360 }}>
              {pickerItems.map(item => (
                <Pressable
                  key={item.value}
                  onPress={() => {
                    if (pickerKind === "gender") change("gender", item.value);
                    else if (pickerKind === "blood") change("blood", item.value);
                    else if (pickerKind === "state") change("state", item.value);
                    else if (pickerKind === "district") change("district", item.value);
                    else if (pickerKind === "department") change("department", item.value);
                    else if (pickerKind === "availability") change("availability", item.value);
                    else if (pickerKind === "identity") change("identity", item.value);
                    setPickerKind(null);
                  }}
                  style={s.pickerRow}
                >
                  <Text style={s.pickerText}>{item.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  body: { padding: 14, paddingBottom: 40 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    gap: 10
  },
  title: { fontSize: 16, fontWeight: "800", color: "#0F172A" },
  muted: { fontSize: 12, color: "#64748B" },
  label: { fontSize: 10.5, fontWeight: "700", color: "#64748B", letterSpacing: 0.4, marginTop: 2 },
  input: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 46,
    fontSize: 13.5,
    color: "#0F172A",
    backgroundColor: "#FFFFFF"
  },
  row: { flexDirection: "row", gap: 8 },
  dropdown: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 10,
    minHeight: 46,
    justifyContent: "center",
    backgroundColor: "#FFFFFF"
  },
  dropdownText: { fontSize: 13, fontWeight: "600", color: "#0F172A" },
  fileBtn: {
    borderWidth: 1,
    borderColor: "#10B981",
    borderStyle: "dashed",
    borderRadius: 10,
    padding: 12,
    backgroundColor: "#ECFDF5",
    alignItems: "center"
  },
  fileBtnText: { fontSize: 13, fontWeight: "700", color: "#059669" },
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
  boxChecked: { backgroundColor: "#10B981", borderColor: "#10B981" },
  checkMark: { fontSize: 11, fontWeight: "800", color: "#FFFFFF" },
  checkText: { flex: 1, fontSize: 12, color: "#334155", lineHeight: 17 },
  error: { fontSize: 12.5, fontWeight: "600", color: "#DC2626" },
  progressRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  cancelBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center"
  },
  cancelBtnText: { fontSize: 13.5, fontWeight: "700", color: "#475569" },
  submitBtn: {
    flex: 1.6,
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: "#10B981",
    alignItems: "center",
    justifyContent: "center"
  },
  submitBtnText: { fontSize: 13.5, fontWeight: "700", color: "#FFFFFF" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end"
  },
  modalSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18
  },
  pickerRow: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#F1F5F9" },
  pickerText: { fontSize: 14, fontWeight: "600", color: "#0F172A" }
});
