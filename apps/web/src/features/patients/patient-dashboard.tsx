"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import {
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  FileText,
  FlaskConical,
  IdCard,
  LayoutDashboard,
  LogOut,
  Pill,
  Printer,
  Receipt,
  Scissors,
  Share2,
  ShieldCheck,
  User,
} from "lucide-react";
import { MyConsultationHistory } from "../appointments/my-consultation-history";
import { MyLabReports } from "../diagnostics/my-lab-reports";
import { PatientPrivateFilesPanel } from "./patient-private-files-panel";
import { PatientPartnerClaims } from "./patient-partner-claims";
import { PatientPrivateDetailsPanel } from "./patient-private-details-panel";
import { HistoryNavButtons } from "../health-network/history-nav-buttons";
import styles from "./patient-dashboard.module.css";

export type DashboardBooking = {
  bookingRef: string;
  bookingId: string;
  doctorRef: string;
  centerRef: string;
  doctorName: string;
  centerName: string;
  startAt: string;
  endAt: string;
  timeZone: string;
  consultationFeeMinor: string;
  bookingStatus: string;
  canPatientChange: boolean;
  paymentMode: string;
  collectionStatus: string;
  version: number;
};

export type DashboardProfile = {
  virtualPatientId: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string | null;
  profileStatus: string;
  version: number;
  consentGranted: boolean;
  consentVersion: string | null;
};

type TabId =
  | "dashboard"
  | "appointments"
  | "reports"
  | "invoices"
  | "profile"
  | "idcard";

function initials(name: string): string {
  const parts = name
    .replace(/^dr\.?\s+/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "CG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const formatINR = (minor: string | number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: Number(minor) % 100 === 0 ? 0 : 2,
  }).format(Number(minor) / 100);

function ScannableQrSvg({ value }: { value: string }) {
  const qr = useMemo(() => {
    try {
      return QRCode.create(value, { errorCorrectionLevel: "M" });
    } catch {
      return null;
    }
  }, [value]);

  if (!qr) return null;
  const size = qr.modules.size;
  const data = qr.modules.data;

  return (
    <svg
      width="74"
      height="74"
      viewBox={`-2 -2 ${size + 4} ${size + 4}`}
      role="img"
      aria-label="Scannable QR code to verify booking"
      style={{
        background: "#ffffff",
        border: "1px solid #cbd5e1",
        padding: 3,
        borderRadius: 6,
        display: "block",
      }}
    >
      <rect x="-2" y="-2" width={size + 4} height={size + 4} fill="#ffffff" />
      {Array.from({ length: size * size }, (_, idx) =>
        data[idx] ? (
          <rect
            key={idx}
            x={idx % size}
            y={Math.floor(idx / size)}
            width="1"
            height="1"
            fill="#0f172a"
          />
        ) : null
      )}
    </svg>
  );
}

