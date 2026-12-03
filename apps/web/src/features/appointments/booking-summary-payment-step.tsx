"use client";

import Link from "next/link";
import { useState } from "react";
import { HistoryNavButtons } from "../health-network/history-nav-buttons";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BadgeCheck,
  Banknote,
  Building2,
  Calendar,
  CalendarCheck,
  Check,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Droplet,
  FileText,
  Headphones,
  Home,
  Info,
  Landmark,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  User,
  Wallet,
  Zap,
} from "lucide-react";
import { ConsultationContribution } from "../healthcare-assistance/consultation-contribution";
import { OnlinePaymentProcessingStep } from "./online-payment-processing-step";
import styles from "./booking-summary-payment-step.module.css";

export interface BookingSummaryPaymentProps {
  doctorName: string;
  primarySpecialty: string;
  qualifications: string;
  experienceYears: number | null;
  centerName: string;
  centerAddress: string;
  selectedDate: string;
  selectedSlotLabel: string;
  approvedFeeMinor: number | null;
  contributionMinor: number;
  contributionText: string;
  payableMinor: number | null;
  patientName: string;
  maskedMobile: string | null;
  dob: string;
  bloodGroup: string;
  profileStatus: string;
  reasonForVisit: string;
  holdRef: string;
  holdExpiresAt: string;
  confirmed: {
    bookingRef: string;
    bookingId: string;
  } | null;
  busy: boolean;
  uncertain: boolean;
  statusMsg: string;
  errorMsg: string;
  onConfirm: () => void;
  onCheckOriginal: () => void;
  onBackToDetails: () => void;
}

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

function calculateAgeLabel(dob: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return "Not specified";
  const [y, m, d] = dob.split("-").map(Number);
  const now = new Date();
  let age = now.getUTCFullYear() - y;
  const monthDiff = now.getUTCMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < d)) {
    age -= 1;
  }
  return age >= 0 && age < 130 ? `${age} Years` : "Not specified";
}

