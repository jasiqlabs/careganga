"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BadgeCheck,
  Building2,
  Calendar,
  CalendarCheck,
  Check,
  Clock,
  Coins,
  FileText,
  Home,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  Stethoscope,
  Upload,
  UserCheck,
  Zap,
} from "lucide-react";
import { HealthSelect } from "../health-network/health-select";
import { ConsultationContribution } from "../healthcare-assistance/consultation-contribution";
import { BookingSummaryPaymentStep } from "./booking-summary-payment-step";
import { HistoryNavButtons } from "../health-network/history-nav-buttons";
import styles from "./patient-registration-step.module.css";

type Profile = {
  virtualPatientId: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string | null;
  profileStatus: string;
  version: number;
  consentGranted: boolean;
  consentVersion: string | null;
};

type Consent = {
  available: boolean;
  version: string | null;
  text: string | null;
};

type Contact = {
  hasNumber: boolean;
  verified: boolean;
  providerConfigured: boolean;
  maskedContact: string | null;
};

type PrivateDetails = {
  version: number;
  bloodGroup: string | null;
  emergencyName: string | null;
  emergencyMobile: string | null;
  medicalInfo: string | null;
};

type Hold = {
  holdRef: string;
  expiresAt: string;
  status: string;
  consultationFeeMinor: string;
  feeVersion: number;
};

type Confirmed = {
  bookingRef: string;
  bookingId: string;
  doctorRef: string;
  centerRef: string;
  bookingStatus: string;
  paymentMode: string;
  collectionStatus: string;
  startAt: string;
  endAt: string;
  consultationFeeMinor: string;
};

type UploadIntent = {
  uploadRef: string;
  status: string;
  uploadReady?: boolean;
  uploadUrl?: string;
  uploadHeaders?: Record<string, string>;
  cleanVerified?: boolean;
};

export interface PatientRegistrationStepProps {
  doctorRef: string;
  doctorName: string;
  primarySpecialty: string;
  qualifications: string;
  experienceYears: number | null;
  centerRef: string;
  centerName: string;
  centerAddress: string;
  startAt: string;
  endAt: string;
  timeZone: string;
  selectedDate: string;
  selectedSlotLabel: string;
  feeMinor: string;
  feeVersion: number;
  approvedFeeMinor: number | null;
  contributionMinor: number;
  contributionText: string;
  payableMinor: number | null;
  patientHref: string;
  onBackToSlots: () => void;
}

const ID_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

const BLOOD_GROUP_OPTIONS = [
  { value: "", label: "Prefer not to say" },
  { value: "A+", label: "A+" },
  { value: "A-", label: "A-" },
  { value: "B+", label: "B+" },
  { value: "B-", label: "B-" },
  { value: "AB+", label: "AB+" },
  { value: "AB-", label: "AB-" },
  { value: "O+", label: "O+" },
  { value: "O-", label: "O-" },
] as const;

const COUNTRY_CODE_OPTIONS = [{ value: "+91", label: "+91" }] as const;

const DOC_TYPE_OPTIONS = [
  { value: "PATIENT_MEDICAL_REPORT", label: "Medical Report" },
  { value: "PATIENT_UPLOADED_PRESCRIPTION", label: "Prescription" },
] as const;

