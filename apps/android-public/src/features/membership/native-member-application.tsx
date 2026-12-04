import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as Crypto from "expo-crypto";
import type { CG04ApplicantOptions, CG04Application, CG04PublicTier } from "@careganga/api-contracts";
import { memberInvoke } from "./member-native-api";
import { NativeReferralCodeCheck } from "../referrals/native-referral-code-check";

type Draft = {
  dateOfBirth: string;
  gender: string;
  blockMunicipality: string;
  identityProofType: string;
  address: string;
  city: string;
  pinCode: string;
  stateRef: string;
  districtRef: string;
  branchRef: string;
  referral: string;
  consent: boolean;
};

type Command = {
  path: string;
  method: "POST" | "PATCH";
  body: Record<string, unknown>;
  isGuestCreate?: boolean;
  sessionKey?: string;
};

const blank = (): Draft => ({
  dateOfBirth: "",
  gender: "",
  blockMunicipality: "",
  identityProofType: "",
  address: "",
  city: "",
  pinCode: "",
  stateRef: "",
  districtRef: "",
  branchRef: "",
  referral: "",
  consent: false,
});

const rupees = (minor: string) => {
  if (!/^[0-9]{1,15}$/.test(minor)) return "Unavailable";
  const value = BigInt(minor);
  return "₹" + (value / 100n).toString() + (value % 100n === 0n ? "" : "." + String(value % 100n).padStart(2, "0"));
};

const generateGuestKey = () => {
  const bytes = Crypto.getRandomBytes(32);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return "mg_" + hex;
};

const GENDERS = [
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
  { value: "OTHER", label: "Other" },
];

const ID_PROOFS = [
  { value: "AADHAAR", label: "Aadhaar card" },
  { value: "VOTER_ID", label: "Voter ID" },
  { value: "PAN", label: "PAN card" },
  { value: "PASSPORT", label: "Passport" },
  { value: "DRIVING_LICENCE", label: "Driving licence" },
  { value: "RATION_CARD", label: "Ration card" },
  { value: "OTHER", label: "Other" },
];

