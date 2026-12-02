"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import {
  BadgeCheck,
  Building2,
  Calendar,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  FileText,
  Home,
  Info,
  Mail,
  MapPin,
  Moon,
  ShieldCheck,
  Stethoscope,
  Sun,
  Target,
  UserCheck,
  Zap,
} from "lucide-react";
import styles from "./doctor-schedule.module.css";
import { PatientRegistrationStep } from "../../../../../features/appointments/patient-registration-step";

export interface ScheduleCenterCard {
  centerRef: string;
  centerSlug: string;
  centerName: string;
  address: string;
  pinCode: string;
  hasWorkingSchedule: boolean;
  consultationFeeMinor: string | null;
}

export interface ScheduleSlotItem {
  startAt: string;
  endAt: string;
  startLocal: string;
  endLocal: string;
  bookable: boolean;
}

export interface TimeChoiceItem {
  centerRef: string;
  centerSlug: string;
  centerName: string;
  address: string;
  pinCode: string;
  timeZone: string;
  startAt: string;
  endAt: string;
  consultationFeeMinor: string | null;
  consultationFeeVersion: number | null;
  bookable: boolean;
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

export function DoctorScheduleClient({
  doctorRef,
  doctorName,
  specialties,
  qualifications,
  experienceYears,
  bio,
  todayStr,
  selectedDate,
  mode,
  selectedTime,
  centerRef,
  selectedCenterName,
  selectedCenterAddress,
  selectedSlotStartAt,
  selectedSlotLabel,
  centers,
  slots,
  timeZone,
  timeChoices,
  validReschedule,
  rescheduleRef,
  rescheduleVersion,
  approvedFeeMinor,
  contributionMinor,
  contributionText,
  payableMinor,
  patientHref,
  hasActiveSelection,
  activeCenterRef = "",
  activeEndAt = "",
  activeFeeMinor = "",
  activeFeeVersion = 0,
  children,
}: {
  doctorRef: string;
  doctorName: string;
  specialties: string[];
  qualifications: string[];
  experienceYears: number;
  bio: string;
  todayStr: string;
  selectedDate: string;
  mode: "center" | "time";
  selectedTime: string;
  centerRef: string;
  selectedCenterName: string;
  selectedCenterAddress: string;
  selectedSlotStartAt: string;
  selectedSlotLabel: string;
  centers: ScheduleCenterCard[];
  slots: ScheduleSlotItem[];
  timeZone: string;
  timeChoices: TimeChoiceItem[];
  validReschedule: boolean;
  rescheduleRef: string;
  rescheduleVersion: number;
  approvedFeeMinor: number | null;
  contributionMinor: number;
  contributionText: string;
  payableMinor: number | null;
  patientHref: string;
  hasActiveSelection: boolean;
  activeCenterRef?: string;
  activeEndAt?: string;
  activeFeeMinor?: string;
  activeFeeVersion?: number;
  children: ReactNode;
}) {
  const router = useRouter();
  const [step, setStep] = useState<"slot" | "patient">("slot");

  const [calMonth, setCalMonth] = useState(() => {
    const [y, m] = (selectedDate || todayStr).split("-").map(Number);
    return { year: y, month: m - 1 };
  });

  const buildHref = (overrides: {
    date?: string;
    mode?: "center" | "time";
    centerRef?: string;
    centerSlug?: string;
    time?: string;
    slot?: string;
    choice?: string;
  }) => {
    const p = new URLSearchParams();
    p.set("date", overrides.date ?? selectedDate);
    p.set("mode", overrides.mode ?? mode);
    const nextCenterRef = overrides.centerRef !== undefined ? overrides.centerRef : centerRef;
    if (nextCenterRef) p.set("centerRef", nextCenterRef);
    if (overrides.centerSlug) p.set("center", overrides.centerSlug);
    const nextTime = overrides.time !== undefined ? overrides.time : selectedTime;
    if (nextTime) p.set("time", nextTime);
    if (overrides.slot) p.set("slot", overrides.slot);
    if (overrides.choice) p.set("choice", overrides.choice);
    if (validReschedule) {
      p.set("reschedule", rescheduleRef);
      p.set("version", String(rescheduleVersion));
    }
    return `/health-network/doctors/${encodeURIComponent(doctorRef)}/schedule?${p.toString()}`;
  };

  // Build monthly calendar cells
  const calendarDays = useMemo(() => {
    const firstDay = new Date(Date.UTC(calMonth.year, calMonth.month, 1));
    const startWeekday = firstDay.getUTCDay();
    const daysInMonth = new Date(Date.UTC(calMonth.year, calMonth.month + 1, 0)).getUTCDate();

    const [ty, tm, td] = todayStr.split("-").map(Number);
    const todayMs = Date.UTC(ty, tm - 1, td);
    const maxMs = todayMs + 30 * 24 * 60 * 60 * 1000;

    const cells: Array<{
      key: string;
      dayNum: number | null;
      iso: string;
      isAvailable: boolean;
      isSelected: boolean;
    }> = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push({ key: `pad-${i}`, dayNum: null, iso: "", isAvailable: false, isSelected: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(calMonth.month + 1).padStart(2, "0");
      const dd = String(d).padStart(2, "0");
      const iso = `${calMonth.year}-${mm}-${dd}`;
      const ms = Date.UTC(calMonth.year, calMonth.month, d);
      const isAvailable = ms >= todayMs && ms <= maxMs;
      cells.push({
        key: iso,
        dayNum: d,
        iso,
        isAvailable,
        isSelected: iso === selectedDate,
      });
    }
    return cells;
  }, [calMonth, todayStr, selectedDate]);

  const monthLabel = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(calMonth.year, calMonth.month, 1)));