function initials(name: string): string {
  const parts = name
    .replace(/^dr\.?\s+/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "DR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const formatINR = (minor: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);

function formatDisplayDate(yyyyMmDd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) return yyyyMmDd;
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

async function submitConsultation<T>(
  path: string,
  data: Record<string, unknown>
): Promise<T> {
  const response = await fetch("/api/consultations/" + path, {
    method: "POST",
    cache: "no-store",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const raw: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const item =
      raw && typeof raw === "object" && "message" in raw
        ? (raw as { message?: unknown }).message
        : null;
    throw Object.assign(
      new Error(
        typeof item === "string"
          ? item
          : "The booking request could not be completed. Check its original status."
      ),
      { status: response.status }
    );
  }
  return raw as T;
}

export function PatientRegistrationStep(p: PatientRegistrationStepProps) {
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [contact, setContact] = useState<Contact | null>(null);
  const [policy, setPolicy] = useState<Consent>({
    available: false,
    version: null,
    text: null,
  });
  const [privateDetails, setPrivateDetails] = useState<PrivateDetails | null>(null);

  // Form fields (100% bound to real backend schemas)
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [dob, setDob] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyMobile, setEmergencyMobile] = useState("");
  const [medicalInfo, setMedicalInfo] = useState("");
  const [reasonForVisit, setReasonForVisit] = useState("");
  const [consentAgreed, setConsentAgreed] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);

  // Optional CG19 file upload
  const [docType, setDocType] = useState("PATIENT_MEDICAL_REPORT");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadNotice, setUploadNotice] = useState("");
  const [uploadError, setUploadError] = useState("");
  const uploadKey = useRef<string | null>(null);

  // Booking hold & confirmation state (exact PatientBookingAction contract)
  const [hold, setHold] = useState<Hold | null>(null);
  const [confirmed, setConfirmed] = useState<Confirmed | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const holdKey = useRef<string | null>(null);
  const confirmKey = useRef<string | null>(null);
  const confirmedReason = useRef<string | null>(null);
  const slipKey = useRef<string | null>(null);
  const regKey = useRef<string | null>(null);
  const sameSlot = useRef(
    JSON.stringify([
      p.doctorRef,
      p.centerRef,
      p.startAt,
      p.endAt,
      p.feeMinor,
      p.feeVersion,
    ])
  );

  const loadPatientContext = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const [polRes, meRes] = await Promise.all([
        fetch("/api/patients/policy", { cache: "no-store" }),
        fetch("/api/patients/me", { cache: "no-store" }),
      ]);
      if (polRes.ok) {
        const pol = (await polRes.json().catch(() => null)) as Consent | null;
        if (pol) setPolicy(pol);
      }
      if (meRes.status === 401) {
        setSignedIn(false);
        setProfile(null);
        setContact(null);
        setPrivateDetails(null);
        return;
      }
      setSignedIn(true);
      const mobRes = await fetch("/api/patients/mobile/status", {
        cache: "no-store",
      });
      if (mobRes.ok) {
        const mob = (await mobRes.json().catch(() => null)) as Contact | null;
        if (mob) setContact(mob);
      }
      if (meRes.ok) {
        const cur = (await meRes.json().catch(() => null)) as Profile | null;
        if (cur && cur.virtualPatientId) {
          setProfile(cur);
          setFirstName(cur.firstName);
          setLastName(cur.lastName);
          setDob(cur.dateOfBirth ?? "");
          setConsentAgreed(cur.consentGranted);

          const privRes = await fetch("/api/patients/me/private-details", {
            cache: "no-store",
            credentials: "same-origin",
          });
          if (privRes.ok) {
            const priv = (await privRes.json().catch(() => null)) as PrivateDetails | null;
            if (priv) {
              setPrivateDetails(priv);
              setBloodGroup(priv.bloodGroup ?? "");
              setEmergencyName(priv.emergencyName ?? "");
              setEmergencyMobile(priv.emergencyMobile ?? "");
              setMedicalInfo(priv.medicalInfo ?? "");
            }
          }
        }
      }
    } catch {
      // Non-fatal: user can still view the page and sign in
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    void loadPatientContext();
  }, [loadPatientContext]);

  async function issuePatientSlip(ref: string): Promise<"ISSUED" | "CHECK_STATUS"> {
    if (!ID_RE.test(ref)) return "CHECK_STATUS";
    try {
      const path = "/api/appointments/slips/me/" + encodeURIComponent(ref);
      const status = await fetch(path + "/status", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!status.ok) return "CHECK_STATUS";
      const current: unknown = await status.json();
      if (
        current &&
        typeof current === "object" &&
        "status" in current &&
        current.status === "ISSUED" &&
        "canDownload" in current &&
        current.canDownload === true
      )
        return "ISSUED";
      if (
        !current ||
        typeof current !== "object" ||
        !("status" in current) ||
        current.status !== "NOT_ISSUED"
      )
        return "CHECK_STATUS";
      if (!slipKey.current) slipKey.current = crypto.randomUUID();
      const answer = await fetch(path + "/issue", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestKey: slipKey.current }),
      });
      if (!answer.ok) return "CHECK_STATUS";
      const issued: unknown = await answer.json();
      return issued &&
        typeof issued === "object" &&
        "status" in issued &&
        issued.status === "ISSUED" &&
        "confirmed" in issued &&
        issued.confirmed === true
        ? "ISSUED"
        : "CHECK_STATUS";
    } catch {
      return "CHECK_STATUS";
    }
  }

  async function handleFileUpload() {
    if (!selectedFile || uploadBusy || !signedIn || !consentAgreed) return;
    if (
      selectedFile.size < 1 ||
      selectedFile.size > 10485760 ||
      !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(
        selectedFile.type
      )
    ) {
      setUploadError(
        "Choose a supported private JPG, PNG, WebP or PDF file up to 10 MB."
      );
      return;
    }
    setUploadBusy(true);
    setUploadError("");
    setUploadNotice("");
    try {
      const bytes = await selectedFile.arrayBuffer();
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
      )
        .map((v) => v.toString(16).padStart(2, "0"))
        .join("");
      if (!uploadKey.current) uploadKey.current = crypto.randomUUID();
      const res = await fetch("/api/patient-private-files/intents", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestKey: uploadKey.current,
          classification: docType,
          mime: selectedFile.type,
          sizeBytes: selectedFile.size,
          sha256: hash,
        }),
      });
      if (!res.ok) throw Error("Secure file upload could not be initiated.");
      const started = (await res.json()) as UploadIntent;
      if (!started.uploadReady || !started.uploadUrl || !started.uploadHeaders) {
        setUploadNotice(
          "Secure storage is unavailable right now. You can upload later from your Patient Profile."
        );
        return;
      }
      const putRes = await fetch(started.uploadUrl, {
        method: "PUT",
        headers: started.uploadHeaders,
        body: selectedFile,
        credentials: "omit",
      });
      if (!putRes.ok) throw Error("File transfer to secure storage failed.");
      setSelectedFile(null);
      uploadKey.current = null;
      setUploadNotice(
        "Document uploaded to your private CareGanga patient record."
      );
    } catch (e) {
      setUploadError(
        e instanceof Error ? e.message : "File upload could not be completed."
      );
    } finally {
      setUploadBusy(false);
    }
  }

  async function syncPatientProfileIfNeeded(): Promise<void> {
    if (!signedIn) {
      throw Error("Please sign in or register as a patient before reserving.");
    }
    if (!firstName.trim() || !lastName.trim()) {
      throw Error("Please enter your first name and last name.");
    }
    if (!consentAgreed) {
      throw Error("Please accept the CareGanga Patient Care Policy & Consent.");
    }

    let currentProfile = profile;
    if (!currentProfile) {
      if (!regKey.current) regKey.current = crypto.randomUUID();
      const regRes = await fetch("/api/patients/registration", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestKey: regKey.current,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          dateOfBirth: dob || null,
          consentVersion: policy.version,
          consentAccepted: true,
        }),
      });
      if (!regRes.ok) {
        const errData = (await regRes.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw Error(
          errData?.message || "Patient profile registration could not be saved."
        );
      }
      currentProfile = (await regRes.json()) as Profile;
      setProfile(currentProfile);
      regKey.current = null;
    } else {
      const needsProfilePatch =
        firstName.trim() !== currentProfile.firstName ||
        lastName.trim() !== currentProfile.lastName ||
        (dob || null) !== currentProfile.dateOfBirth;
      if (needsProfilePatch) {
        const patchRes = await fetch("/api/patients/me", {
          method: "PATCH",
          cache: "no-store",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersion: currentProfile.version,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            dateOfBirth: dob || null,
          }),
        });
        if (patchRes.ok) {
          currentProfile = (await patchRes.json()) as Profile;
          setProfile(currentProfile);
        }
      }
      if (!currentProfile.consentGranted && consentAgreed) {
        const conRes = await fetch("/api/patients/me/consent", {
          method: "POST",
          cache: "no-store",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersion: currentProfile.version,
            granted: true,
            consentVersion: policy.version,
          }),
        });
        if (conRes.ok) {
          currentProfile = (await conRes.json()) as Profile;
          setProfile(currentProfile);
        }
      }
    }

    if (
      privateDetails &&
      (bloodGroup !== (privateDetails.bloodGroup ?? "") ||
        emergencyName.trim() !== (privateDetails.emergencyName ?? "") ||
        emergencyMobile.trim() !== (privateDetails.emergencyMobile ?? "") ||
        medicalInfo.trim() !== (privateDetails.medicalInfo ?? ""))
    ) {
      const privRes = await fetch("/api/patients/me/private-details", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedVersion: privateDetails.version,
          bloodGroup: bloodGroup || null,
          emergencyName: emergencyName.trim() || null,
          emergencyMobile: emergencyMobile.trim() || null,
          medicalInfo: medicalInfo.trim() || null,
        }),
      });
      if (privRes.ok) {
        setPrivateDetails((await privRes.json()) as PrivateDetails);
      }
    }
  }

  async function proceedToHold() {
    if (busy || uncertain) return;
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      await syncPatientProfileIfNeeded();
      const signature = JSON.stringify([
        p.doctorRef,
        p.centerRef,
        p.startAt,
        p.endAt,
        p.feeMinor,
        p.feeVersion,
      ]);
      if (signature !== sameSlot.current) {
        holdKey.current = null;
        confirmKey.current = null;
        confirmedReason.current = null;
        sameSlot.current = signature;
      }
      if (!holdKey.current) holdKey.current = crypto.randomUUID();
      const value = await submitConsultation<Hold>("holds", {
        requestKey: holdKey.current,
        doctorRef: p.doctorRef,
        centerRef: p.centerRef,
        startAt: p.startAt,
        endAt: p.endAt,
        acceptedFeeMinor: p.feeMinor,
        acceptedFeeVersion: p.feeVersion,
        paymentMode: "PAY_AT_CENTER",
      });
      if (value.status !== "HELD" || Date.parse(value.expiresAt) <= Date.now()) {
        throw Error(
          "This reservation expired. Refresh availability before retrying."
        );
      }
      setHold(value);
      setEditingDetails(false);
      setUncertain(false);
      setStatusMsg(
        "Time reserved temporarily. Review your final summary and confirm."
      );
    } catch (e) {
      const status = e && typeof e === "object" && "status" in e ? e.status : null;
      if (status !== null) {
        setUncertain(!(typeof status === "number" && status >= 400 && status < 500));
      }
      setErrorMsg(
        e instanceof Error ? e.message : "Reservation cannot be completed."
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmBooking() {
    if (busy || uncertain || !hold) return;
    if (Date.parse(hold.expiresAt) <= Date.now()) {
      setHold(null);
      setErrorMsg(
        "Your temporary reservation expired. Please reserve again."
      );
      return;
    }
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    if (!confirmKey.current) {
      confirmKey.current = crypto.randomUUID();
      confirmedReason.current = reasonForVisit.trim();
    }
    try {
      const value = await submitConsultation<Confirmed>("confirm", {
        requestKey: confirmKey.current,
        holdRef: hold.holdRef,
        acceptedFeeMinor: hold.consultationFeeMinor,
        acceptedFeeVersion: hold.feeVersion,
        paymentMode: "PAY_AT_CENTER",
        ...(confirmedReason.current
          ? { reasonForVisit: confirmedReason.current }
          : {}),
      });
      setConfirmed(value);
      setUncertain(false);
      const docStatus = await issuePatientSlip(value.bookingRef);
      setStatusMsg(
        docStatus === "ISSUED"
          ? "Appointment confirmed! Your private consultation slip is issued. Payment is due at the center."
          : "Appointment confirmed! Payment is due at the center. View your private patient profile for your consultation slip."
      );
    } catch (e) {
      const status = e && typeof e === "object" && "status" in e ? e.status : null;
      setUncertain(!(typeof status === "number" && status >= 400 && status < 500));
      setErrorMsg(
        e instanceof Error
          ? e.message
          : "Confirmation outcome uncertain. Check your original request before retrying."
      );
    } finally {
      setBusy(false);
    }
  }

  async function recover<T>(path: string): Promise<T | null> {
    const response = await fetch("/api/consultations/" + path, {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (response.status === 404) return null;
    if (!response.ok)
      throw Error(
        "The original booking request status is unavailable. Try checking again."
      );
    return response.json() as Promise<T>;
  }

  async function checkOriginal() {
    if (busy) return;
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      if (confirmKey.current) {
        const booking = await recover<Confirmed>(
          "confirmations/by-request/" + confirmKey.current
        );
        if (booking) {
          setConfirmed(booking);
          setUncertain(false);
          setHold(null);
          const docStatus = await issuePatientSlip(booking.bookingRef);
          setStatusMsg(
            "Your original appointment is confirmed: " +
              booking.bookingId +
              (docStatus === "ISSUED"
                ? ". The private slip is issued."
                : ". Check your patient profile for slip status.")
          );
          return;
        }
      }
      if (holdKey.current) {
        const original = await recover<Hold>(
          "holds/by-request/" + holdKey.current
        );
        if (
          original &&
          original.status === "HELD" &&
          Date.parse(original.expiresAt) > Date.now()
        ) {
          setHold(original);
          setUncertain(false);
          setStatusMsg("Your original time is reserved. Confirm before it expires.");
          return;
        }
      }
      setErrorMsg("No active reservation was found. You can retry safely.");
      setUncertain(false);
    } catch (e) {
      setUncertain(true);
      setErrorMsg(
        e instanceof Error
          ? e.message
          : "The original booking request is still uncertain."
      );
    } finally {
      setBusy(false);
    }
  }

  const isStep4 = Boolean(hold || confirmed);

  if ((hold || confirmed) && !editingDetails) {
    return (
      <BookingSummaryPaymentStep
        doctorName={p.doctorName}
        primarySpecialty={p.primarySpecialty}
        qualifications={p.qualifications}
        experienceYears={p.experienceYears}
        centerName={p.centerName}
        centerAddress={p.centerAddress}
        selectedDate={p.selectedDate}
        selectedSlotLabel={p.selectedSlotLabel}
        approvedFeeMinor={p.approvedFeeMinor}
        contributionMinor={p.contributionMinor}
        contributionText={p.contributionText}
        payableMinor={p.payableMinor}
        patientName={`${firstName} ${lastName}`.trim() || "Registered Patient"}
        maskedMobile={contact?.maskedContact ?? null}
        dob={dob}
        bloodGroup={bloodGroup}
        profileStatus={profile?.profileStatus ?? "VERIFIED"}
        reasonForVisit={reasonForVisit}
        holdRef={hold?.holdRef ?? ""}
        holdExpiresAt={hold?.expiresAt ?? ""}
        confirmed={
          confirmed
            ? { bookingRef: confirmed.bookingRef, bookingId: confirmed.bookingId }
            : null
        }
        busy={busy}
        uncertain={uncertain}
        statusMsg={statusMsg}
        errorMsg={errorMsg}
        onConfirm={() => void confirmBooking()}
        onCheckOriginal={() => void checkOriginal()}
        onBackToDetails={() => setEditingDetails(true)}
      />
    );
  }

  return (
    <div className={styles.workspace}>
      {/* Top Breadcrumb Bar */}
      <div className={styles.breadcrumbBar}>
        <nav aria-label="Breadcrumb" className={styles.breadcrumbNav}>
          <HistoryNavButtons
            fallbackBackHref={`/health-network/doctors/${encodeURIComponent(p.doctorRef)}/schedule`}
            onBack={p.onBackToSlots}
            onForward={hold ? () => setEditingDetails(false) : undefined}
          />
          <Link href="/" className={styles.breadcrumbHome}>
            <Home size={14} aria-hidden="true" />
            <span>Home</span>
          </Link>
          <span>&gt;</span>
          <Link href="/healthcare" className={styles.breadcrumbLink}>
            Healthcare Assistance
          </Link>
          <span>&gt;</span>
          <Link
            href={`/health-network/doctors/${encodeURIComponent(p.doctorRef)}`}
            className={styles.breadcrumbLink}
          >
            Doctor Consultation
          </Link>
          <span>&gt;</span>
          <span className={styles.breadcrumbCurrent}>Book Appointment</span>
        </nav>

        <span className={styles.breadcrumbPill}>
          <UserCheck size={14} aria-hidden="true" />
          <span>Patient Registration &amp; Details Form</span>
        </span>
      </div>

      {/* 4-Step Horizontal Progress Stepper */}
      <div className={styles.stepperCard} aria-label="Appointment booking steps">
        <div className={styles.stepItem}>
          <span className={styles.stepCircleDone} aria-hidden="true">
            <Check size={14} />
          </span>
          <span className={styles.stepLabelDone}>Select Doctor</span>
        </div>

        <div className={styles.stepLineDone} aria-hidden="true" />

        <div className={styles.stepItem}>
          <span className={styles.stepCircleDone} aria-hidden="true">
            <Check size={14} />
          </span>
          <span className={styles.stepLabelDone}>Choose Date &amp; Time</span>
        </div>

        <div className={styles.stepLineDone} aria-hidden="true" />

        <div className={styles.stepItem}>
          <span
            className={
              isStep4 ? styles.stepCircleDone : styles.stepCircleActive
            }
            aria-current={isStep4 ? undefined : "step"}
          >
            {isStep4 ? <Check size={14} /> : "3"}
          </span>
          <span
            className={
              isStep4 ? styles.stepLabelDone : styles.stepLabelActive
            }
          >
            Patient Details &amp; Registration
          </span>
        </div>

        <div
          className={isStep4 ? styles.stepLineDone : styles.stepLineMuted}
          aria-hidden="true"
        />

        <div className={styles.stepItem}>
          <span
            className={
              confirmed
                ? styles.stepCircleDone
                : isStep4
                  ? styles.stepCircleActive
                  : styles.stepCircleMuted
            }
            aria-current={isStep4 && !confirmed ? "step" : undefined}
          >
            {confirmed ? <Check size={14} /> : "4"}
          </span>
          <span
            className={
              confirmed
                ? styles.stepLabelDone
                : isStep4
                  ? styles.stepLabelActive
                  : styles.stepLabelMuted
            }
          >
            Confirm &amp; Payment
          </span>
        </div>
      </div>

      {/* Main 3-Column Workspace */}
      <div className={styles.grid3}>
        {/* Left Column: Doctor & Appointment Details */}
        <aside className={styles.card} aria-label="Doctor and Appointment Details">
          <div className={styles.cardHead}>
            <h2 className={styles.cardHeadTitle}>
              <CalendarCheck size={16} aria-hidden="true" />
              <span>Doctor &amp; Appointment Details</span>
            </h2>
          </div>

          <div className={styles.cardBody}>
            <div className={styles.docHeader}>
              <div className={styles.docAvatar} aria-hidden="true">
                {initials(p.doctorName)}
              </div>
              <div className={styles.docMeta}>
                <div className={styles.docNameRow}>
                  <h3 className={styles.docName}>{p.doctorName}</h3>
                  <BadgeCheck
                    size={16}
                    className={styles.icoBlue}
                    aria-label="Verified doctor"
                  />
                </div>
                <span className={styles.docQual}>
                  {p.primarySpecialty}
                  {p.qualifications ? ` (${p.qualifications})` : ""}
                </span>
                {p.experienceYears !== null && (
                  <span className={styles.docExp}>
                    <Award size={13} aria-hidden="true" />
                    <span>Experience: {p.experienceYears}+ Years</span>
                  </span>
                )}
              </div>
            </div>

            <div className={styles.subBox}>
              <div className={styles.subBoxHead}>
                <Clock size={14} className={styles.icoAmber} aria-hidden="true" />
                <span>Selected Appointment</span>
              </div>

              <div className={styles.metaRow}>
                <span className={styles.metaLabel}>
                  <Calendar size={13} className={styles.icoGreen} aria-hidden="true" />
                  <span>Date</span>
                </span>
                <span className={styles.metaVal}>
                  {formatDisplayDate(p.selectedDate)}
                </span>
              </div>

              <div className={styles.metaRow}>
                <span className={styles.metaLabel}>
                  <Clock size={13} className={styles.icoGreen} aria-hidden="true" />
                  <span>Time</span>
                </span>
                <span className={styles.metaVal}>{p.selectedSlotLabel}</span>
              </div>

              <div className={styles.centerCardMini}>
                <div className={styles.centerIconBox} aria-hidden="true">
                  <Building2 size={16} />
                </div>
                <div className={styles.centerMetaMini}>
                  <strong>{p.centerName}</strong>
                  <span>{p.centerAddress}</span>
                </div>
              </div>
            </div>

            <div className={styles.feeBox}>
              <div className={styles.feeHead}>
                <Coins size={14} className={styles.icoAmber} aria-hidden="true" />
                <span>Consultation Fee &amp; Contribution</span>
              </div>
              <div className={styles.feeRow}>
                <span>Consultation Fee (Actual)</span>
                <strong>
                  {p.approvedFeeMinor !== null
                    ? formatINR(p.approvedFeeMinor)
                    : "—"}
                </strong>
              </div>
              <div className={styles.feeRow}>
                <span>CareGanga Contribution</span>
                <strong className={styles.feeGreen}>
                  {p.contributionMinor > 0
                    ? `- ${formatINR(p.contributionMinor)}`
                    : p.contributionText}
                </strong>
              </div>
              <div className={styles.feeTotalRow}>
                <span>Your Payable Amount</span>
                <strong>
                  {p.payableMinor !== null ? formatINR(p.payableMinor) : "—"}
                </strong>
              </div>
            </div>

            {!confirmed && (
              <button
                type="button"
                className={styles.backLinkBtn}
                onClick={p.onBackToSlots}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Change Date &amp; Time</span>
              </button>
            )}
          </div>
        </aside>

        {/* Center Column: Patient Registration & Details Form */}
        <section
          className={styles.card}
          aria-label="Patient Registration and Details"
        >
          <div className={styles.cardHead}>
            <h2 className={styles.cardHeadTitle}>
              <UserCheck size={16} aria-hidden="true" />
              <span>Patient Registration &amp; Details</span>
            </h2>

            {signedIn ? (
              <span className={styles.signedInBadge}>
                <BadgeCheck size={13} aria-hidden="true" />
                <span>
                  {profile ? "Profile Auto-filled" : "Signed In"}
                </span>
              </span>
            ) : (
              <Link href={p.patientHref} className={styles.loginFasterBtn}>
                <LogIn size={13} aria-hidden="true" />
                <span>Already Registered? Login to Book Faster</span>
              </Link>
            )}
          </div>

          <div className={styles.centerScrollBody}>
            {!loadingProfile && !signedIn && (
              <div className={styles.authBanner} role="status">
                <span>
                  Sign in or create your CareGanga patient account to reserve
                  and confirm this appointment.
                </span>
                <Link href={p.patientHref} className={styles.loginFasterBtn}>
                  <LogIn size={13} aria-hidden="true" />
                  <span>Login / Register</span>
                </Link>
              </div>
            )}

            {/* 1. Personal Information */}
            <div className={styles.sectionHead}>
              <span className={styles.sectionBadge}>1</span>
              <span>Personal Information</span>
            </div>

            <div className={styles.formGrid2}>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="cg-first-name">
                  First Name <span className={styles.reqStar}>*</span>
                </label>
                <input
                  id="cg-first-name"
                  className={styles.compactInput}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Enter first name"
                  disabled={!signedIn || busy || !!confirmed}
                />
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="cg-last-name">
                  Last Name <span className={styles.reqStar}>*</span>
                </label>
                <input
                  id="cg-last-name"
                  className={styles.compactInput}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Enter last name"
                  disabled={!signedIn || busy || !!confirmed}
                />
              </div>
            </div>

            <div className={styles.formGrid3}>
              <div className={styles.field}>
                <span className={styles.fieldLabel}>
                  Mobile Number <span className={styles.reqStar}>*</span>
                </span>
                <div className={styles.mobileRow}>
                  <div className={styles.compactSelectWrap}>
                    <HealthSelect
                      value={countryCode}
                      options={COUNTRY_CODE_OPTIONS}
                      onChange={setCountryCode}
                      ariaLabel="Country code"
                      disabled={!signedIn || busy || !!confirmed}
                    />
                  </div>
                  <input
                    className={styles.compactInput}
                    value={contact?.maskedContact ?? ""}
                    placeholder={
                      signedIn ? "Verified on profile" : "Sign in to link"
                    }
                    readOnly
                    disabled
                  />
                </div>
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="cg-dob">
                  Date of Birth
                </label>
                <input
                  id="cg-dob"
                  type="date"
                  className={styles.compactInput}
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  disabled={!signedIn || busy || !!confirmed}
                />
              </div>

              <div className={styles.field}>
                <span className={styles.fieldLabel}>Blood Group</span>
                <div className={styles.compactSelectWrap}>
                  <HealthSelect
                    value={bloodGroup}
                    options={BLOOD_GROUP_OPTIONS}
                    onChange={setBloodGroup}
                    ariaLabel="Blood Group"
                    disabled={!signedIn || busy || !!confirmed}
                  />
                </div>
              </div>
            </div>

            {/* 2. Emergency & Private Medical Context (Optional) */}
            <div className={styles.sectionHead}>
              <span className={styles.sectionBadge}>2</span>
              <span>Emergency &amp; Private Care Details (Optional)</span>
            </div>

            <div className={styles.formGrid2}>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="cg-em-name">
                  Emergency Contact Name
                </label>
                <input
                  id="cg-em-name"
                  className={styles.compactInput}
                  value={emergencyName}
                  maxLength={100}
                  onChange={(e) => setEmergencyName(e.target.value)}
                  placeholder="Optional contact person"
                  disabled={!signedIn || busy || !!confirmed}
                />
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="cg-em-mobile">
                  Emergency Contact Mobile
                </label>
                <input
                  id="cg-em-mobile"
                  className={styles.compactInput}
                  value={emergencyMobile}
                  maxLength={10}
                  inputMode="numeric"
                  onChange={(e) => setEmergencyMobile(e.target.value)}
                  placeholder="10-digit Indian mobile"
                  disabled={!signedIn || busy || !!confirmed}
                />
              </div>
            </div>

            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor="cg-med-info">
                Existing Conditions or Allergies (Optional, Self-reported)
              </label>
              <input
                id="cg-med-info"
                className={styles.compactInput}
                value={medicalInfo}
                maxLength={500}
                onChange={(e) => setMedicalInfo(e.target.value)}
                placeholder="e.g., Diabetes, Hypertension, Penicillin allergy"
                disabled={!signedIn || busy || !!confirmed}
              />
            </div>

            {/* 3. Additional Information (Optional) */}
            <div className={styles.sectionHead}>
              <span className={styles.sectionBadge}>3</span>
              <span>Additional Information (Optional)</span>
            </div>

            <div className={styles.formGrid2}>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="cg-reason">
                  Reason for Consultation / Symptoms
                </label>
                <textarea
                  id="cg-reason"
                  className={styles.compactTextarea}
                  value={reasonForVisit}
                  maxLength={300}
                  onChange={(e) => setReasonForVisit(e.target.value)}
                  placeholder="e.g., Fever, Cough, Follow-up check-up etc."
                  disabled={busy || !!confirmKey.current || !!confirmed}
                />
                <span className={styles.charCounter}>
                  {reasonForVisit.length} / 300
                </span>
              </div>

              <div className={styles.field}>
                <span className={styles.fieldLabel}>
                  Upload Report / Prescription (Optional)
                </span>
                <div className={styles.uploadBox}>
                  <div className={styles.uploadBtnRow}>
                    <div
                      className={styles.compactSelectWrap}
                      style={{ minWidth: 135 }}
                    >
                      <HealthSelect
                        value={docType}
                        options={DOC_TYPE_OPTIONS}
                        onChange={setDocType}
                        ariaLabel="Document Type"
                        disabled={!signedIn || uploadBusy || !!confirmed}
                      />
                    </div>
                    <label className={styles.uploadTrigger}>
                      <Upload size={13} aria-hidden="true" />
                      <span>Choose File</span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                        hidden
                        disabled={!signedIn || uploadBusy || !!confirmed}
                        onChange={(e) =>
                          setSelectedFile(e.target.files?.[0] ?? null)
                        }
                      />
                    </label>
                    {selectedFile && (
                      <button
                        type="button"
                        className={styles.uploadTrigger}
                        disabled={uploadBusy || !consentAgreed}
                        onClick={() => void handleFileUpload()}
                      >
                        {uploadBusy ? "Uploading..." : "Upload Now"}
                      </button>
                    )}
                  </div>
                  <span className={styles.uploadHint}>
                    {selectedFile
                      ? `Selected: ${selectedFile.name}`
                      : "PDF, JPG, PNG, WebP (Max 10 MB)"}
                  </span>
                  {uploadNotice && (
                    <span className={styles.feeGreen}>{uploadNotice}</span>
                  )}
                  {uploadError && (
                    <span className={styles.reqStar}>{uploadError}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Consent Checkbox */}
            <label className={styles.consentRow}>
              <input
                type="checkbox"
                checked={consentAgreed}
                onChange={(e) => setConsentAgreed(e.target.checked)}
                disabled={!signedIn || busy || !!confirmed}
              />
              <span>
                I agree to the{" "}
                <Link href="/patients/me">
                  CareGanga Patient Care Policy &amp; Consent
                </Link>{" "}
                for encrypted appointment &amp; treatment data usage.{" "}
                <span className={styles.reqStar}>*</span>
              </span>
            </label>
          </div>
        </section>

        {/* Right Column: Booking Summary & Confirmation */}
        <aside className={styles.card} aria-label="Booking Summary">
          <div className={styles.cardHead}>
            <h2 className={styles.cardHeadTitle}>
              <FileText size={16} aria-hidden="true" />
              <span>Booking Summary</span>
            </h2>
          </div>

          <div className={styles.cardBody}>
            <div className={styles.subBox}>
              <div className={styles.metaRow}>
                <span className={styles.metaLabel}>
                  <Stethoscope
                    size={13}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>Doctor</span>
                </span>
                <span className={styles.metaVal}>{p.doctorName}</span>
              </div>

              <div className={styles.metaRow}>
                <span className={styles.metaLabel}>
                  <Calendar
                    size={13}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>Date</span>
                </span>
                <span className={styles.metaVal}>
                  {formatDisplayDate(p.selectedDate)}
                </span>
              </div>

              <div className={styles.metaRow}>
                <span className={styles.metaLabel}>
                  <Clock
                    size={13}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>Time</span>
                </span>
                <span className={styles.metaVal}>{p.selectedSlotLabel}</span>
              </div>

              <div className={styles.centerCardMini}>
                <div className={styles.centerIconBox} aria-hidden="true">
                  <Building2 size={16} />
                </div>
                <div className={styles.centerMetaMini}>
                  <strong>{p.centerName}</strong>
                  <span>{p.centerAddress}</span>
                </div>
              </div>
            </div>

            <div className={styles.feeBox}>
              <div className={styles.feeRow}>
                <span>Consultation Fee (Actual)</span>
                <strong>
                  {p.approvedFeeMinor !== null
                    ? formatINR(p.approvedFeeMinor)
                    : "—"}
                </strong>
              </div>
              <div className={styles.feeRow}>
                <span>CareGanga Contribution</span>
                <strong className={styles.feeGreen}>
                  {p.contributionMinor > 0
                    ? `- ${formatINR(p.contributionMinor)}`
                    : p.contributionText}
                </strong>
              </div>
              <div className={styles.feeTotalRow}>
                <span>Payable Amount</span>
                <strong>
                  {p.payableMinor !== null ? formatINR(p.payableMinor) : "—"}
                </strong>
              </div>
            </div>

            {statusMsg && (
              <div className={styles.statusNotice} role="status">
                {statusMsg}
              </div>
            )}
            {errorMsg && (
              <div className={styles.errorNotice} role="alert">
                {errorMsg}
              </div>
            )}

            {confirmed ? (
              <div className={styles.subBox}>
                <div className={styles.statusNotice}>
                  Booking Confirmed: <strong>{confirmed.bookingId}</strong>
                </div>
                <ConsultationContribution bookingRef={confirmed.bookingRef} />
                <Link href="/patients/me" className={styles.primaryCta}>
                  <span>View My Patient Profile &amp; Slip</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            ) : uncertain ? (
              <div className={styles.subBox}>
                <button
                  type="button"
                  className={styles.primaryCta}
                  disabled={busy}
                  onClick={() => void checkOriginal()}
                >
                  {busy ? "Checking..." : "Check Original Booking Status"}
                </button>
              </div>
            ) : hold ? (
              <div className={styles.subBox}>
                <div className={styles.statusNotice}>
                  Reserved until{" "}
                  {new Date(hold.expiresAt).toLocaleTimeString("en-IN")} — ready
                  to confirm.
                </div>
                <ConsultationContribution holdRef={hold.holdRef} />
                <button
                  type="button"
                  className={styles.primaryCta}
                  disabled={busy}
                  onClick={() => void confirmBooking()}
                >
                  <Lock size={14} aria-hidden="true" />
                  <span>
                    {busy
                      ? "Confirming..."
                      : "Confirm Appointment — Pay at Center"}
                  </span>
                </button>
              </div>
            ) : signedIn ? (
              <button
                type="button"
                className={styles.primaryCta}
                disabled={busy || loadingProfile}
                onClick={() => void proceedToHold()}
              >
                <Lock size={14} aria-hidden="true" />
                <span>
                  {busy ? "Reserving..." : "Proceed to Confirm & Payment"}
                </span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            ) : (
              <Link href={p.patientHref} className={styles.primaryCta}>
                <LogIn size={14} aria-hidden="true" />
                <span>Login / Register to Confirm</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            )}

            <div className={styles.trustRow}>
              <div className={styles.trustItem}>
                <ShieldCheck
                  size={15}
                  className={styles.icoGreen}
                  aria-hidden="true"
                />
                <span>Pay at Center / Verified</span>
              </div>
              <div className={styles.trustItem}>
                <Zap
                  size={15}
                  className={styles.icoGreen}
                  aria-hidden="true"
                />
                <span>Instant Confirmation</span>
              </div>
              <div className={styles.trustItem}>
                <Mail
                  size={15}
                  className={styles.icoGreen}
                  aria-hidden="true"
                />
                <span>Private Slip Issued</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