export function BookingSummaryPaymentStep(p: BookingSummaryPaymentProps) {
  const [paymentChoice, setPaymentChoice] = useState<"ONLINE" | "PAY_AT_CENTER">(
    "PAY_AT_CENTER"
  );
  const [copied, setCopied] = useState(false);

  const displayBookingId = p.confirmed?.bookingId || p.holdRef;
  const payableLabel =
    p.payableMinor !== null ? formatINR(p.payableMinor) : "—";

  if (p.confirmed && paymentChoice === "ONLINE") {
    return (
      <OnlinePaymentProcessingStep
        bookingRef={p.confirmed.bookingRef}
        bookingId={p.confirmed.bookingId}
        doctorName={p.doctorName}
        primarySpecialty={p.primarySpecialty}
        qualifications={p.qualifications}
        centerName={p.centerName}
        centerAddress={p.centerAddress}
        selectedDate={p.selectedDate}
        selectedSlotLabel={p.selectedSlotLabel}
        approvedFeeMinor={p.approvedFeeMinor}
        contributionMinor={p.contributionMinor}
        contributionText={p.contributionText}
        payableMinor={p.payableMinor}
      />
    );
  }

  function copyReference() {
    if (!displayBookingId || typeof navigator === "undefined" || !navigator.clipboard)
      return;
    void navigator.clipboard.writeText(displayBookingId).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }

  return (
    <div className={styles.workspace}>
      {/* 1. Top Breadcrumb Bar */}
      <div className={styles.breadcrumbBar}>
        <nav aria-label="Breadcrumb" className={styles.breadcrumbNav}>
          <HistoryNavButtons
            fallbackBackHref="/health-network?tab=doctors"
            onBack={p.onBackToDetails}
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
          <Link href="/health-network?tab=doctors" className={styles.breadcrumbLink}>
            Doctor Consultation
          </Link>
          <span>&gt;</span>
          <span className={styles.breadcrumbCurrent}>Book Appointment</span>
        </nav>

        <span className={styles.breadcrumbPill}>
          <CalendarCheck size={14} aria-hidden="true" />
          <span>Booking Summary &amp; Payment Selection</span>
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
          <span className={styles.stepCircleDone} aria-hidden="true">
            <Check size={14} />
          </span>
          <span className={styles.stepLabelDone}>
            Patient Details &amp; Registration
          </span>
        </div>

        <div className={styles.stepLineDone} aria-hidden="true" />

        <div className={styles.stepItem}>
          <span
            className={
              p.confirmed ? styles.stepCircleDone : styles.stepCircleActive
            }
            aria-current={p.confirmed ? undefined : "step"}
          >
            {p.confirmed ? <Check size={14} /> : "4"}
          </span>
          <span
            className={
              p.confirmed ? styles.stepLabelDone : styles.stepLabelActive
            }
          >
            Confirm &amp; Payment
          </span>
        </div>
      </div>

      {/* 2. Main 3-Column Booking Summary & Payment Workspace */}
      <div className={styles.grid3}>
        {/* Left Column: Doctor & Consultation Details + Fee Card */}
        <div className={styles.colStack}>
          <aside className={styles.card} aria-label="Doctor and Consultation Details">
            <div className={styles.cardHead}>
              <h2 className={styles.cardHeadTitle}>
                <Stethoscope size={16} aria-hidden="true" />
                <span>Doctor &amp; Consultation Details</span>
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

              <div className={styles.creamBox}>
                <div className={styles.creamBoxHead}>
                  <CalendarCheck
                    size={15}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>Appointment Details</span>
                </div>

                <div className={styles.metaRow}>
                  <span className={styles.metaLabel}>
                    <Calendar
                      size={13}
                      className={styles.icoGreen}
                      aria-hidden="true"
                    />
                    <span>Appointment Date</span>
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
                    <span>Appointment Time</span>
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
                    <span className={styles.selectedCenterPill}>
                      <Zap size={10} aria-hidden="true" />
                      <span>Selected Center</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Consultation Fee & Contribution Card */}
          <div className={styles.creamBox}>
            <div className={styles.creamBoxHead}>
              <Coins size={15} className={styles.icoAmber} aria-hidden="true" />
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
              <strong>{payableLabel}</strong>
            </div>
          </div>
        </div>

        {/* Center Column: Booking Summary & Patient Details (Registered) */}
        <div className={styles.colStack}>
          <section className={styles.card} aria-label="Booking Summary">
            <div className={styles.cardHead}>
              <h2 className={styles.cardHeadTitle}>
                <FileText size={16} aria-hidden="true" />
                <span>Booking Summary</span>
              </h2>
            </div>

            <div className={styles.cardBody}>
              <div className={styles.kvTable}>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>
                    {p.confirmed ? "Booking ID" : "Reservation Reference"}
                  </span>
                  <span className={styles.kvValWrap}>
                    <span>{displayBookingId}</span>
                    <button
                      type="button"
                      className={styles.copyBtn}
                      onClick={copyReference}
                      title="Copy reference"
                      aria-label="Copy booking reference"
                    >
                      {copied ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </span>
                </div>

                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Patient Name</span>
                  <span className={styles.kvValWrap}>{p.patientName}</span>
                </div>

                {p.maskedMobile && (
                  <div className={styles.kvRow}>
                    <span className={styles.kvKey}>Mobile Number</span>
                    <span className={styles.kvValWrap}>{p.maskedMobile}</span>
                  </div>
                )}

                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Booking Type</span>
                  <span className={styles.kvValWrap}>
                    Doctor Consultation (OPD)
                  </span>
                </div>
              </div>

              <div className={styles.creamBox}>
                <div className={styles.feeRow}>
                  <span>Consultation Fee (Actual)</span>
                  <strong>
                    {p.approvedFeeMinor !== null
                      ? formatINR(p.approvedFeeMinor)
                      : "—"}
                  </strong>
                </div>
                <div className={styles.feeRow}>
                  <span>CareGanga Foundation Contribution</span>
                  <strong className={styles.feeGreen}>
                    {p.contributionMinor > 0
                      ? `- ${formatINR(p.contributionMinor)}`
                      : p.contributionText}
                  </strong>
                </div>
                <div className={styles.feeTotalRow}>
                  <span>Total Payable Amount</span>
                  <strong>{payableLabel}</strong>
                </div>
              </div>
            </div>
          </section>

          <section
            className={styles.card}
            aria-label="Patient Details Registered"
          >
            <div className={styles.cardHead}>
              <h2 className={styles.cardHeadTitle}>
                <User size={16} aria-hidden="true" />
                <span>Patient Details (Registered)</span>
              </h2>
            </div>

            <div className={styles.cardBody}>
              <div className={styles.tileGrid3}>
                <div className={styles.miniTile}>
                  <User
                    size={16}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <div className={styles.miniTileText}>
                    <span>Profile Status</span>
                    <strong>{p.profileStatus || "Verified"}</strong>
                  </div>
                </div>

                <div className={styles.miniTile}>
                  <Calendar
                    size={16}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <div className={styles.miniTileText}>
                    <span>Age</span>
                    <strong>{calculateAgeLabel(p.dob)}</strong>
                  </div>
                </div>

                <div className={styles.miniTile}>
                  <Droplet
                    size={16}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <div className={styles.miniTileText}>
                    <span>Blood Group</span>
                    <strong>{p.bloodGroup || "Not specified"}</strong>
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gap: 6 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: "0.8rem",
                    fontWeight: 700,
                    color: "#0f172a",
                  }}
                >
                  <FileText
                    size={14}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>Visit Reason / Symptoms</span>
                </div>
                <div className={styles.reasonBox}>
                  {p.reasonForVisit.trim() || "General Consultation"}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Select Payment Method */}
        <aside className={styles.card} aria-label="Select Payment Method">
          <div className={styles.cardHead}>
            <h2 className={styles.cardHeadTitle}>
              <Wallet size={16} aria-hidden="true" />
              <span>Select Payment Method</span>
            </h2>
          </div>

          <div className={styles.cardBody}>
            {!p.confirmed && (
              <>
                <div className={styles.modeGrid2}>
                  <button
                    type="button"
                    className={`${styles.modeCard} ${
                      paymentChoice === "ONLINE" ? styles.modeCardActive : ""
                    }`}
                    onClick={() => setPaymentChoice("ONLINE")}
                    disabled={p.busy}
                  >
                    {paymentChoice === "ONLINE" ? (
                      <span className={styles.modeCheck} aria-hidden="true">
                        <Check size={10} />
                      </span>
                    ) : (
                      <span
                        className={styles.modeRadioEmpty}
                        aria-hidden="true"
                      />
                    )}
                    <CreditCard
                      size={18}
                      className={styles.icoGreen}
                      aria-hidden="true"
                    />
                    <span className={styles.modeTitle}>Online Payment</span>
                    <span className={styles.modeSub}>(Pay Now)</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.modeCard} ${
                      paymentChoice === "PAY_AT_CENTER"
                        ? styles.modeCardActive
                        : ""
                    }`}
                    onClick={() => setPaymentChoice("PAY_AT_CENTER")}
                    disabled={p.busy}
                  >
                    {paymentChoice === "PAY_AT_CENTER" ? (
                      <span className={styles.modeCheck} aria-hidden="true">
                        <Check size={10} />
                      </span>
                    ) : (
                      <span
                        className={styles.modeRadioEmpty}
                        aria-hidden="true"
                      />
                    )}
                    <Banknote
                      size={18}
                      className={styles.icoGreen}
                      aria-hidden="true"
                    />
                    <span className={styles.modeTitle}>Cash Payment</span>
                    <span className={styles.modeSub}>(Pay at Center)</span>
                  </button>
                </div>

                {paymentChoice === "ONLINE" && (
                  <div className={styles.payPanel}>
                    <div className={styles.payPanelHead}>
                      <ShieldCheck
                        size={15}
                        className={styles.icoGreen}
                        aria-hidden="true"
                      />
                      <span>Pay Online – Quick, Safe &amp; Secure</span>
                    </div>

                    <div className={styles.methodIconsGrid}>
                      <div className={styles.methodChip}>
                        <Smartphone
                          size={15}
                          className={styles.icoGreen}
                          aria-hidden="true"
                        />
                        <span>UPI</span>
                      </div>
                      <div className={styles.methodChip}>
                        <CreditCard
                          size={15}
                          className={styles.icoBlue}
                          aria-hidden="true"
                        />
                        <span>Credit Card</span>
                      </div>
                      <div className={styles.methodChip}>
                        <CreditCard
                          size={15}
                          className={styles.icoGreen}
                          aria-hidden="true"
                        />
                        <span>Debit Card</span>
                      </div>
                      <div className={styles.methodChip}>
                        <Landmark
                          size={15}
                          className={styles.icoBlue}
                          aria-hidden="true"
                        />
                        <span>Net Banking</span>
                      </div>
                      <div className={styles.methodChip}>
                        <Wallet
                          size={15}
                          className={styles.icoAmber}
                          aria-hidden="true"
                        />
                        <span>Wallet</span>
                      </div>
                    </div>

                    <div className={styles.yellowNote}>
                      <Zap
                        size={14}
                        className={styles.icoAmber}
                        aria-hidden="true"
                      />
                      <span>
                        Confirm booking first to launch verified center checkout
                        (when enabled for this center).
                      </span>
                    </div>
                  </div>
                )}

                <div className={styles.payPanel}>
                  <div className={styles.payPanelHead}>
                    <Banknote
                      size={15}
                      className={styles.icoGreen}
                      aria-hidden="true"
                    />
                    <span>Pay at Center (Cash)</span>
                  </div>
                  <ul className={styles.cashList}>
                    <li>
                      <Check
                        size={13}
                        className={styles.icoGreen}
                        aria-hidden="true"
                      />
                      <span>
                        You can pay the consultation fee in cash at the center.
                      </span>
                    </li>
                    <li>
                      <Check
                        size={13}
                        className={styles.icoGreen}
                        aria-hidden="true"
                      />
                      <span>
                        Your appointment will be reserved and confirmed.
                      </span>
                    </li>
                    <li>
                      <Check
                        size={13}
                        className={styles.icoGreen}
                        aria-hidden="true"
                      />
                      <span>
                        Please reach the center at least 15 minutes before your
                        slot time.
                      </span>
                    </li>
                  </ul>
                </div>

                <div className={styles.statusNotice} role="status">
                  Temporary hold active until{" "}
                  {new Date(p.holdExpiresAt).toLocaleTimeString("en-IN")}.
                </div>
              </>
            )}

            {p.statusMsg && (
              <div className={styles.statusNotice} role="status">
                {p.statusMsg}
              </div>
            )}
            {p.errorMsg && (
              <div className={styles.errorNotice} role="alert">
                {p.errorMsg}
              </div>
            )}

            {p.confirmed ? (
              <div style={{ display: "grid", gap: 10 }}>
                <ConsultationContribution bookingRef={p.confirmed.bookingRef} />
                <Link href="/patients/me" className={styles.primaryCta}>
                  <span>View My Patient Profile &amp; Slip</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            ) : p.uncertain ? (
              <button
                type="button"
                className={styles.primaryCta}
                disabled={p.busy}
                onClick={p.onCheckOriginal}
              >
                {p.busy ? "Checking..." : "Check Original Booking Status"}
              </button>
            ) : (
              <>
                <ConsultationContribution holdRef={p.holdRef} />
                <button
                  type="button"
                  className={styles.primaryCta}
                  disabled={p.busy}
                  onClick={p.onConfirm}
                >
                  <CalendarCheck size={16} aria-hidden="true" />
                  <span>
                    {p.busy
                      ? "Confirming..."
                      : paymentChoice === "ONLINE"
                        ? `Confirm Booking & Pay ${payableLabel} →`
                        : "Confirm In-Person Booking →"}
                  </span>
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={p.busy}
                  onClick={p.onBackToDetails}
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  <span>Edit Patient Details</span>
                </button>
              </>
            )}
          </div>
        </aside>
      </div>

      {/* 3. Bottom Trust, Support & Policy Strip */}
      <div className={styles.bottomStrip}>
        <div className={styles.stripItem}>
          <ShieldCheck
            size={18}
            className={styles.icoGreen}
            aria-hidden="true"
          />
          <div>
            <strong>Safe &amp; Secure Booking</strong>
            <span>Your data is protected.</span>
          </div>
        </div>

        <div className={styles.stripItem}>
          <Zap size={18} className={styles.icoGreen} aria-hidden="true" />
          <div>
            <strong>Instant Confirmation</strong>
            <span>Get booking details on screen &amp; profile.</span>
          </div>
        </div>

        <div className={styles.stripItem}>
          <Headphones
            size={18}
            className={styles.icoGreen}
            aria-hidden="true"
          />
          <div>
            <strong>Need Help?</strong>
            <span>
              Visit{" "}
              <Link href="/contact" style={{ color: "#0B6E31", fontWeight: 700 }}>
                CareGanga Support
              </Link>{" "}
              for assistance.
            </span>
          </div>
        </div>

        <div className={styles.stripPolicyBox}>
          <Info size={16} className={styles.icoAmber} aria-hidden="true" />
          <span>
            <strong>Note:</strong> Consultation fee and CareGanga contribution
            follow active Foundation policy for the selected center and slot.
          </span>
        </div>
      </div>
    </div>
  );
}