  const shiftMonth = (delta: number) => {
    setCalMonth((prev) => {
      const d = new Date(Date.UTC(prev.year, prev.month + delta, 1));
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
    });
  };

  const slotGroups = useMemo(() => {
    const groups = [
      { key: "morning", title: "Morning (09:00 AM – 12:00 PM)", from: 0, to: 12, icon: "sun" as const },
      { key: "afternoon", title: "Afternoon (12:00 PM – 04:00 PM)", from: 12, to: 16, icon: "sun" as const },
      { key: "evening", title: "Evening (04:00 PM – 08:00 PM)", from: 16, to: 24, icon: "moon" as const },
    ];
    return groups
      .map((g) => ({
        ...g,
        items: slots.filter((s) => {
          const hr = Number(s.startLocal.slice(0, 2));
          return hr >= g.from && hr < g.to;
        }),
      }))
      .filter((g) => g.items.length > 0);
  }, [slots]);

  const primarySpecialty = specialties[0] ?? "Verified Specialist";

  if (step === "patient" && hasActiveSelection && !validReschedule) {
    return (
      <PatientRegistrationStep
        doctorRef={doctorRef}
        doctorName={doctorName}
        primarySpecialty={primarySpecialty}
        qualifications={qualifications.join(", ")}
        experienceYears={experienceYears ?? null}
        centerRef={activeCenterRef || centerRef}
        centerName={selectedCenterName}
        centerAddress={selectedCenterAddress}
        startAt={selectedSlotStartAt}
        endAt={activeEndAt}
        timeZone={timeZone}
        selectedDate={selectedDate}
        selectedSlotLabel={selectedSlotLabel}
        feeMinor={activeFeeMinor}
        feeVersion={activeFeeVersion}
        approvedFeeMinor={approvedFeeMinor}
        contributionMinor={contributionMinor}
        contributionText={contributionText}
        payableMinor={payableMinor}
        patientHref={patientHref}
        onBackToSlots={() => setStep("slot")}
      />
    );
  }