function PrintableSlipCard({
  copyLabel,
  booking,
  profile,
  maskedMobile,
  verifyOrigin,
  signatureUrl,
}: {
  copyLabel: string;
  booking: DashboardBooking;
  profile: DashboardProfile;
  maskedMobile: string | null;
  verifyOrigin: string;
  signatureUrl?: string | null;
}) {
  const isPaid = booking.collectionStatus === "COLLECTED";
  const patientName = `${profile.firstName} ${profile.lastName}`.trim();
  const verifyUrl = `${verifyOrigin}/health-network/verify?bookingId=${encodeURIComponent(booking.bookingId)}`;

  return (
    <div className={styles.slipSheet}>
      <div className={styles.slipTop}>
        <div className={styles.slipBrand}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/careganga-mark.webp"
            alt="CareGanga Foundation"
            className={styles.slipLogo}
          />
          <div>
            <strong style={{ display: "block", fontSize: "0.78rem", color: "#0f172a" }}>
              CareGanga Foundation · {copyLabel}
            </strong>
            <span style={{ fontSize: "0.62rem", color: "#475569" }}>
              Health • Service • Humanity · Integrated Healthcare Assistance
            </span>
          </div>
        </div>
        <span className={styles.slipBadge}>
          Appointment Confirmation &amp; Booking Receipt
        </span>
      </div>

      <div className={styles.slipMetaGrid}>
        <div style={{ display: "grid", gap: 3 }}>
          <div>
            <strong>Booking ID:</strong> {booking.bookingId}
          </div>
          <div>
            <strong>Appointment:</strong>{" "}
            {new Date(booking.startAt).toLocaleString("en-IN", {
              timeZone: booking.timeZone,
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </div>
          <div>
            <strong>Payment Mode:</strong>{" "}
            {booking.paymentMode.replaceAll("_", " ")}
          </div>
          <div>
            <strong>Status:</strong>{" "}
            <span className={isPaid ? styles.paidBadge : styles.dueBadge}>
              {isPaid ? "PAID" : booking.collectionStatus.replaceAll("_", " ")}
            </span>
          </div>
        </div>

        <div className={styles.vidCard}>
          <div className={styles.vidCardHead}>Patient Virtual ID</div>
          <div className={styles.vidCardBody}>
            <strong>{profile.virtualPatientId}</strong>
            <span>CareGanga Unique Patient ID</span>
          </div>
        </div>

        <div className={styles.qrBox}>
          <ScannableQrSvg value={verifyUrl} />
          <span>Scan to Verify Booking</span>
        </div>
      </div>

      <div className={styles.slipBoxGrid2}>
        <div className={styles.slipSubBox}>
          <div className={styles.slipSubHead}>Patient Details</div>
          <div className={styles.slipSubBody}>
            <div className={styles.slipAvatar}>{initials(patientName)}</div>
            <div style={{ display: "grid", gap: 2 }}>
              <strong style={{ color: "#0f172a" }}>{patientName}</strong>
              {profile.dateOfBirth && <span>DOB: {profile.dateOfBirth}</span>}
              {maskedMobile && <span>Mobile: {maskedMobile}</span>}
              <span>Status: {profile.profileStatus}</span>
            </div>
          </div>
        </div>

        <div className={styles.slipSubBox}>
          <div className={styles.slipSubHead}>Doctor Details</div>
          <div className={styles.slipSubBody}>
            <div className={styles.slipAvatar}>{initials(booking.doctorName)}</div>
            <div style={{ display: "grid", gap: 2 }}>
              <strong style={{ color: "#0f172a" }}>{booking.doctorName}</strong>
              <span>Verified Healthcare Professional</span>
              <span>Booking: {booking.bookingStatus.replaceAll("_", " ")}</span>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.slipBoxGrid2}>
        <div className={styles.slipSubBox}>
          <div className={styles.slipSubHead}>Center / Consultation Details</div>
          <div className={styles.slipSubBody}>
            <div className={styles.slipAvatar}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/health-network-clinic.webp"
                alt={booking.centerName}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </div>
            <div style={{ display: "grid", gap: 2 }}>
              <strong style={{ color: "#0f172a" }}>{booking.centerName}</strong>
              <span>Time Zone: {booking.timeZone}</span>
            </div>
          </div>
        </div>

        <div className={styles.slipSubBox}>
          <div className={styles.slipSubHead}>Consultation Fee &amp; Status</div>
          <div style={{ padding: "7px 8px", display: "grid", gap: 4, fontSize: "0.68rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Approved Fee:</span>
              <strong>{formatINR(booking.consultationFeeMinor)}</strong>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                background: "#fef9c3",
                padding: "3px 6px",
                borderRadius: 5,
                fontWeight: 800,
              }}
            >
              <span>{isPaid ? "Paid Amount:" : "Due at Center:"}</span>
              <span style={{ color: "#0b6e31" }}>
                {formatINR(booking.consultationFeeMinor)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.slipInstructions}>
        <div>✓ Please reach the center at least 15 minutes before your appointment time.</div>
        <div>✓ Carry a valid ID proof and previous medical reports (if any).</div>
        <div>✓ For changes or cancellation, manage from your CareGanga Patient Dashboard.</div>
      </div>

      <div className={styles.slipSignatureRow}>
        <div style={{ display: "grid", gap: 2 }}>
          <span>CareGanga Helpline: +91 97325 20038 · Email: info@careganga.com</span>
          <span>Website: www.careganga.com · Private Patient Slip</span>
        </div>
        <div className={styles.slipSignatureBox}>
          {signatureUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={signatureUrl}
                alt="Authorized Signatory"
                className={styles.slipSignatureImg}
              />
            </>
          ) : (
            <div className={styles.slipSignatureLine} />
          )}
          <div className={styles.slipSignatureLabel}>
            Authorized Signatory / Stamp
          </div>
        </div>
      </div>

      <div className={styles.slipFooter}>
        <span>CareGanga Healthcare Network · Official Appointment Slip</span>
        <span className={styles.slipThankYou}>
          Thank You for Choosing CareGanga Foundation
        </span>
      </div>
    </div>
  );
}

export function PatientDashboard({
  returnTo,
  profile,
  maskedMobile,
  message,
  onLogout,
  profileSection,
  identitySection,
}: {
  returnTo: string | null;
  profile: DashboardProfile | null;
  maskedMobile: string | null;
  message: string;
  onLogout: () => void;
  profileSection: ReactNode;
  identitySection: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<TabId>(profile ? "appointments" : "profile");
  const [bookings, setBookings] = useState<DashboardBooking[]>([]);
  const [selectedRef, setSelectedRef] = useState<string>("");
  const [verifyMode, setVerifyMode] = useState<"booking" | "vid">("booking");
  const [verifyInput, setVerifyInput] = useState("");
  const [verifyOutcome, setVerifyOutcome] = useState<DashboardBooking | null>(null);
  const [verifyMessage, setVerifyMessage] = useState("");
  const [copiedId, setCopiedId] = useState(false);
  const [sharedMsg, setSharedMsg] = useState("");
  const [mounted, setMounted] = useState(false);
  const [verifyOrigin, setVerifyOrigin] = useState("https://careganga.com");
  const configuredSignatureUrl =
    process.env.NEXT_PUBLIC_CENTER_SIGNATURE_URL || null;

  useEffect(() => {
    setMounted(true);
    setVerifyOrigin(window.location.origin);
    const params = new URLSearchParams(window.location.search);
    const verifyParam = params.get("verifyBooking");
    if (verifyParam && verifyParam.trim()) {
      setVerifyMode("booking");
      setVerifyInput(verifyParam.trim());
    }
  }, []);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    void fetch("/api/consultations/me", {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { items?: DashboardBooking[] } | null) => {
        if (!active || !data || !Array.isArray(data.items)) return;
        setBookings(data.items);
        if (data.items.length > 0) {
          const params =
            typeof window !== "undefined"
              ? new URLSearchParams(window.location.search)
              : null;
          const verifyParam = params?.get("verifyBooking")?.trim().toLowerCase();
          const matched = verifyParam
            ? data.items.find(
                (b) =>
                  b.bookingId.toLowerCase() === verifyParam ||
                  b.bookingRef.toLowerCase() === verifyParam
              )
            : null;
          if (matched) {
            setSelectedRef(matched.bookingRef);
            setVerifyOutcome(matched);
            setVerifyMessage("");
          } else {
            setSelectedRef((prev) => prev || data.items![0].bookingRef);
            setVerifyOutcome(data.items[0]);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile]);

  const activeBooking =
    bookings.find((b) => b.bookingRef === selectedRef) ?? bookings[0] ?? null;

  function runVerify() {
    const q = verifyInput.trim().toLowerCase();
    if (!q) {
      setVerifyOutcome(activeBooking);
      setVerifyMessage("");
      return;
    }
    if (verifyMode === "booking") {
      const match = bookings.find(
        (b) =>
          b.bookingId.toLowerCase() === q || b.bookingRef.toLowerCase() === q
      );
      if (match) {
        setSelectedRef(match.bookingRef);
        setVerifyOutcome(match);
        setVerifyMessage("");
      } else {
        setVerifyOutcome(null);
        setVerifyMessage("No matching booking found under your account.");
      }
    } else {
      if (profile && profile.virtualPatientId.toLowerCase() === q) {
        setVerifyOutcome(activeBooking);
        setVerifyMessage("");
      } else {
        setVerifyOutcome(null);
        setVerifyMessage("Virtual Patient ID does not match your signed-in account.");
      }
    }
  }

  function handleCopyId() {
    if (!activeBooking || !navigator.clipboard) return;
    void navigator.clipboard.writeText(activeBooking.bookingId).then(() => {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    });
  }

  function handleShare() {
    if (!activeBooking) return;
    const text = `CareGanga Appointment ${activeBooking.bookingId} — ${activeBooking.doctorName} at ${activeBooking.centerName}`;
    if (navigator.share) {
      void navigator.share({ title: "CareGanga Appointment", text }).catch(() => {});
    } else if (navigator.clipboard) {
      void navigator.clipboard.writeText(text).then(() => {
        setSharedMsg("Copied!");
        setTimeout(() => setSharedMsg(""), 1800);
      });
    }
  }

  const isOnlinePaid = activeBooking?.collectionStatus === "COLLECTED";
  const patientFullName = profile
    ? `${profile.firstName} ${profile.lastName}`.trim()
    : "Patient Account";

  return (
    <div className={styles.dashShell}>
      <div className={styles.dashGrid}>
        {/* Fixed Full-Height Left Navigation Sidebar */}
        <aside
          className={`${styles.sideNav} ${styles.noPrint}`}
          aria-label="Patient portal navigation"
        >
          {profile && (
            <div className={styles.sideProfile}>
              <div className={styles.sideProfileAvatar} aria-hidden="true">
                {initials(patientFullName)}
              </div>
              <div className={styles.sideProfileMeta}>
                <span className={styles.sideProfileName}>{patientFullName}</span>
                <span className={styles.sideProfileVid}>
                  {profile.virtualPatientId}
                </span>
                <span className={styles.sideProfileStatus}>
                  {profile.profileStatus === "VERIFIED"
                    ? "Verified Patient"
                    : "Contact Verified"}
                </span>
              </div>
            </div>
          )}

          <nav className={styles.sideMenu} aria-label="Dashboard sections">
            <button
              type="button"
              className={
                activeTab === "dashboard" ? styles.navBtnActive : styles.navBtn
              }
              onClick={() => setActiveTab("dashboard")}
            >
              <LayoutDashboard size={15} aria-hidden="true" />
              <span>My Dashboard</span>
            </button>

            <Link href="/health-network?tab=doctors" className={styles.navLink}>
              <Calendar size={15} aria-hidden="true" />
              <span>Book Appointment</span>
            </Link>

            <button
              type="button"
              className={
                activeTab === "appointments"
                  ? styles.navBtnActive
                  : styles.navBtn
              }
              onClick={() => setActiveTab("appointments")}
            >
              <CalendarCheck size={15} aria-hidden="true" />
              <span>My Appointments</span>
            </button>

            <button
              type="button"
              className={
                activeTab === "reports" ? styles.navBtnActive : styles.navBtn
              }
              onClick={() => setActiveTab("reports")}
            >
              <FlaskConical size={15} aria-hidden="true" />
              <span>My Reports</span>
            </button>

            <button
              type="button"
              className={
                activeTab === "invoices" ? styles.navBtnActive : styles.navBtn
              }
              onClick={() => setActiveTab("invoices")}
            >
              <Receipt size={15} aria-hidden="true" />
              <span>Invoices &amp; Receipts</span>
            </button>

            <button
              type="button"
              className={
                activeTab === "profile" ? styles.navBtnActive : styles.navBtn
              }
              onClick={() => setActiveTab("profile")}
            >
              <User size={15} aria-hidden="true" />
              <span>My Profile</span>
            </button>

            <button
              type="button"
              className={
                activeTab === "idcard" ? styles.navBtnActive : styles.navBtn
              }
              onClick={() => setActiveTab("idcard")}
            >
              <IdCard size={15} aria-hidden="true" />
              <span>Patient ID Card</span>
            </button>
          </nav>

          <div className={styles.sideFooter}>
            <div className={styles.sideSupportBox}>
              <strong style={{ color: "#0b6e31" }}>CareGanga Helpline</strong>
              <span>+91 97325 20038 · info@careganga.com</span>
            </div>
            <button
              type="button"
              className={styles.logoutBtn}
              onClick={onLogout}
            >
              <LogOut size={15} aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </aside>

        {/* Smoothly Scrollable Main Workspace */}
        <div className={styles.mainWorkspace}>
          {returnTo && (
            <div
              className={styles.noPrint}
              style={{
                background: "#ECFDF5",
                border: "1px solid #A7F3D0",
                borderRadius: 12,
                padding: "10px 14px",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
              }}
            >
              <div>
                <strong>Continue your appointment</strong>
                <p style={{ margin: "2px 0 0", fontSize: "0.82rem" }}>
                  Return to your selected doctor &amp; time slot to complete your booking.
                </p>
              </div>
              <Link className="cg-health-link-action primary" href={returnTo}>
                Return to selected appointment
              </Link>
            </div>
          )}

          {/* Top Banner */}
          <div className={`${styles.topBanner} ${styles.noPrint}`}>
            <div className={styles.bannerLeft}>
              <HistoryNavButtons fallbackBackHref="/health-network" />
              <div className={styles.bannerIcon} aria-hidden="true">
                <CalendarCheck size={18} />
              </div>
              <div>
                <h1 className={styles.bannerTitle}>
                  Appointment Slip – Download, Print &amp; Booking Verification
                </h1>
                <p className={styles.bannerSub}>
                  View your booking details, download appointment slip, print receipt
                  and verify booking status.
                </p>
              </div>
            </div>
            <span className={styles.bannerPill}>Patient Health Dashboard</span>
          </div>

          {!!message && (
            <p
              role="alert"
              aria-live="polite"
              className={styles.noPrint}
              style={{
                background: "#ECFDF5",
                border: "1px solid #A7F3D0",
                borderRadius: 10,
                padding: "8px 12px",
                margin: 0,
                fontSize: "0.82rem",
              }}
            >
              {message}
            </p>
          )}

          {activeTab === "appointments" && (
            <>
              {profile && activeBooking ? (
                <>
                  <div className={styles.slipWorkspace}>
                    {/* Left: Booking Details */}
                    <section
                      className={`${styles.card} ${styles.noPrint}`}
                      aria-label="Booking Details"
                    >
                      <div className={styles.cardHead}>
                        <h2 className={styles.cardHeadTitle}>
                          <FileText size={15} aria-hidden="true" />
                          <span>Booking Details</span>
                        </h2>
                      </div>
                      <div className={styles.cardBody}>
                        <div className={styles.kvList}>
                          <div className={styles.kvRow}>
                            <span className={styles.kvKey}>Booking ID</span>
                            <span className={styles.kvVal}>
                              {activeBooking.bookingId}
                            </span>
                          </div>
                          <div className={styles.kvRow}>
                            <span className={styles.kvKey}>
                              Patient Virtual ID
                            </span>
                            <span className={styles.vidPill}>
                              {profile.virtualPatientId}
                            </span>
                          </div>
                          <div className={styles.kvRow}>
                            <span className={styles.kvKey}>Patient Name</span>
                            <span className={styles.kvVal}>
                              {profile.firstName} {profile.lastName}
                            </span>
                          </div>
                          {maskedMobile && (
                            <div className={styles.kvRow}>
                              <span className={styles.kvKey}>Mobile No.</span>
                              <span className={styles.kvVal}>
                                {maskedMobile}
                              </span>
                            </div>
                          )}
                          <div className={styles.kvRow}>
                            <span className={styles.kvKey}>Doctor</span>
                            <span className={styles.kvVal}>
                              {activeBooking.doctorName}
                            </span>
                          </div>
                          <div className={styles.kvRow}>
                            <span className={styles.kvKey}>Date &amp; Time</span>
                            <span className={styles.kvVal}>
                              {new Date(activeBooking.startAt).toLocaleString(
                                "en-IN",
                                {
                                  timeZone: activeBooking.timeZone,
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                }
                              )}
                            </span>
                          </div>
                          <div className={styles.kvRow}>
                            <span className={styles.kvKey}>Center</span>
                            <span className={styles.kvVal}>
                              {activeBooking.centerName}
                            </span>
                          </div>
                          <div className={styles.kvRow}>
                            <span className={styles.kvKey}>Payment Mode</span>
                            <span className={styles.kvVal}>
                              {activeBooking.paymentMode.replaceAll("_", " ")}
                            </span>
                          </div>
                          <div className={styles.kvRow}>
                            <span className={styles.kvKey}>Payment Status</span>
                            <span
                              className={
                                isOnlinePaid
                                  ? styles.paidBadge
                                  : styles.dueBadge
                              }
                            >
                              {isOnlinePaid ? "✓ PAID" : "DUE AT CENTER"}
                            </span>
                          </div>
                          <div className={styles.kvRow}>
                            <span className={styles.kvKey}>
                              {isOnlinePaid ? "Amount Paid" : "Balance Due"}
                            </span>
                            <span className={styles.kvVal}>
                              {formatINR(activeBooking.consultationFeeMinor)}
                            </span>
                          </div>
                        </div>

                        <Link
                          href={`/patients/me/appointments/${encodeURIComponent(
                            activeBooking.bookingRef
                          )}`}
                          className={styles.actionSecondary}
                        >
                          Manage / Cancel / Reschedule
                        </Link>
                      </div>
                    </section>

                    {/* Center: Live Appointment Slip / Receipt Preview */}
                    <section aria-label="Appointment Slip Preview">
                      <div className={`${styles.card} ${styles.noPrint}`} style={{ marginBottom: 0 }}>
                        <div className={styles.cardHead}>
                          <h2 className={styles.cardHeadTitle}>
                            <Eye size={15} aria-hidden="true" />
                            <span>Appointment Slip / Receipt Preview</span>
                          </h2>
                        </div>
                      </div>

                      <div id="printable-appointment-slip" className={styles.noPrint}>
                        <PrintableSlipCard
                          copyLabel={
                            isOnlinePaid ? "Patient Copy (Copy 1)" : "Patient Slip"
                          }
                          booking={activeBooking}
                          profile={profile}
                          maskedMobile={maskedMobile}
                          verifyOrigin={verifyOrigin}
                          signatureUrl={configuredSignatureUrl}
                        />
                      </div>
                    </section>

                    {/* Right: Verify Booking + Verification Result + Recent Bookings */}
                    <div className={`${styles.colStack} ${styles.noPrint}`}>
                      <section className={styles.card} aria-label="Verify Booking">
                        <div className={styles.cardHead}>
                          <h2 className={styles.cardHeadTitle}>
                            <ShieldCheck size={15} aria-hidden="true" />
                            <span>Verify Booking</span>
                          </h2>
                        </div>
                        <div className={styles.cardBody}>
                          <div className={styles.radioRow}>
                            <label>
                              <input
                                type="radio"
                                name="verifyMode"
                                checked={verifyMode === "booking"}
                                onChange={() => setVerifyMode("booking")}
                              />{" "}
                              Booking ID
                            </label>
                            <label>
                              <input
                                type="radio"
                                name="verifyMode"
                                checked={verifyMode === "vid"}
                                onChange={() => setVerifyMode("vid")}
                              />{" "}
                              Patient Virtual ID
                            </label>
                          </div>
                          <input
                            className={styles.compactInput}
                            value={verifyInput}
                            onChange={(e) => setVerifyInput(e.target.value)}
                            placeholder={
                              verifyMode === "booking"
                                ? "Enter Booking ID (e.g. CGA-...)"
                                : "Enter Patient Virtual ID..."
                            }
                          />
                          <button
                            type="button"
                            className={styles.verifyBtn}
                            onClick={runVerify}
                          >
                            Verify Booking
                          </button>
                        </div>
                      </section>

                      {verifyOutcome ? (
                        <div className={styles.verifyResult}>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              fontWeight: 800,
                            }}
                          >
                            <CheckCircle2 size={16} aria-hidden="true" />
                            <span>Booking Verified</span>
                          </div>
                          <div>
                            Status:{" "}
                            <strong>
                              {verifyOutcome.bookingStatus.replaceAll("_", " ")}
                            </strong>
                          </div>
                          <div>
                            Patient ID:{" "}
                            <strong>{profile.virtualPatientId}</strong>
                          </div>
                          <div>
                            Appointment:{" "}
                            {new Date(verifyOutcome.startAt).toLocaleString(
                              "en-IN",
                              {
                                timeZone: verifyOutcome.timeZone,
                                dateStyle: "medium",
                                timeStyle: "short",
                              }
                            )}
                          </div>
                        </div>
                      ) : (
                        verifyMessage && (
                          <div
                            className={styles.verifyResult}
                            style={{
                              background: "#FEF2F2",
                              borderColor: "#FECACA",
                              color: "#991B1B",
                            }}
                          >
                            {verifyMessage}
                          </div>
                        )
                      )}

                      <section className={styles.card} aria-label="Recent Bookings">
                        <div className={styles.cardBody}>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              fontSize: "0.8rem",
                              fontWeight: 800,
                            }}
                          >
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                              }}
                            >
                              <Clock size={14} aria-hidden="true" />
                              <span>Recent Bookings</span>
                            </span>
                            <a
                              href="#all-consultations"
                              style={{
                                fontSize: "0.72rem",
                                color: "#0b6e31",
                                textDecoration: "none",
                              }}
                            >
                              View All
                            </a>
                          </div>

                          <div style={{ display: "grid", gap: 6 }}>
                            {bookings.slice(0, 4).map((b) => {
                              const paid = b.collectionStatus === "COLLECTED";
                              const active =
                                b.bookingRef === activeBooking.bookingRef;
                              return (
                                <button
                                  key={b.bookingRef}
                                  type="button"
                                  onClick={() => setSelectedRef(b.bookingRef)}
                                  className={`${styles.recentBtn} ${
                                    active ? styles.recentBtnActive : ""
                                  }`}
                                >
                                  <div style={{ minWidth: 0 }}>
                                    <strong
                                      style={{
                                        display: "block",
                                        fontSize: "0.72rem",
                                        color: "#0f172a",
                                      }}
                                    >
                                      {b.bookingId}
                                    </strong>
                                    <span
                                      style={{
                                        fontSize: "0.66rem",
                                        color: "#475569",
                                      }}
                                    >
                                      {new Date(b.startAt).toLocaleString(
                                        "en-IN",
                                        {
                                          timeZone: b.timeZone,
                                          dateStyle: "medium",
                                          timeStyle: "short",
                                        }
                                      )}
                                    </span>
                                  </div>
                                  <span
                                    className={
                                      paid ? styles.paidBadge : styles.dueBadge
                                    }
                                  >
                                    {paid ? "PAID" : "DUE"}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </section>
                    </div>
                  </div>

                  {/* Bottom 5-Button Action Bar */}
                  <div className={`${styles.actionBar} ${styles.noPrint}`}>
                    <button
                      type="button"
                      className={styles.actionPrimary}
                      onClick={() => window.print()}
                    >
                      <Download size={15} aria-hidden="true" />
                      <span>Download Slip (PDF)</span>
                    </button>
                    <button
                      type="button"
                      className={styles.actionSecondary}
                      onClick={() => window.print()}
                    >
                      <Printer size={15} aria-hidden="true" />
                      <span>Print Slip</span>
                    </button>
                    <button
                      type="button"
                      className={styles.actionSecondary}
                      onClick={handleShare}
                    >
                      <Share2 size={15} aria-hidden="true" />
                      <span>{sharedMsg || "Share"}</span>
                    </button>
                    <button
                      type="button"
                      className={styles.actionSecondary}
                      onClick={handleCopyId}
                    >
                      {copiedId ? (
                        <Check size={15} aria-hidden="true" />
                      ) : (
                        <Copy size={15} aria-hidden="true" />
                      )}
                      <span>{copiedId ? "Copied!" : "Copy Booking ID"}</span>
                    </button>
                    <Link
                      href="/health-network?tab=doctors"
                      className={styles.actionSecondary}
                    >
                      <Calendar size={15} aria-hidden="true" />
                      <span>Book New Appointment</span>
                    </Link>
                  </div>
                </>
              ) : null}

              <div id="all-consultations" className={styles.noPrint}>
                {profile ? (
                  <MyConsultationHistory
                    key={profile.virtualPatientId}
                    onSelectBooking={(bookingRef) => {
                      setSelectedRef(bookingRef);
                      setActiveTab("appointments");
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  />
                ) : (
                  <div className={styles.fgEmptyBox}>
                    <CalendarCheck size={28} color="#0A5C2B" aria-hidden="true" />
                    <h3>Complete Your Patient Profile to View Appointments</h3>
                    <p>
                      Create your CareGanga patient profile once to access all past and upcoming appointments, consultation slips, and booking verification.
                    </p>
                    <button
                      type="button"
                      className={styles.fgPrimaryBtn}
                      onClick={() => setActiveTab("profile")}
                    >
                      Complete My Profile
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === "dashboard" && (
            <div style={{ display: "grid", gap: 14 }}>
              {profile && (
                <div className={styles.card}>
                  <div className={styles.cardHead}>
                    <h2 className={styles.cardHeadTitle}>
                      <LayoutDashboard size={15} aria-hidden="true" />
                      <span>Patient Overview</span>
                    </h2>
                  </div>
                  <div className={styles.cardBody}>
                    <p style={{ margin: 0, fontSize: "0.85rem" }}>
                      Welcome, <strong>{profile.firstName} {profile.lastName}</strong> ·
                      Virtual Patient ID:{" "}
                      <span className={styles.vidPill}>{profile.virtualPatientId}</span> ·
                      Profile: <strong>{profile.profileStatus}</strong>
                    </p>
                    <p style={{ margin: 0, fontSize: "0.8rem", color: "#475569" }}>
                      Total consultations loaded: <strong>{bookings.length}</strong>
                    </p>
                  </div>
                </div>
              )}
              {profile && (
                <MyConsultationHistory
                  key={profile.virtualPatientId}
                  onSelectBooking={(bookingRef) => {
                    setSelectedRef(bookingRef);
                    setActiveTab("appointments");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
              )}
            </div>
          )}

          {activeTab === "reports" && (
            <div style={{ display: "grid", gap: 14 }}>
              {profile ? (
                <>
                  <PatientPrivateFilesPanel consentGranted={profile.consentGranted} />
                  <MyLabReports />
                </>
              ) : (
                <div className={styles.fgEmptyBox}>
                  <FlaskConical size={28} color="#0A5C2B" aria-hidden="true" />
                  <h3>Complete Your Patient Profile to View Reports</h3>
                  <p>
                    Create your CareGanga patient profile to upload private medical files and view lab reports.
                  </p>
                  <button
                    type="button"
                    className={styles.fgPrimaryBtn}
                    onClick={() => setActiveTab("profile")}
                  >
                    Complete My Profile
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === "invoices" && (
            <div style={{ display: "grid", gap: 14 }}>
              {profile ? (
                <PatientPartnerClaims consentGranted={profile.consentGranted} />
              ) : (
                <div className={styles.fgEmptyBox}>
                  <Receipt size={28} color="#0A5C2B" aria-hidden="true" />
                  <h3>Complete Your Patient Profile to View Invoices &amp; Receipts</h3>
                  <p>
                    Create your CareGanga patient profile to access your consultation payment receipts and Foundation assistance claims.
                  </p>
                  <button
                    type="button"
                    className={styles.fgPrimaryBtn}
                    onClick={() => setActiveTab("profile")}
                  >
                    Complete My Profile
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === "profile" && (
            <div style={{ display: "grid", gap: 14 }}>
              {profileSection}
              {profile && (
                <PatientPrivateDetailsPanel
                  consentGranted={profile.consentGranted}
                />
              )}
            </div>
          )}

          {activeTab === "idcard" && (
            <div style={{ display: "grid", gap: 14 }}>{identitySection}</div>
          )}
        </div>
      </div>

      {mounted &&
        activeBooking &&
        profile &&
        createPortal(
          <div id="official-print-slip-root">
            <div id="official-print-slip">
              <PrintableSlipCard
                copyLabel={
                  isOnlinePaid
                    ? "Patient Copy (Copy 1)"
                    : "Single Copy (A4 Portrait)"
                }
                booking={activeBooking}
                profile={profile}
                maskedMobile={maskedMobile}
                verifyOrigin={verifyOrigin}
                signatureUrl={configuredSignatureUrl}
              />
              {isOnlinePaid && (
                <>
                  <div className={styles.cutLine}>
                    <Scissors size={14} aria-hidden="true" />
                    <span>Cut along this line — Center Copy below</span>
                  </div>
                  <PrintableSlipCard
                    copyLabel="Center Copy (Copy 2)"
                    booking={activeBooking}
                    profile={profile}
                    maskedMobile={maskedMobile}
                    verifyOrigin={verifyOrigin}
                    signatureUrl={configuredSignatureUrl}
                  />
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
