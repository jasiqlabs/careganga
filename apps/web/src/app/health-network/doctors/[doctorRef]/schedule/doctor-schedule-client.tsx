"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Building2,
  Calendar,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  FileText,
  Home,
  Info,
  MapPin,
  Moon,
  Search,
  Stethoscope,
  Sun,
  Sunrise,
  Zap,
} from "lucide-react";
import styles from "./doctor-schedule.module.css";
import { PatientRegistrationStep } from "../../../../../features/appointments/patient-registration-step";
import { HistoryNavButtons } from "../../../../../features/health-network/history-nav-buttons";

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

export interface AutoAssignedSlotItem {
  centerRef: string;
  centerSlug: string;
  centerName: string;
  centerAddress: string;
  timeZone: string;
  startAt: string;
  endAt: string;
  startLocal: string;
  endLocal: string;
  bookable: boolean;
  consultationFeeMinor: string | null;
  consultationFeeVersion: number | null;
}

export interface DirectoryDoctorItem {
  doctorRef: string;
  doctorName: string;
  specialties: string[];
  qualifications: string[];
  experienceYears: number;
  centerName: string;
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

function addDaysUTC(yyyyMmDd: string, delta: number): string {
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function format12Hour(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  if (!Number.isFinite(h)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${mStr} ${suffix}`;
}

export function DoctorScheduleClient({
  doctorRef,
  doctorName,
  specialties,
  qualifications,
  experienceYears,
  todayStr,
  selectedDate,
  centerRef,
  selectedCenterName,
  selectedCenterAddress,
  selectedSlotStartAt,
  selectedSlotLabel,
  centers,
  slots,
  timeZone,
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
  doctorsList = [],
  autoAssignedSlots = [],
  initialStep = "slot",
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
  doctorsList?: DirectoryDoctorItem[];
  autoAssignedSlots?: AutoAssignedSlotItem[];
  initialStep?: "slot" | "patient";
  children: ReactNode;
}) {
  const router = useRouter();
  const [step, setStep] = useState<"slot" | "patient">(initialStep);

  // Left Column: Find & Select Doctor
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMode, setSearchMode] = useState<"specialization" | "name">(
    "specialization"
  );
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 5;

  // Center Column: 7-Day Horizontal Date Strip anchor + Monthly Calendar Popover
  const [weekStart, setWeekStart] = useState(() =>
    addDaysUTC(selectedDate || todayStr, -2)
  );
  const [calOpen, setCalOpen] = useState(false);
  const [calMonth, setCalMonth] = useState(() => {
    const [y, m] = (selectedDate || todayStr).split("-").map(Number);
    return { year: y, month: m - 1 };
  });
  const calRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!calOpen) return;
    function onDown(e: MouseEvent) {
      if (calRef.current && !calRef.current.contains(e.target as Node)) {
        setCalOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setCalOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [calOpen]);

  const monthTitle = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(calMonth.year, calMonth.month, 1)));

  const monthCells = useMemo(() => {
    const first = new Date(Date.UTC(calMonth.year, calMonth.month, 1));
    const startWeekday = first.getUTCDay();
    const daysInMonth = new Date(
      Date.UTC(calMonth.year, calMonth.month + 1, 0)
    ).getUTCDate();
    const cells: Array<{
      iso: string;
      day: number;
      inMonth: boolean;
      isPast: boolean;
    }> = [];
    for (let i = 0; i < startWeekday; i += 1) {
      cells.push({ iso: `pad-${i}`, day: 0, inMonth: false, isPast: true });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${calMonth.year}-${String(calMonth.month + 1).padStart(
        2,
        "0"
      )}-${String(d).padStart(2, "0")}`;
      cells.push({ iso, day: d, inMonth: true, isPast: iso < todayStr });
    }
    return cells;
  }, [calMonth, todayStr]);