export function NativeMemberApplication({
  token,
  application,
  plans,
  initialPlan,
  isGuest = false,
  guestSessionKey,
  onSaved,
  onGuestCreated,
}: {
  token: string | null;
  application: CG04Application | null;
  plans: CG04PublicTier[];
  initialPlan?: string | null;
  isGuest?: boolean;
  guestSessionKey?: string | null;
  onSaved: () => Promise<void>;
  onGuestCreated?: (sessionKey: string, record: CG04Application) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Draft>(blank);
  const [offer, setOffer] = useState("");
  const [options, setOptions] = useState<CG04ApplicantOptions | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactMobile, setContactMobile] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const pending = useRef<Command | null>(null);
  const postalSeq = useRef(0);
  const [postalNote, setPostalNote] = useState("");
  const [pickerKind, setPickerKind] = useState<"state" | "district" | "branch" | null>(null);
  const [pickerSearch, setPickerSearch] = useState("");

  useEffect(() => {
    setPickerSearch("");
  }, [pickerKind]);

  const useGuestEndpoint = isGuest && !application;

  useEffect(() => {
    postalSeq.current++;
    setPostalNote("");
    setOffer(application?.planCode ?? initialPlan ?? plans[0]?.planCode ?? "");
    setDraft(
      application
        ? {
            dateOfBirth: application.dateOfBirth ?? "",
            gender: application.gender ?? "",
            blockMunicipality: application.blockMunicipality ?? "",
            identityProofType: application.identityProofType ?? "",
            address: application.address,
            city: application.city,
            pinCode: application.pinCode,
            stateRef: application.stateRef,
            districtRef: application.districtRef,
            branchRef: application.branchRef ?? "",
            referral: application.referral,
            consent: false,
          }
        : blank(),
    );
  }, [application?.ref, application?.version, initialPlan, plans.length]);

  useEffect(() => {
    let active = true;
    const base = useGuestEndpoint
      ? "/api/v1/membership/applications/registration-options"
      : "/api/v1/membership/applications/options";
    const path = base + (draft.stateRef ? "?stateRef=" + encodeURIComponent(draft.stateRef) : "");
    void memberInvoke<CG04ApplicantOptions>(path, "GET", undefined, useGuestEndpoint ? undefined : token ?? undefined)
      .then((v) => {
        if (active) setOptions(v);
      })
      .catch(() => {
        if (active) setOptions(null);
      });
    return () => {
      active = false;
    };
  }, [draft.stateRef, token, useGuestEndpoint]);

  const selectedOffer = plans.find((p) => p.planCode === offer);

  const lookupPin = async (pin: string) => {
    const seq = ++postalSeq.current;
    setPostalNote("");
    if (!/^[1-9][0-9]{5}$/.test(pin)) return;
    setPostalNote("Checking PIN…");
    try {
      const base = useGuestEndpoint
        ? "/api/v1/membership/applications/registration-postal-lookup"
        : "/api/v1/membership/applications/postal-lookup";
      const result = await memberInvoke<{ status: string; matches: { stateRef: string; districtRef: string }[] }>(
        base + "?pin=" + encodeURIComponent(pin),
        "GET",
        undefined,
        useGuestEndpoint ? undefined : token ?? undefined,
      );
      if (seq !== postalSeq.current) return;
      if (result.status === "MATCH" && result.matches.length === 1) {
        const m = result.matches[0];
        setDraft((d) => (d.pinCode === pin ? { ...d, stateRef: m.stateRef, districtRef: m.districtRef } : d));
        setPostalNote("State and district auto-selected. Please confirm.");
      } else {
        setPostalNote("Select your state and district manually.");
      }
    } catch {
      if (seq === postalSeq.current) setPostalNote("PIN lookup unavailable. Select state and district manually.");
    }
  };

  useEffect(() => () => {
    postalSeq.current++;
  }, [token]);

  const field = (
    label: string,
    key: "address" | "city" | "pinCode" | "referral" | "dateOfBirth" | "blockMunicipality",
    placeholder?: string,
  ) => (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={[s.input, key === "address" && { minHeight: 76, textAlignVertical: "top" }]}
        value={draft[key]}
        placeholder={placeholder}
        placeholderTextColor="#7a93a6"
        onChangeText={(v) => {
          setDraft((d) => ({ ...d, [key]: v }));
          if (key === "pinCode") void lookupPin(v);
        }}
        multiline={key === "address"}
        keyboardType={key === "pinCode" ? "numeric" : "default"}
        maxLength={key === "pinCode" ? 6 : key === "address" ? 1000 : key === "referral" ? 100 : 120}
      />
    </View>
  );

  const selector = (
    label: string,
    selected: string,
    items: { value: string; label: string }[],
    onSelect: (v: string) => void,
  ) => (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={s.row}>
        {items.map((x) => {
          const active = selected === x.value;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              key={x.value}
              onPress={() => onSelect(x.value)}
              style={[s.choice, active && s.active]}
            >
              <Text style={{ color: active ? "#fff" : "#064E3B", fontWeight: active ? "700" : "500" }}>{x.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  const send = async (cmd: Command) => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (cmd.isGuestCreate && cmd.sessionKey && onGuestCreated) {
        const res = await memberInvoke<{ record: CG04Application }>(cmd.path, cmd.method, cmd.body);
        pending.current = null;
        await onGuestCreated(cmd.sessionKey, res.record);
        setMessage("Application created. Upload your identity proof below before submitting.");
      } else {
        if (!token) throw Error("Session unavailable. Refresh or sign in.");
        await memberInvoke(cmd.path, cmd.method, cmd.body, token);
        pending.current = null;
        await onSaved();
        setMessage("Application saved. Verify your identity proof before submitting.");
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Save outcome uncertain. Check before retrying.");
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (busy || pending.current || !draft.consent) return;
    const p =
      plans.find((pl) => pl.planCode === offer) ??
      (application?.planCode === offer ? { planCode: offer, offerRevision: application.offerRevision } : null);
    if (!p) {
      setMessage("Choose a current membership plan.");
      return;
    }

    if (useGuestEndpoint) {
      const mobileDigits = contactMobile.replace(/\D/g, "").slice(-10);
      if (contactName.trim().length < 2) {
        setMessage("Enter your full name as per ID.");
        return;
      }
      if (!/^[6-9][0-9]{9}$/.test(mobileDigits)) {
        setMessage("Enter a valid 10-digit Indian mobile number.");
        return;
      }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail.trim())) {
        setMessage("Enter a valid email address.");
        return;
      }
    }

    if (
      !draft.stateRef ||
      !draft.districtRef ||
      draft.address.trim().length < 5 ||
      draft.city.trim().length < 2 ||
      !/^[1-9][0-9]{5}$/.test(draft.pinCode.trim())
    ) {
      setMessage("Enter your address, city, 6-digit PIN, state and district.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.dateOfBirth.trim()) || !draft.gender || !draft.identityProofType) {
      setMessage("Enter your date of birth (YYYY-MM-DD), gender and identity proof type.");
      return;
    }

    if (useGuestEndpoint) {
      const sessionKey = guestSessionKey || generateGuestKey();
      const mobileDigits = contactMobile.replace(/\D/g, "").slice(-10);
      const body = {
        contact: {
          name: contactName.trim(),
          mobile: "+91" + mobileDigits,
          email: contactEmail.trim(),
        },
        draft: {
          dateOfBirth: draft.dateOfBirth.trim(),
          gender: draft.gender,
          blockMunicipality: draft.blockMunicipality.trim(),
          identityProofType: draft.identityProofType,
          requestKey: Crypto.randomUUID(),
          planCode: p.planCode,
          offerRevision: p.offerRevision,
          address: draft.address.trim(),
          city: draft.city.trim(),
          pinCode: draft.pinCode.trim(),
          stateRef: draft.stateRef,
          districtRef: draft.districtRef,
          branchRef: draft.branchRef || null,
          referral: draft.referral.trim(),
          consent: true,
        },
        sessionKey,
      };
      const cmd: Command = {
        path: "/api/v1/membership/applications/guest-registration",
        method: "POST",
        body,
        isGuestCreate: true,
        sessionKey,
      };
      pending.current = cmd;
      void send(cmd);
      return;
    }

    const body = {
      dateOfBirth: draft.dateOfBirth.trim(),
      gender: draft.gender,
      blockMunicipality: draft.blockMunicipality.trim(),
      identityProofType: draft.identityProofType,
      requestKey: Crypto.randomUUID(),
      planCode: p.planCode,
      offerRevision: p.offerRevision,
      address: draft.address.trim(),
      city: draft.city.trim(),
      pinCode: draft.pinCode.trim(),
      stateRef: draft.stateRef,
      districtRef: draft.districtRef,
      branchRef: draft.branchRef || null,
      referral: draft.referral.trim(),
      consent: true,
      ...(application ? { expectedVersion: application.version } : {}),
    };
    const cmd: Command = {
      path: "/api/v1/membership/applications" + (application ? "/" + application.ref : ""),
      method: application ? "PATCH" : "POST",
      body,
    };
    pending.current = cmd;
    void send(cmd);
  };

  return (
    <View style={s.card}>
      <Text accessibilityRole="header" style={s.title}>
        {application ? "Update membership application" : "Apply for membership"}
      </Text>
      {!!message && (
        <Text accessibilityRole="alert" style={s.alert}>
          {message}
        </Text>
      )}
      {selector(
        "Membership plan *",
        offer,
        plans
          .map((p) => ({ value: p.planCode, label: `${p.name} (${rupees(p.feeMinor)})` }))
          .concat(
            application && !plans.some((p) => p.planCode === application.planCode)
              ? [{ value: application.planCode, label: application.plan + " (original offer)" }]
              : [],
          ),
        setOffer,
      )}
      {selectedOffer && (
        <View style={s.offer}>
          <Text style={s.label}>Selected membership plan</Text>
          <Text style={{ color: "#064E3B", fontWeight: "700" }}>
            {selectedOffer.name} · {rupees(selectedOffer.feeMinor)} ·{" "}
            {selectedOffer.durationUnit === "LIFETIME"
              ? "Lifetime"
              : selectedOffer.durationCount + " " + selectedOffer.durationUnit.toLowerCase() + "(s)"}
          </Text>
          <Text style={{ color: "#2d5a46", fontSize: 12 }}>
            Fee and validity are confirmed when you save this application.
          </Text>
        </View>
      )}
      {application && !selectedOffer && application.planCode === offer && (
        <View style={s.offer}>
          <Text style={s.label}>Previously accepted membership offer</Text>
          <Text style={{ color: "#064E3B", fontWeight: "700" }}>
            {application.plan} · {rupees(application.feeMinor)}
          </Text>
          <Text style={{ color: "#2d5a46", fontSize: 12 }}>
            This is the original accepted amount; current plan prices may differ.
          </Text>
        </View>
      )}

      {useGuestEndpoint && (
        <>
          <View style={s.field}>
            <Text style={s.label}>Full Name (as per ID) *</Text>
            <TextInput
              accessibilityLabel="Full Name"
              style={s.input}
              value={contactName}
              onChangeText={setContactName}
              placeholder="Enter your full name"
              placeholderTextColor="#7a93a6"
              maxLength={120}
            />
          </View>
          <View style={s.field}>
            <Text style={s.label}>Mobile Number (+91) *</Text>
            <View style={s.phoneRow}>
              <View style={s.prefix}>
                <Text style={s.prefixText}>+91</Text>
              </View>
              <TextInput
                accessibilityLabel="Mobile Number"
                style={[s.input, { flex: 1 }]}
                value={contactMobile}
                onChangeText={(v) => setContactMobile(v.replace(/\D/g, "").slice(0, 10))}
                placeholder="10-digit mobile number"
                placeholderTextColor="#7a93a6"
                keyboardType="phone-pad"
                maxLength={10}
              />
            </View>
          </View>
          <View style={s.field}>
            <Text style={s.label}>Email Address *</Text>
            <TextInput
              accessibilityLabel="Email Address"
              style={s.input}
              value={contactEmail}
              onChangeText={setContactEmail}
              placeholder="you@example.com"
              placeholderTextColor="#7a93a6"
              keyboardType="email-address"
              autoCapitalize="none"
              maxLength={120}
            />
          </View>
        </>
      )}

      {field("Date of birth (YYYY-MM-DD) *", "dateOfBirth", "e.g. 1995-08-15")}
      {selector("Gender *", draft.gender, GENDERS, (v) => setDraft((d) => ({ ...d, gender: v })))}
      {selector("Identity proof type *", draft.identityProofType, ID_PROOFS, (v) =>
        setDraft((d) => ({ ...d, identityProofType: v })),
      )}
      {field("Block / Municipality", "blockMunicipality", "Optional block or municipality")}
      {field("Street and building address *", "address", "House no., street, locality")}
      {field("City *", "city", "City or town")}
      {field("Six-digit PIN *", "pinCode", "e.g. 110001")}
      {!!postalNote && (
        <Text accessibilityRole="alert" style={s.note}>
          {postalNote}
        </Text>
      )}
      <View style={s.field}>
        <Text style={s.label}>State *</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setPickerKind("state")}
          style={s.dropdown}
        >
          <Text style={{ color: draft.stateRef ? "#12324d" : "#7a93a6", fontWeight: "600" }}>
            {options?.states.find((x) => x.value === draft.stateRef)?.label ?? "Select state"}
          </Text>
          <Text style={{ color: "#64748b" }}>▾</Text>
        </Pressable>
      </View>

      <View style={s.field}>
        <Text style={s.label}>District *</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setPickerKind("district")}
          style={s.dropdown}
        >
          <Text style={{ color: draft.districtRef ? "#12324d" : "#7a93a6", fontWeight: "600" }}>
            {options?.districts.find((x) => x.value === draft.districtRef)?.label ??
              (draft.stateRef ? "Select district" : "Select state first")}
          </Text>
          <Text style={{ color: "#64748b" }}>▾</Text>
        </Pressable>
      </View>

      <View style={s.field}>
        <Text style={s.label}>Optional branch preference</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setPickerKind("branch")}
          style={s.dropdown}
        >
          <Text style={{ color: "#12324d", fontWeight: "600" }}>
            {options?.branches.find((x) => x.value === draft.branchRef)?.label ?? "None"}
          </Text>
          <Text style={{ color: "#64748b" }}>▾</Text>
        </Pressable>
      </View>
      {field("Referral code (optional)", "referral", "Enter referral code if any")}
      <NativeReferralCodeCheck code={draft.referral} />

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: draft.consent }}
        onPress={() => setDraft((d) => ({ ...d, consent: !d.consent }))}
        style={s.choice}
      >
        <Text style={{ color: "#12324d" }}>
          {draft.consent ? "☑" : "☐"} I consent to processing of this membership application and its protected evidence.
        </Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        disabled={busy || !draft.consent || !options || !offer || !!pending.current}
        onPress={save}
        style={[s.primary, (busy || !draft.consent || !options || !offer) && { opacity: 0.5 }]}
      >
        <Text style={s.white}>{busy ? "Saving..." : application ? "Save changes" : "Continue to Documents & Payment"}</Text>
      </Pressable>

      {pending.current && (
        <View style={s.field}>
          <Text style={s.note}>Save result uncertain. Refresh your current applications before retrying the original request.</Text>
          <Pressable style={s.choice} onPress={() => void onSaved()}>
            <Text style={s.label}>Refresh current status</Text>
          </Pressable>
          <Pressable style={s.choice} onPress={() => void send(pending.current!)}>
            <Text style={s.label}>Retry original save</Text>
          </Pressable>
        </View>
      )}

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
                    : "Select Branch Preference"}
              </Text>
              <Pressable accessibilityRole="button" onPress={() => setPickerKind(null)} style={s.modalCloseBtn}>
                <Text style={s.modalCloseText}>Close</Text>
              </Pressable>
            </View>
            <TextInput
              value={pickerSearch}
              onChangeText={setPickerSearch}
              placeholder="Type to search..."
              placeholderTextColor="#7a93a6"
              style={s.modalSearchInput}
              autoCorrect={false}
            />
            <ScrollView style={{ maxHeight: 340, flexGrow: 0 }} keyboardShouldPersistTaps="handled">
              {(() => {
                const items =
                  pickerKind === "state"
                    ? options?.states ?? []
                    : pickerKind === "district"
                      ? options?.districts ?? []
                      : [{ value: "", label: "None" }, ...(options?.branches ?? [])];
                const q = pickerSearch.trim().toLowerCase();
                const filtered = q ? items.filter((it) => it.label.toLowerCase().includes(q)) : items;
                if (!filtered.length) {
                  return (
                    <Text style={s.modalEmptyText}>
                      {pickerKind === "district" && !draft.stateRef
                        ? "Please select a State first."
                        : items.length === 0
                          ? "No options available right now."
                          : "No matching options found."}
                    </Text>
                  );
                }
                return filtered.map((item) => (
                  <Pressable
                    key={item.value || "__none__"}
                    onPress={() => {
                      if (pickerKind === "state") {
                        postalSeq.current++;
                        setPostalNote("");
                        setDraft((d) => ({ ...d, stateRef: item.value, districtRef: "" }));
                      } else if (pickerKind === "district") {
                        postalSeq.current++;
                        setPostalNote("");
                        setDraft((d) => ({ ...d, districtRef: item.value }));
                      } else {
                        setDraft((d) => ({ ...d, branchRef: item.value }));
                      }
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
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: "white", padding: 16, borderRadius: 12, borderWidth: 1, borderColor: "#dce7e1", gap: 12 },
  title: { fontSize: 20, fontWeight: "700", color: "#064E3B" },
  field: { gap: 6 },
  label: { fontWeight: "600", color: "#244559", fontSize: 13 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#bdcfda",
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#12324d",
    backgroundColor: "#fff",
  },
  phoneRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  prefix: {
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#bdcfda",
    backgroundColor: "#f3f7f5",
    justifyContent: "center",
  },
  prefixText: { fontWeight: "700", color: "#064E3B" },
  row: { gap: 8, alignItems: "center" },
  choice: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: "#a8c9b3",
    borderRadius: 9,
    minHeight: 48,
    justifyContent: "center",
  },
  active: { backgroundColor: "#064E3B", borderColor: "#064E3B" },
  primary: {
    backgroundColor: "#064E3B",
    borderRadius: 10,
    padding: 14,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
  },
  white: { color: "white", fontWeight: "700", fontSize: 15 },
  offer: {
    backgroundColor: "#eff6f1",
    borderWidth: 1,
    borderColor: "#d2e6d6",
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  alert: { padding: 10, borderRadius: 8, backgroundColor: "#fdf2f2", color: "#993b28", fontWeight: "600" },
  note: { fontSize: 12, color: "#2d5a46" },
  dropdown: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#bdcfda",
    borderRadius: 9,
    paddingHorizontal: 12,
    backgroundColor: "#fff",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.45)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    maxHeight: "75%",
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  modalTitle: { fontSize: 16, fontWeight: "700", color: "#064E3B" },
  modalCloseBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: "#eff6f1",
  },
  modalCloseText: { fontSize: 13, fontWeight: "700", color: "#064E3B" },
  modalSearchInput: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#bdcfda",
    borderRadius: 9,
    paddingHorizontal: 12,
    fontSize: 14,
    color: "#12324d",
    backgroundColor: "#f8fafc",
    marginBottom: 10,
  },
  modalEmptyText: { paddingVertical: 20, textAlign: "center", color: "#64748b", fontSize: 13, fontWeight: "600" },
  pickerRow: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#f1f5f9", minHeight: 48, justifyContent: "center" },
  pickerText: { fontSize: 14, fontWeight: "600", color: "#12324d" },
});
