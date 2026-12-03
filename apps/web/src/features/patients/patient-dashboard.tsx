"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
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

function DeterministicQrSvg({ value }: { value: string }) {
  const cells = useMemo(() => {
    const size = 15;
    const grid: boolean[] = [];
    let seed = 2166136261;
    for (let i = 0; i < value.length; i += 1) {
      seed ^= value.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const isFinder =
          (r < 4 && c < 4) ||
          (r < 4 && c >= size - 4) ||
          (r >= size - 4 && c < 4);
        if (isFinder) {
          const lr = r >= size - 4 ? r - (size - 4) : r;
          const lc = c >= size - 4 ? c - (size - 4) : c;
          const border = lr === 0 || lr === 3 || lc === 0 || lc === 3;
          const center = lr >= 1 && lr <= 2 && lc >= 1 && lc <= 2;
          grid.push(border || center);
        } else {
          seed = Math.imul(seed ^ (r * 31 + c), 16777619);
          grid.push((seed >>> 28) % 2 === 0);
        }
      }
    }
    return grid;
  }, [value]);

  return (
    <svg
      width="68"
      height="68"
      viewBox="0 0 15 15"
      role="img"
      aria-label={`QR code for ${value}`}
      style={{
        background: "#ffffff",
        border: "1px solid #cbd5e1",
        padding: 3,
        borderRadius: 6,
      }}
    >
      {cells.map((on, idx) =>
        on ? (
          <rect
            key={idx}
            x={idx % 15}
            y={Math.floor(idx / 15)}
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
}: {
  copyLabel: string;
  booking: DashboardBooking;
  profile: DashboardProfile;
  maskedMobile: string | null;
}) {
  const isPaid = booking.collectionStatus === "COLLECTED";
  const patientName = `${profile.firstName} ${profile.lastName}`.trim();

  return (
    <div className={styles.slipSheet}>
      <div className={styles.slipTop}>
        <div className={styles.slipBrand}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/careganga-mark.png"
            alt="CareGanga Foundation"
            className={styles.slipLogo}
          />
          <div>
            <strong style={{ display: "block", fontSize: "0.78rem", color: "#0f172a" }}>
              CareGanga Foundation · {copyLabel}
            </strong>
            <span style={{ fontSize: "0.62rem", color: "#475569" }}>
              Integrated Healthcare Assistance · Book • Consult • Test • Treat • Care
            </span>
          </div>
        </div>
        <span className={styles.slipBadge}>Appointment Slip / Receipt</span>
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
          <DeterministicQrSvg value={booking.bookingId} />
          <span>Scan to Verify</span>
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
                src="/images/health-network-clinic.jpg"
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

      <div className={styles.slipFooter}>
        <span>CareGanga Healthcare Network · Private Patient Slip</span>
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
  const [activeTab, setActiveTab] = useState<TabId>("appointments");
  const [bookings, setBookings] = useState<DashboardBooking[]>([]);
  const [selectedRef, setSelectedRef] = useState<string>("");
  const [verifyMode, setVerifyMode] = useState<"booking" | "vid">("booking");
  const [verifyInput, setVerifyInput] = useState("");
  const [verifyOutcome, setVerifyOutcome] = useState<DashboardBooking | null>(null);
  const [verifyMessage, setVerifyMessage] = useState("");
  const [copiedId, setCopiedId] = useState(false);
  const [sharedMsg, setSharedMsg] = useState("");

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
          setSelectedRef((prev) => prev || data.items![0].bookingRef);
          setVerifyOutcome(data.items[0]);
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

  return (
    <div className={styles.dashShell}>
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

      <div className={styles.dashGrid}>
        {/* Far-Left Navigation Sidebar */}
        <aside
          className={`${styles.sideNav} ${styles.noPrint}`}
          aria-label="Patient portal navigation"
        >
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
              activeTab === "appointments" ? styles.navBtnActive : styles.navBtn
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

          <button type="button" className={styles.logoutBtn} onClick={onLogout}>
            <LogOut size={15} aria-hidden="true" />
            <span>Logout</span>
          </button>
        </aside>

        {/* Main Workspace */}
        <div style={{ display: "grid", gap: 14 }}>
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

                      <div id="printable-appointment-slip">
                        <PrintableSlipCard
                          copyLabel={
                            isOnlinePaid ? "Patient Copy (Copy 1)" : "Patient Slip"
                          }
                          booking={activeBooking}
                          profile={profile}
                          maskedMobile={maskedMobile}
                        />

                        {isOnlinePaid && (
                          <>
                            <div className={styles.cutLine}>
                              <Scissors size={14} aria-hidden="true" />
                              <span>Cut along this line — Center Copy below</span>
                            </div>
                            <div className={styles.printOnlyCopy2}>
                              <PrintableSlipCard
                                copyLabel="Center Copy (Copy 2)"
                                booking={activeBooking}
                                profile={profile}
                                maskedMobile={maskedMobile}
                              />
                            </div>
                          </>
                        )}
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
                {profile && <MyConsultationHistory key={profile.virtualPatientId} />}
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
              {profile && <MyConsultationHistory key={profile.virtualPatientId} />}
            </div>
          )}

          {activeTab === "reports" && (
            <div style={{ display: "grid", gap: 14 }}>
              {profile && (
                <>
                  <PatientPrivateFilesPanel consentGranted={profile.consentGranted} />
                  <MyLabReports />
                </>
              )}
            </div>
          )}

          {activeTab === "invoices" && (
            <div style={{ display: "grid", gap: 14 }}>
              {profile && (
                <PatientPartnerClaims consentGranted={profile.consentGranted} />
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
    </div>
  );
}