  const filteredDoctors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return doctorsList;
    return doctorsList.filter((d) => {
      const specMatch = d.specialties.some((s) => s.toLowerCase().includes(q));
      const nameMatch = d.doctorName.toLowerCase().includes(q);
      if (searchMode === "specialization") return specMatch || nameMatch;
      return nameMatch || specMatch;
    });
  }, [doctorsList, searchQuery, searchMode]);

  const totalPages = Math.max(1, Math.ceil(filteredDoctors.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedDoctors = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredDoctors.slice(start, start + PAGE_SIZE);
  }, [filteredDoctors, safePage]);

  const weekDates = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysUTC(weekStart, i);
      const [y, m, d] = iso.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      const dayName = new Intl.DateTimeFormat("en-IN", {
        weekday: "short",
        timeZone: "UTC",
      }).format(dt);
      const dateLabel = new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        timeZone: "UTC",
      }).format(dt);
      return {
        iso,
        dayName,
        dateLabel,
        isSunday: dt.getUTCDay() === 0,
        isToday: iso === todayStr,
      };
    });
  }, [weekStart, todayStr]);

  // Combine autoAssignedSlots across all centers (fallback to slots for active center)
  const displaySlots: AutoAssignedSlotItem[] = useMemo(() => {
    if (autoAssignedSlots.length > 0) return autoAssignedSlots;
    const fallbackCenter = centers.find((c) => c.centerRef === centerRef) ?? centers[0];
    if (!fallbackCenter) return [];
    return slots.map((s) => ({
      centerRef: fallbackCenter.centerRef,
      centerSlug: fallbackCenter.centerSlug,
      centerName: fallbackCenter.centerName,
      centerAddress: `${fallbackCenter.address}, ${fallbackCenter.pinCode}`,
      timeZone,
      startAt: s.startAt,
      endAt: s.endAt,
      startLocal: s.startLocal,
      endLocal: s.endLocal,
      bookable: s.bookable,
      consultationFeeMinor: fallbackCenter.consultationFeeMinor,
      consultationFeeVersion: null,
    }));
  }, [autoAssignedSlots, slots, centers, centerRef, timeZone]);

  const periodGroups = useMemo(() => {
    const groups = [
      { key: "morning", label: "Morning", range: "09:00 AM – 12:00 PM", from: 0, to: 12 },
      { key: "afternoon", label: "Afternoon", range: "12:00 PM – 04:00 PM", from: 12, to: 16 },
      { key: "evening", label: "Evening", range: "04:00 PM – 08:00 PM", from: 16, to: 24 },
    ] as const;
    return groups.map((g) => ({
      ...g,
      items: displaySlots.filter((s) => {
        const hr = Number(s.startLocal.slice(0, 2));
        return hr >= g.from && hr < g.to;
      }),
    }));
  }, [displaySlots]);

  function navigateSchedule(next: {
    date?: string;
    centerRef?: string;
    slot?: string;
  }) {
    const params = new URLSearchParams();
    params.set("mode", "center");
    params.set("date", next.date ?? selectedDate);
    if (next.centerRef ?? centerRef) {
      params.set("centerRef", next.centerRef ?? centerRef);
    }
    if (next.slot) {
      params.set("slot", next.slot);
    }
    if (validReschedule) {
      params.set("reschedule", rescheduleRef);
      params.set("version", String(rescheduleVersion));
    }
    router.push(
      `/health-network/doctors/${encodeURIComponent(doctorRef)}/schedule?${params.toString()}`
    );
  }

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

  const payableLabel = payableMinor !== null ? formatINR(payableMinor) : "—";

  return (
    <div className={styles.wrap}>
      {/* 1. Top Breadcrumb & 4-Step Progress Stepper */}
      <div className={styles.breadcrumbBar}>
        <nav className={styles.breadcrumbLeft} aria-label="Breadcrumb">
          <HistoryNavButtons
            fallbackBackHref={`/health-network/doctors/${encodeURIComponent(doctorRef)}`}
            onForward={
              hasActiveSelection && !validReschedule
                ? () => setStep("patient")
                : undefined
            }
          />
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
        <li className={styles.stepUpcoming}>
          <span className={styles.stepCircleGray}>3</span>
          <span>Patient Details &amp; Registration</span>
        </li>
        <span className={styles.stepLineGray} aria-hidden="true" />
        <li className={styles.stepUpcoming}>
          <span className={styles.stepCircleGray}>4</span>
          <span>Confirm &amp; Payment</span>
        </li>
      </ol>

      {/* 2. Main 3-Column Workspace (3 / 6 / 3) */}
      <div className={styles.mainGrid}>
        {/* Left Column (3 cols): Find & Select Doctor */}
        <aside
          className={`${styles.card} ${styles.stickyCol}`}
          aria-label="Find and Select Doctor"
        >
          <div className={styles.panelHead}>
            <h2 className={styles.panelHeadTitle}>
              <Stethoscope size={16} aria-hidden="true" />
              <span>Find &amp; Select Doctor</span>
            </h2>
          </div>

          <div className={styles.cardBody}>
            <div className={styles.searchBox}>
              <Search size={15} className={styles.icoGreen} aria-hidden="true" />
              <input
                type="search"
                className={styles.searchInput}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by Doctor Name / Specialization..."
                aria-label="Search by Doctor Name or Specialization"
              />
            </div>

            <div className={styles.modeToggleRow}>
              <button
                type="button"
                className={
                  searchMode === "specialization"
                    ? styles.modeBtnActive
                    : styles.modeBtnInactive
                }
                onClick={() => setSearchMode("specialization")}
              >
                By Specialization
              </button>
              <button
                type="button"
                className={
                  searchMode === "name"
                    ? styles.modeBtnActive
                    : styles.modeBtnInactive
                }
                onClick={() => setSearchMode("name")}
              >
                By Name
              </button>
            </div>

            <div className={styles.docList}>
              {pagedDoctors.length > 0 ? (
                pagedDoctors.map((doc) => {
                  const isCurrent = doc.doctorRef === doctorRef;
                  return (
                    <Link
                      key={doc.doctorRef}
                      href={`/health-network/doctors/${encodeURIComponent(doc.doctorRef)}/schedule`}
                      className={
                        isCurrent ? styles.docListItemActive : styles.docListItem
                      }
                    >
                      <div className={styles.docListLeft}>
                        <div className={styles.docThumb} aria-hidden="true">
                          {initials(doc.doctorName)}
                        </div>
                        <div className={styles.docListMeta}>
                          <strong>{doc.doctorName}</strong>
                          <span>
                            {doc.specialties[0] ?? "Specialist"}
                          </span>
                        </div>
                      </div>
                      <ChevronRight
                        size={15}
                        color="#334155"
                        aria-hidden="true"
                      />
                    </Link>
                  );
                })
              ) : (
                <p className={styles.emptyNote}>
                  No doctors match &ldquo;{searchQuery}&rdquo;.
                </p>
              )}
            </div>

            {totalPages > 1 && (
              <div className={styles.paginationBar} aria-label="Doctor list pagination">
                <button
                  type="button"
                  className={styles.pageBtn}
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={14} />
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={
                      n === safePage ? styles.pageBtnActive : styles.pageBtn
                    }
                    onClick={() => setPage(n)}
                  >
                    {n}
                  </button>
                ))}
                <button
                  type="button"
                  className={styles.pageBtn}
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Center Column (6 cols): Doctor Header + 7-Day Date Strip + Auto-Assigned Slots */}
        <div className={styles.centerCol}>
          <section className={styles.docHeaderCard} aria-label="Selected Doctor">
            <div className={styles.docHeaderLeft}>
              <div className={styles.docAvatarLg} aria-hidden="true">
                {initials(doctorName)}
              </div>
              <div>
                <div className={styles.docTitleRow}>
                  <h1 className={styles.docTitle}>{doctorName}</h1>
                  <BadgeCheck
                    size={18}
                    className={styles.icoBlue}
                    aria-label="Verified doctor"
                  />
                </div>
                <div className={styles.docSub}>
                  {primarySpecialty}
                  {qualifications.length > 0
                    ? ` (${qualifications.join(", ")})`
                    : ""}
                </div>
                <div className={styles.docMetaStrip}>
                  <span className={styles.docMetaBadge}>
                    <Award
                      size={14}
                      className={styles.icoGreen}
                      aria-hidden="true"
                    />
                    <span>Experience: {experienceYears}+ Years</span>
                  </span>
                  <span className={styles.docMetaBadge}>
                    <Building2
                      size={14}
                      className={styles.icoGreen}
                      aria-hidden="true"
                    />
                    <span>{centers.length} Verified Center(s)</span>
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section
            className={styles.card}
            aria-label="Choose Appointment Date and Time"
          >
            <div className={styles.panelHead}>
              <h2 className={styles.panelHeadTitle}>
                <CalendarCheck size={16} aria-hidden="true" />
                <span>
                  Choose Appointment Date &amp; Time (Center will be selected
                  automatically)
                </span>
              </h2>
            </div>

            <div className={styles.cardBody}>
              {/* 7-Day Horizontal Date Strip + Monthly Calendar Popover */}
              <div className={styles.dateStripTop}>
                <span className={styles.dateStripLabel}>
                  <Calendar
                    size={15}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>Select Date</span>
                </span>

                <div ref={calRef} className={styles.calToggleWrap}>
                  <button
                    type="button"
                    className={styles.calToggleBtn}
                    aria-expanded={calOpen}
                    onClick={() => setCalOpen((v) => !v)}
                  >
                    <Calendar size={13} aria-hidden="true" />
                    <span>Calendar</span>
                    <ChevronDown size={13} aria-hidden="true" />
                  </button>

                  {calOpen && (
                    <div
                      className={styles.calPopover}
                      role="dialog"
                      aria-label="Select appointment month and date"
                    >
                      <div className={styles.calPopHead}>
                        <button
                          type="button"
                          className={styles.calNavBtn}
                          aria-label="Previous month"
                          onClick={() =>
                            setCalMonth((prev) =>
                              prev.month === 0
                                ? { year: prev.year - 1, month: 11 }
                                : { year: prev.year, month: prev.month - 1 }
                            )
                          }
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <span>{monthTitle}</span>
                        <button
                          type="button"
                          className={styles.calNavBtn}
                          aria-label="Next month"
                          onClick={() =>
                            setCalMonth((prev) =>
                              prev.month === 11
                                ? { year: prev.year + 1, month: 0 }
                                : { year: prev.year, month: prev.month + 1 }
                            )
                          }
                        >
                          <ChevronRight size={14} />
                        </button>
                      </div>

                      <div className={styles.calBody}>
                        <div className={styles.calWeekdays}>
                          {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(
                            (w) => (
                              <span key={w}>{w}</span>
                            )
                          )}
                        </div>
                        <div className={styles.calGrid}>
                          {monthCells.map((cell) =>
                            !cell.inMonth ? (
                              <span key={cell.iso} />
                            ) : (
                              <button
                                key={cell.iso}
                                type="button"
                                disabled={cell.isPast}
                                className={
                                  cell.iso === selectedDate
                                    ? styles.calDayActive
                                    : cell.isPast
                                      ? styles.calDayMuted
                                      : styles.calDay
                                }
                                onClick={() => {
                                  setCalOpen(false);
                                  setWeekStart(addDaysUTC(cell.iso, -2));
                                  navigateSchedule({ date: cell.iso });
                                }}
                              >
                                {cell.day}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className={styles.dateStripRow}>
                <button
                  type="button"
                  className={styles.weekArrowBtn}
                  onClick={() => setWeekStart((w) => addDaysUTC(w, -7))}
                  aria-label="Previous 7 days"
                >
                  <ChevronLeft size={14} />
                </button>

                <div className={styles.dateTilesGrid}>
                  {weekDates.map((d) => {
                    const active = d.iso === selectedDate;
                    return (
                      <button
                        key={d.iso}
                        type="button"
                        className={active ? styles.dateTileActive : styles.dateTile}
                        onClick={() => navigateSchedule({ date: d.iso })}
                      >
                        <span
                          className={`${styles.tileDay} ${
                            !active && d.isSunday ? styles.tileSun : ""
                          }`}
                        >
                          {d.dayName}
                        </span>
                        <span className={styles.tileDate}>{d.dateLabel}</span>
                        {d.isToday && (
                          <span className={styles.tileToday}>(Today)</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  className={styles.weekArrowBtn}
                  onClick={() => setWeekStart((w) => addDaysUTC(w, 7))}
                  aria-label="Next 7 days"
                >
                  <ChevronRight size={14} />
                </button>
              </div>

              {/* Sub-header & Auto-assigned badge */}
              <div className={styles.slotsHeaderRow}>
                <span className={styles.slotsHeading}>
                  <MapPin
                    size={15}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>
                    Available Time Slots for {formatDisplayDate(selectedDate)}
                  </span>
                </span>
                <span className={styles.autoBadge}>
                  <Zap
                    size={12}
                    className={styles.icoAmber}
                    aria-hidden="true"
                  />
                  <span>
                    Center is auto-assigned based on doctor&apos;s schedule
                  </span>
                </span>
              </div>

              {/* Morning / Afternoon / Evening Rows */}
              <div className={styles.periodGroups}>
                {periodGroups.map((group) => (
                  <div key={group.key} className={styles.periodRow}>
                    <div className={styles.periodLabel}>
                      {group.key === "morning" && (
                        <Sun
                          size={18}
                          className={styles.icoAmber}
                          aria-hidden="true"
                        />
                      )}
                      {group.key === "afternoon" && (
                        <Sunrise
                          size={18}
                          className={styles.icoAmber}
                          aria-hidden="true"
                        />
                      )}
                      {group.key === "evening" && (
                        <Moon
                          size={18}
                          className={styles.icoGreen}
                          aria-hidden="true"
                        />
                      )}
                      <div>
                        <strong>{group.label}</strong>
                        <span>({group.range})</span>
                      </div>
                    </div>

                    <div className={styles.slotGrid}>
                      {group.items.length > 0 ? (
                        group.items.map((slot) => {
                          const isSelected =
                            slot.startAt === selectedSlotStartAt &&
                            slot.centerRef === (activeCenterRef || centerRef);
                          return (
                            <button
                              key={`${slot.centerRef}-${slot.startAt}`}
                              type="button"
                              disabled={!slot.bookable}
                              className={
                                isSelected ? styles.slotBtnActive : styles.slotBtn
                              }
                              onClick={() =>
                                navigateSchedule({
                                  date: selectedDate,
                                  centerRef: slot.centerRef,
                                  slot: slot.startAt,
                                })
                              }
                            >
                              {isSelected && (
                                <span className={styles.slotCheck} aria-hidden="true">
                                  <Check size={10} />
                                </span>
                              )}
                              <span className={styles.slotTime}>
                                {format12Hour(slot.startLocal)}
                              </span>
                              <span
                                className={styles.slotCenter}
                                title={slot.centerName}
                              >
                                <Building2 size={11} aria-hidden="true" />
                                <span className={styles.slotCenterText}>
                                  {slot.centerName}
                                </span>
                              </span>
                            </button>
                          );
                        })
                      ) : (
                        <p className={styles.emptyNote}>
                          No slots published in this window.
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className={styles.infoBanner}>
                <Info
                  size={16}
                  className={styles.icoAmber}
                  aria-hidden="true"
                />
                <span>
                  <strong>Note:</strong> Center will be automatically selected
                  based on the doctor&apos;s schedule for the chosen date and
                  time. No need to select a center manually.
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column (3 cols): Booking Summary & Confirm Appointment & Pay */}
        <aside
          id="booking-summary"
          className={`${styles.card} ${styles.stickyCol}`}
          aria-label="Booking Summary"
        >
          <div className={styles.panelHead}>
            <h2 className={styles.panelHeadTitle}>
              <FileText size={16} aria-hidden="true" />
              <span>Booking Summary</span>
            </h2>
          </div>

          <div className={styles.cardBody}>
            <div className={styles.summaryDocMini}>
              <div className={styles.docThumb} aria-hidden="true">
                {initials(doctorName)}
              </div>
              <div className={styles.docListMeta}>
                <strong>{doctorName}</strong>
                <span>{primarySpecialty}</span>
              </div>
            </div>

            <div className={styles.summaryRows}>
              <div className={styles.summaryRow}>
                <span className={styles.summaryLabel}>
                  <Calendar
                    size={13}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>Appointment Date</span>
                </span>
                <span className={styles.summaryVal}>
                  {formatDisplayDate(selectedDate)}
                  {selectedDate === todayStr ? " (Today)" : ""}
                </span>
              </div>

              <div className={styles.summaryRow}>
                <span className={styles.summaryLabel}>
                  <Clock
                    size={13}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>Appointment Time</span>
                </span>
                <span className={styles.summaryVal}>
                  {selectedSlotLabel || "Select a slot"}
                </span>
              </div>

              <div className={styles.summaryRow}>
                <span className={styles.summaryLabel}>
                  <Building2
                    size={13}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>
                    Consultation Center
                    <span className={styles.autoSelectedTag}>
                      (Auto Selected)
                    </span>
                  </span>
                </span>
              </div>

              <div className={styles.centerSummaryCard}>
                <div className={styles.docThumb} style={{ width: 38, height: 38 }} aria-hidden="true">
                  <Building2 size={16} />
                </div>
                <div className={styles.docListMeta}>
                  <strong>{selectedCenterName || "Select a slot"}</strong>
                  {selectedCenterAddress && (
                    <span style={{ whiteSpace: "normal" }}>
                      {selectedCenterAddress}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Consultation Fee & Contribution */}
            <div className={styles.feeBox}>
              <div className={styles.feeHead}>
                <Coins
                  size={15}
                  className={styles.icoAmber}
                  aria-hidden="true"
                />
                <span>Consultation Fee &amp; Contribution</span>
              </div>

              <div className={styles.feeRow}>
                <span>Consultation Fee (Actual)</span>
                <strong>
                  {approvedFeeMinor !== null ? formatINR(approvedFeeMinor) : "—"}
                </strong>
              </div>

              <div className={styles.feeRow}>
                <span>CareGanga Contribution</span>
                <strong className={styles.feeGreen}>
                  {contributionMinor > 0
                    ? `- ${formatINR(contributionMinor)}`
                    : contributionText}
                </strong>
              </div>

              <div className={styles.feeTotalRow}>
                <span>Your Payable Amount</span>
                <strong>{payableLabel}</strong>
              </div>
            </div>

            {validReschedule ? (
              <div>{children}</div>
            ) : (
              <>
                <button
                  type="button"
                  className={styles.confirmPayCta}
                  disabled={!hasActiveSelection}
                  onClick={() => setStep("patient")}
                >
                  <CreditCard size={16} aria-hidden="true" />
                  <span>
                    {hasActiveSelection
                      ? `Confirm Appointment & Pay ${payableLabel}`
                      : "Select a Time Slot to Continue"}
                  </span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>

                {!hasActiveSelection && (
                  <p className={styles.signInHint}>
                    Select an available Morning, Afternoon, or Evening slot to
                    auto-assign the center and proceed.{" "}
                    <Link href={patientHref}>Sign in or register</Link> anytime
                    for faster booking.
                  </p>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