  return (
    <div className={styles.wrap}>
      {/* 1. Top Breadcrumb & 4-Step Progress Stepper */}
      <div className={styles.breadcrumbBar}>
        <nav className={styles.breadcrumbLeft} aria-label="Breadcrumb">
          <Link href="/" className={styles.crumbLink}>
            <Home size={14} className={styles.icoGreen} aria-hidden="true" />
            <span>Home</span>
          </Link>
          <span className={styles.crumbSep}>&gt;</span>
          <Link href="/healthcare" className={styles.crumbLink}>
            Healthcare Assistance
          </Link>
          <span className={styles.crumbSep}>&gt;</span>
          <Link href="/health-network?tab=doctors" className={styles.crumbLink}>
            Doctor Consultation
          </Link>
          <span className={styles.crumbSep}>&gt;</span>
          <span className={styles.crumbCurrent}>Book Appointment</span>
        </nav>

        <span className={styles.routeBadge}>
          Doctor Appointment – Date &amp; Time Slot Selection
        </span>
      </div>

      {/* 4-Step Horizontal Stepper Bar */}
      <ol className={styles.stepperCard} aria-label="Appointment progress">
        <li className={styles.stepDone}>
          <span className={styles.stepCircleGold}>1</span>
          <span>Select Doctor &amp; Center</span>
        </li>
        <span className={styles.stepLineGreen} aria-hidden="true" />
        <li className={styles.stepActive} aria-current="step">
          <span className={styles.stepCircleGreen}>2</span>
          <span>Choose Date &amp; Time</span>
        </li>
        <span className={styles.stepLineGray} aria-hidden="true" />
        <li className={hasActiveSelection ? styles.stepActive : styles.stepUpcoming}>
          <span className={hasActiveSelection ? styles.stepCircleGreen : styles.stepCircleGray}>3</span>
          <span>Confirm &amp; Payment</span>
        </li>
        <span className={styles.stepLineGray} aria-hidden="true" />
        <li className={styles.stepUpcoming}>
          <span className={styles.stepCircleIcon}>
            <CalendarCheck size={14} aria-hidden="true" />
          </span>
          <span>Appointment Successful</span>
        </li>
      </ol>

      {validReschedule && (
        <div className={styles.rescheduleBanner} role="status">
          You are choosing a new time for an existing appointment. Your original time is retained until the change is confirmed.
        </div>
      )}

      {/* 2. Main 3-Column Booking Workspace (3 / 5 / 4) */}
      <div className={styles.threeCol}>
        {/* Left Column (3 cols): Doctor Summary, Specialization & About */}
        <aside className={styles.leftCol} aria-label="Doctor information">
          <div className={styles.doctorMiniCard}>
            <div className={styles.docTopRow}>
              <div className={styles.docAvatar} aria-hidden="true">
                {initials(doctorName)}
              </div>
              <div className={styles.docMeta}>
                <div className={styles.docNameLine}>
                  <h2>{doctorName}</h2>
                  <BadgeCheck size={16} className={styles.verifiedBlue} aria-hidden="true" />
                </div>
                <p className={styles.docSpec}>{primarySpecialty}</p>
              </div>
            </div>

            <div className={styles.docFacts}>
              {qualifications.length > 0 && (
                <p>
                  <Stethoscope size={13} className={styles.icoGreen} aria-hidden="true" />
                  <span>{qualifications.join(", ")}</span>
                </p>
              )}
              {Number.isSafeInteger(experienceYears) && experienceYears >= 0 && (
                <p>
                  <ShieldCheck size={13} className={styles.icoGreen} aria-hidden="true" />
                  <span>
                    Experience: {experienceYears}+ {experienceYears === 1 ? "Year" : "Years"}
                  </span>
                </p>
              )}
            </div>

            <Link
              href={"/health-network/doctors/" + encodeURIComponent(doctorRef)}
              className={styles.backProfileLink}
            >
              View full doctor profile
            </Link>
          </div>

          <div className={styles.sideInfoCard}>
            <div className={styles.sideCardHead}>
              <Target size={14} aria-hidden="true" />
              <span>Specialization</span>
            </div>
            <ul className={styles.specList}>
              {(specialties.length > 0 ? specialties : ["General Consultation"]).map((s) => (
                <li key={s}>
                  <span className={styles.greenCheckDot} aria-hidden="true">
                    <Check size={10} strokeWidth={3} />
                  </span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.sideInfoCard}>
            <div className={styles.sideCardHead}>
              <UserCheck size={14} aria-hidden="true" />
              <span>About Doctor</span>
            </div>
            <p className={styles.aboutText}>
              {bio || `${doctorName} is a verified ${primarySpecialty} available for in-person consultations.`}
            </p>
          </div>
        </aside>

        {/* Center Column (5 cols): Select Center, Date & Time */}
        <section className={styles.centerPanel} aria-label="Select Center, Date and Time">
          <div className={styles.panelHead}>
            <span className={styles.panelHeadTitle}>
              <CalendarCheck size={17} aria-hidden="true" />
              <span>Book Appointment – Select Center, Date &amp; Time</span>
            </span>

            <div className={styles.modeToggle}>
              <Link
                href={buildHref({ mode: "center", time: "" })}
                className={mode === "center" ? styles.modeBtnActive : styles.modeBtn}
              >
                By Center
              </Link>
              <Link
                href={buildHref({ mode: "time", time: selectedTime || "09:00" })}
                className={mode === "time" ? styles.modeBtnActive : styles.modeBtn}
              >
                By Time
              </Link>
            </div>
          </div>

          <div className={styles.centerPanelBody}>
            {/* Step 1: Select Center */}
            <div className={styles.stepBlock}>
              <div className={styles.stepLabelRow}>
                <span className={styles.numCircle}>1</span>
                <h3>Select Center (Doctor&apos;s Consultation Locations)</h3>
              </div>

              {centers.length === 0 ? (
                <p className={styles.emptyNote}>
                  No consultation centers confirmed for this date. Try another date on the calendar.
                </p>
              ) : (
                <div className={styles.centersRow}>
                  {centers.map((c) => {
                    const isSelected = c.centerRef === centerRef;
                    return (
                      <Link
                        key={c.centerRef}
                        href={buildHref({
                          mode: "center",
                          centerRef: c.centerRef,
                          centerSlug: c.centerSlug,
                          slot: "",
                        })}
                        className={isSelected ? styles.centerBoxActive : styles.centerBox}
                      >
                        <span className={isSelected ? styles.radioChecked : styles.radioEmpty} aria-hidden="true">
                          {isSelected && <Check size={11} strokeWidth={3} />}
                        </span>
                        <div className={styles.centerBoxThumb} aria-hidden="true">
                          <Building2 size={18} />
                        </div>
                        <div className={styles.centerBoxMeta}>
                          <strong>{c.centerName}</strong>
                          <span>
                            <MapPin size={11} className={styles.icoGreen} aria-hidden="true" />
                            <span>{c.pinCode}</span>
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Step 2 & Step 3 Split Row */}
            <div className={styles.dateSlotSplit}>
              {/* Step 2: Calendar */}
              <div>
                <div className={styles.stepLabelRow}>
                  <span className={styles.numCircle}>2</span>
                  <h3>Select Appointment Date</h3>
                </div>

                <div className={styles.calendarBox}>
                  <div className={styles.calHeader}>
                    <button
                      type="button"
                      className={styles.calNavBtn}
                      aria-label="Previous month"
                      onClick={() => shiftMonth(-1)}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span>{monthLabel}</span>
                    <button
                      type="button"
                      className={styles.calNavBtn}
                      aria-label="Next month"
                      onClick={() => shiftMonth(1)}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>

                  <div className={styles.calWeekdays}>
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                      <span key={d}>{d}</span>
                    ))}
                  </div>

                  <div className={styles.calGrid}>
                    {calendarDays.map((cell) => {
                      if (!cell.dayNum) {
                        return <span key={cell.key} className={styles.calPad} />;
                      }
                      if (!cell.isAvailable) {
                        return (
                          <span key={cell.key} className={styles.calDisabled}>
                            {cell.dayNum}
                          </span>
                        );
                      }
                      return (
                        <button
                          key={cell.key}
                          type="button"
                          className={cell.isSelected ? styles.calSelected : styles.calAvailable}
                          onClick={() =>
                            router.push(buildHref({ date: cell.iso, slot: "" }))
                          }
                        >
                          {cell.dayNum}
                        </button>
                      );
                    })}
                  </div>

                  <div className={styles.calLegend}>
                    <span>
                      <i className={styles.legSelected} /> Selected Date
                    </span>
                    <span>
                      <i className={styles.legAvail} /> Available
                    </span>
                    <span>
                      <i className={styles.legUnavail} /> Not Available
                    </span>
                  </div>
                </div>
              </div>

              {/* Step 3: Time Slots */}
              <div>
                <div className={styles.stepLabelRow}>
                  <span className={styles.numCircle}>3</span>
                  <div>
                    <h3>Select Time Slot</h3>
                    <small className={styles.dateSub}>
                      ({formatDisplayDate(selectedDate)})
                    </small>
                  </div>
                </div>

                {mode === "time" ? (
                  <div className={styles.timeFirstBox}>
                    <form method="get" className={styles.timeFirstForm}>
                      <input type="hidden" name="date" value={selectedDate} />
                      <input type="hidden" name="mode" value="time" />
                      {validReschedule && (
                        <>
                          <input type="hidden" name="reschedule" value={rescheduleRef} />
                          <input type="hidden" name="version" value={rescheduleVersion} />
                        </>
                      )}
                      <label htmlFor="tf-time">Local starting time</label>
                      <div className={styles.timeFirstRow}>
                        <input
                          id="tf-time"
                          type="time"
                          name="time"
                          defaultValue={selectedTime || "09:00"}
                          step={300}
                        />
                        <button type="submit" className={styles.timeGoBtn}>
                          Find Centers
                        </button>
                      </div>
                    </form>

                    {timeChoices.length === 0 ? (
                      <p className={styles.emptyNote}>
                        No verified centers available at {selectedTime || "this time"}.
                      </p>
                    ) : (
                      <div className={styles.timeChoicesList}>
                        {timeChoices.map((tc) => (
                          <Link
                            key={tc.centerRef + tc.startAt}
                            href={buildHref({
                              mode: "time",
                              time: selectedTime,
                              slot: tc.startAt,
                              choice: tc.centerRef,
                            })}
                            className={
                              selectedSlotStartAt === tc.startAt && centerRef === tc.centerRef
                                ? styles.slotPillActive
                                : styles.slotPill
                            }
                          >
                            <span>{tc.centerName}</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ) : !centerRef ? (
                  <p className={styles.emptyNote}>
                    Select a center above to view live consultation slots for {formatDisplayDate(selectedDate)}.
                  </p>
                ) : slotGroups.length === 0 ? (
                  <p className={styles.emptyNote}>
                    No scheduled consultation window is confirmed for this date ({timeZone || "local time"}).
                  </p>
                ) : (
                  <div className={styles.slotGroups}>
                    {slotGroups.map((g) => (
                      <div key={g.key} className={styles.slotGroup}>
                        <div className={styles.slotGroupHead}>
                          {g.icon === "moon" ? (
                            <Moon size={14} className={styles.icoGreen} aria-hidden="true" />
                          ) : (
                            <Sun size={14} className={styles.icoAmber} aria-hidden="true" />
                          )}
                          <span>{g.title}</span>
                        </div>
                        <div className={styles.slotGrid}>
                          {g.items.map((slot) => {
                            const active = selectedSlotStartAt === slot.startAt;
                            if (!slot.bookable) {
                              return (
                                <span key={slot.startAt} className={styles.slotDisabled}>
                                  {slot.startLocal}
                                </span>
                              );
                            }
                            return (
                              <Link
                                key={slot.startAt}
                                href={buildHref({ slot: slot.startAt }) + "#booking-summary"}
                                className={active ? styles.slotPillActive : styles.slotPill}
                              >
                                <span>{slot.startLocal}</span>
                                {active && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Policy Note */}
            <div className={styles.policyNote}>
              <Info size={15} className={styles.icoAmber} aria-hidden="true" />
              <span>
                <strong>Note:</strong> Consultation fee and contribution are as per CareGanga Foundation policy. Available times are advisory until reservation is confirmed.
              </span>
            </div>
          </div>
        </section>

        {/* Right Column (4 cols): Appointment Summary */}
        <aside id="booking-summary" className={styles.rightPanel} aria-label="Appointment Summary">
          <div className={styles.panelHead}>
            <span className={styles.panelHeadTitle}>
              <FileText size={17} aria-hidden="true" />
              <span>Appointment Summary</span>
            </span>
          </div>

          <div className={styles.rightPanelBody}>
            <div className={styles.summaryDocRow}>
              <div className={styles.docAvatar} aria-hidden="true">
                {initials(doctorName)}
              </div>
              <div className={styles.summaryDocMeta}>
                <strong>{doctorName}</strong>
                <span>{primarySpecialty}</span>
              </div>
            </div>

            <div className={styles.summaryRecap}>
              <div className={styles.recapRow}>
                <span className={styles.centerBadge}>Center</span>
                <div className={styles.recapVal}>
                  <strong>{selectedCenterName || "Select a center"}</strong>
                  {selectedCenterAddress && <small>{selectedCenterAddress}</small>}
                </div>
              </div>

              <div className={styles.recapRow}>
                <span className={styles.recapLabel}>
                  <Calendar size={14} className={styles.icoGreen} aria-hidden="true" />
                  <span>Appointment Date</span>
                </span>
                <strong className={styles.recapRight}>
                  {selectedDate ? formatDisplayDate(selectedDate) : "Choose date"}
                </strong>
              </div>

              <div className={styles.recapRow}>
                <span className={styles.recapLabel}>
                  <Clock size={14} className={styles.icoGreen} aria-hidden="true" />
                  <span>Time Slot</span>
                </span>
                <strong className={styles.recapRight}>
                  {selectedSlotLabel || "Select a slot"}
                </strong>
              </div>
            </div>

            {/* Consultation Fee & Contribution Box */}
            <div className={styles.feeBox}>
              <div className={styles.feeBoxHead}>
                <Coins size={15} className={styles.icoAmber} aria-hidden="true" />
                <span>Consultation Fee &amp; Contribution</span>
              </div>

              <div className={styles.feeRow}>
                <span>Consultation Fee (Actual)</span>
                <strong>
                  {approvedFeeMinor !== null ? formatINR(approvedFeeMinor) : "Select center"}
                </strong>
              </div>
              <div className={styles.feeRow}>
                <span>CareGanga Contribution</span>
                <strong className={styles.feeGreen}>
                  {contributionMinor > 0 ? `- ${formatINR(contributionMinor)}` : contributionText}
                </strong>
              </div>
              <div className={styles.feeTotalRow}>
                <span>Your Payable Amount</span>
                <strong>
                  {payableMinor !== null ? formatINR(payableMinor) : "—"}
                </strong>
              </div>
            </div>

            {/* Existing Live Hold / Confirm / Reschedule Action */}
            <div className={styles.actionSlot}>
              {hasActiveSelection && !validReschedule && (
                <button
                  type="button"
                  className="primary"
                  style={{
                    width: "100%",
                    height: 40,
                    minHeight: 40,
                    borderRadius: 10,
                    background: "linear-gradient(90deg, #0B6E31 0%, #085425 100%)",
                    color: "#FFFFFF",
                    fontWeight: 800,
                    fontSize: "0.85rem",
                    border: "none",
                    cursor: "pointer",
                    marginBottom: 8,
                  }}
                  onClick={() => setStep("patient")}
                >
                  Proceed to Patient Details &amp; Registration →
                </button>
              )}
              {children}
              {!hasActiveSelection && (
                <p className={styles.signInHint}>
                  <Link href={patientHref}>Sign in or register as a patient</Link> before reserving. Availability may change until the reservation is accepted.
                </p>
              )}
            </div>

            {/* Bottom 3 Trust Badges */}
            <div className={styles.trustRow}>
              <div className={styles.trustItem}>
                <ShieldCheck size={16} className={styles.icoGreen} aria-hidden="true" />
                <span>Verified Booking</span>
              </div>
              <div className={styles.trustItem}>
                <Zap size={16} className={styles.icoGreen} aria-hidden="true" />
                <span>Instant Confirmation</span>
              </div>
              <div className={styles.trustItem}>
                <Mail size={16} className={styles.icoGreen} aria-hidden="true" />
                <span>Reminder (SMS/Email)</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
