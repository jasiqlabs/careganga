"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BadgeCheck,
  BedDouble,
  BriefcaseMedical,
  Building2,
  Calendar,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FlaskConical,
  GraduationCap,
  HeartHandshake,
  Home,
  Info,
  MapPin,
  Pill,
  Search,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  Users,
} from "lucide-react";
import styles from "./doctor-profile.module.css";
import { HistoryNavButtons } from "../../../../features/health-network/history-nav-buttons";

export interface DoctorCenterItem {
  centerSlug: string;
  centerName: string;
  address: string;
  pinCode: string;
  feeMinor: number | null;
}

export interface DoctorListItem {
  doctorRef: string;
  doctorName: string;
  specialties: string[];
  qualifications: string[];
  centerName: string;
}

interface DropdownOption {
  value: string;
  label: string;
}

function ProfileCustomDropdown({
  id,
  name,
  value,
  onChange,
  options,
}: {
  id: string;
  name: string;
  value: string;
  onChange: (val: string) => void;
  options: DropdownOption[];
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const currentLabel = options.find((o) => o.value === value)?.label ?? options[0]?.label ?? "";

  return (
    <div className={styles.dropWrap} ref={wrapRef}>
      {value && <input type="hidden" name={name} value={value} />}
      <button
        id={id}
        type="button"
        className={styles.dropTrigger}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={styles.dropValue}>{currentLabel}</span>
        <ChevronDown
          size={14}
          className={`${styles.dropChev} ${open ? styles.dropChevRotated : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul className={styles.dropMenu} role="listbox">
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <li key={opt.value || "all"}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={active ? styles.dropOptionActive : styles.dropOption}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <span>{opt.label}</span>
                  {active && <Check size={14} aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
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

export function DoctorProfileClient({
  doctorRef,
  doctorName,
  specialties,
  qualifications,
  experienceYears,
  bio,
  notice,
  centers,
  bookable,
  doctorsList,
  districts,
  categoryOptions,
  approvedFeeMinor,
  contributionMinor,
  contributionText,
  payableMinor,
  benefitDisclaimer,
  doctorBenefitSummary,
  labBenefitSummary,
}: {
  doctorRef: string;
  doctorName: string;
  specialties: string[];
  qualifications: string[];
  experienceYears: number;
  bio: string;
  notice: string;
  centers: DoctorCenterItem[];
  bookable: boolean;
  doctorsList: DoctorListItem[];
  districts: DropdownOption[];
  categoryOptions: DropdownOption[];
  approvedFeeMinor: number | null;
  contributionMinor: number;
  contributionText: string;
  payableMinor: number | null;
  benefitDisclaimer: string;
  doctorBenefitSummary: string;
  labBenefitSummary: string;
}) {
  const [specialtyFilter, setSpecialtyFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [centerTypeFilter, setCenterTypeFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [activeTab, setActiveTab] = useState<"about" | "education" | "experience" | "advisory">("about");
  const [docPage, setDocPage] = useState(0);

  const specialtyOptions = useMemo(() => {
    const set = new Set<string>();
    specialties.forEach((s) => set.add(s));
    doctorsList.forEach((d) => d.specialties.forEach((s) => set.add(s)));
    return [
      { value: "", label: "All Specialties" },
      ...Array.from(set).map((s) => ({ value: s, label: s })),
    ];
  }, [specialties, doctorsList]);

  const pageSize = 5;
  const totalPages = Math.max(1, Math.ceil(doctorsList.length / pageSize));
  const pagedDoctors = doctorsList.slice(docPage * pageSize, docPage * pageSize + pageSize);

  const primarySpecialty = specialties[0] ?? "Verified Specialist";

  return (
    <div className={styles.pageWrap}>
      {/* 1. Top Breadcrumb Row */}
      <div className={styles.breadcrumbBar}>
        <nav className={styles.breadcrumbLeft} aria-label="Breadcrumb">
          <HistoryNavButtons fallbackBackHref="/health-network?tab=doctors" />
          <Link href="/" className={styles.crumbLink}>
            <Home size={14} className={styles.icoGreen} aria-hidden="true" />
            <span>Home</span>
          </Link>
          <span className={styles.crumbSep}>&gt;</span>
          <Link href="/healthcare" className={styles.crumbLink}>
            Healthcare Assistance
          </Link>
          <span className={styles.crumbSep}>&gt;</span>
          <Link href="/health-network?tab=doctors" className={styles.crumbCurrent}>
            Doctor Consultation
          </Link>
        </nav>

        <span className={styles.routeBadge}>
          Doctor Search, Profile &amp; Center-wise Appointment Booking
        </span>
      </div>

      {/* 2. Compact Single-Row Doctor Search Bar */}
      <form
        action="/health-network"
        method="get"
        className={styles.searchBar}
        aria-label="Search verified doctors"
      >
        <input type="hidden" name="tab" value="doctors" />

        <div className={styles.searchBadge}>
          <Stethoscope size={17} strokeWidth={2.2} aria-hidden="true" />
          <span>Find a Doctor</span>
        </div>

        <div className={styles.searchField}>
          <Stethoscope size={16} className={styles.icoGreen} aria-hidden="true" />
          <div className={styles.searchStack}>
            <label htmlFor="dp-spec" className={styles.searchLabel}>
              Specialization
            </label>
            <ProfileCustomDropdown
              id="dp-spec"
              name="specialty"
              value={specialtyFilter}
              onChange={setSpecialtyFilter}
              options={specialtyOptions}
            />
          </div>
        </div>

        <div className={styles.searchField}>
          <MapPin size={16} className={styles.icoGreen} aria-hidden="true" />
          <div className={styles.searchStack}>
            <label htmlFor="dp-dist" className={styles.searchLabel}>
              Location (District)
            </label>
            <ProfileCustomDropdown
              id="dp-dist"
              name="district"
              value={districtFilter}
              onChange={setDistrictFilter}
              options={[{ value: "", label: "All Districts" }, ...districts]}
            />
          </div>
        </div>

        <div className={styles.searchField}>
          <Building2 size={16} className={styles.icoGreen} aria-hidden="true" />
          <div className={styles.searchStack}>
            <label htmlFor="dp-cat" className={styles.searchLabel}>
              Center Type
            </label>
            <ProfileCustomDropdown
              id="dp-cat"
              name="category"
              value={centerTypeFilter}
              onChange={setCenterTypeFilter}
              options={[{ value: "", label: "All Centers" }, ...categoryOptions]}
            />
          </div>
        </div>

        <div className={styles.searchField}>
          <Calendar size={16} className={styles.icoGreen} aria-hidden="true" />
          <div className={styles.searchStack}>
            <label htmlFor="dp-date" className={styles.searchLabel}>
              Date
            </label>
            <input
              id="dp-date"
              type="date"
              className={styles.dateInput}
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
          </div>
        </div>

        <button type="submit" className={styles.searchSubmitBtn}>
          <Search size={15} strokeWidth={2.2} aria-hidden="true" />
          <span>Search Doctor</span>
        </button>
      </form>

      {/* 3. Main 3-Column Doctor Profile Workspace */}
      <div className={styles.threeColGrid}>
        {/* Left Column (3 cols): Doctors Quick-Switch Sidebar */}
        <aside className={styles.leftCard} aria-label="Verified doctors list">
          <div className={styles.cardHeaderGreen}>
            <span>Doctors</span>
            <span className={styles.countPill}>Found {doctorsList.length} Doctors</span>
          </div>

          <div className={styles.doctorList}>
            {pagedDoctors.length === 0 ? (
              <p className={styles.emptySmall}>No other verified doctors listed.</p>
            ) : (
              pagedDoctors.map((d) => {
                const isActive = d.doctorRef.toLowerCase() === doctorRef.toLowerCase();
                return (
                  <Link
                    key={d.doctorRef + ":" + d.centerName}
                    href={"/health-network/doctors/" + encodeURIComponent(d.doctorRef)}
                    className={isActive ? styles.doctorRowActive : styles.doctorRow}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <div className={styles.docMiniAvatar} aria-hidden="true">
                      {initials(d.doctorName)}
                    </div>
                    <div className={styles.docRowMeta}>
                      <strong>{d.doctorName}</strong>
                      <span>{d.specialties[0] ?? "General"}</span>
                      {d.qualifications.length > 0 && (
                        <small>{d.qualifications.join(", ")}</small>
                      )}
                    </div>
                    <ChevronRight size={15} className={styles.docRowArrow} aria-hidden="true" />
                  </Link>
                );
              })
            )}
          </div>

          {totalPages > 1 && (
            <div className={styles.paginationRow}>
              <button
                type="button"
                className={styles.pageBtn}
                disabled={docPage === 0}
                aria-label="Previous doctors page"
                onClick={() => setDocPage((p) => Math.max(0, p - 1))}
              >
                <ChevronLeft size={14} />
              </button>
              {Array.from({ length: totalPages }).map((_, i) => (
                <button
                  key={i}
                  type="button"
                  className={docPage === i ? styles.pageBtnActive : styles.pageBtn}
                  onClick={() => setDocPage(i)}
                >
                  {i + 1}
                </button>
              ))}
              <button
                type="button"
                className={styles.pageBtn}
                disabled={docPage >= totalPages - 1}
                aria-label="Next doctors page"
                onClick={() => setDocPage((p) => Math.min(totalPages - 1, p + 1))}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </aside>

        {/* Center Column (5 cols): Doctor Profile Summary, Metrics & Tabs */}
        <section className={styles.centerCard} aria-label="Doctor profile details">
          {/* Top Profile Header */}
          <div className={styles.profileTop}>
            <div className={styles.profileAvatarCard} aria-hidden="true">
              <div className={styles.profileInitials}>{initials(doctorName)}</div>
              <span className={styles.profileBadgeChip}>
                <Stethoscope size={13} />
                <span>Verified</span>
              </span>
            </div>

            <div className={styles.profileInfo}>
              <div className={styles.profileNameRow}>
                <h1>{doctorName}</h1>
                <BadgeCheck size={19} className={styles.verifiedBlue} aria-hidden="true" />
              </div>
              <p className={styles.profileSpec}>{primarySpecialty}</p>

              <div className={styles.profileFacts}>
                {qualifications.length > 0 && (
                  <div className={styles.factLine}>
                    <GraduationCap size={15} className={styles.icoGreen} aria-hidden="true" />
                    <span>{qualifications.join(", ")}</span>
                  </div>
                )}
                {Number.isSafeInteger(experienceYears) && experienceYears >= 0 && (
                  <div className={styles.factLine}>
                    <Award size={15} className={styles.icoGreen} aria-hidden="true" />
                    <span>
                      Experience: {experienceYears}+ {experienceYears === 1 ? "Year" : "Years"}
                    </span>
                  </div>
                )}
                <div className={styles.factLine}>
                  <ShieldCheck size={15} className={styles.icoGreen} aria-hidden="true" />
                  <span>Currently verified healthcare professional</span>
                </div>
              </div>

              {/* 4-Tile Quick Stats Strip */}
              <div className={styles.statsStrip}>
                <div className={styles.statTile}>
                  <Award size={17} className={styles.icoGreen} aria-hidden="true" />
                  <strong>{experienceYears}+</strong>
                  <span>Years Exp.</span>
                </div>
                <div className={styles.statTile}>
                  <Building2 size={17} className={styles.icoGreen} aria-hidden="true" />
                  <strong>{centers.length}</strong>
                  <span>{centers.length === 1 ? "Center" : "Centers"}</span>
                </div>
                <div className={styles.statTile}>
                  <CalendarCheck size={17} className={styles.icoGreen} aria-hidden="true" />
                  <strong>{bookable ? "In-Person" : "Visit"}</strong>
                  <span>Consultation</span>
                </div>
                <div className={styles.statTile}>
                  <UserCheck size={17} className={styles.icoGreen} aria-hidden="true" />
                  <strong>Verified</strong>
                  <span>Profile</span>
                </div>
              </div>
            </div>
          </div>

          {/* Two-Column Specialization & Services Box */}
          <div className={styles.specServicesGrid}>
            <div className={styles.specBox}>
              <div className={styles.specBoxHead}>
                <BriefcaseMedical size={15} aria-hidden="true" />
                <span>Specialization</span>
              </div>
              <ul className={styles.checkList}>
                {specialties.length > 0 ? (
                  specialties.map((s) => (
                    <li key={s}>
                      <span className={styles.greenDot} aria-hidden="true">
                        <Check size={10} strokeWidth={3} />
                      </span>
                      <span>{s}</span>
                    </li>
                  ))
                ) : (
                  <li>
                    <span className={styles.greenDot} aria-hidden="true">
                      <Check size={10} strokeWidth={3} />
                    </span>
                    <span>General Consultation</span>
                  </li>
                )}
              </ul>
            </div>

            <div className={styles.specBox}>
              <div className={styles.specBoxHead}>
                <HeartHandshake size={15} aria-hidden="true" />
                <span>Services &amp; Care</span>
              </div>
              <ul className={styles.checkList}>
                <li>
                  <span className={styles.greenDot} aria-hidden="true">
                    <Check size={10} strokeWidth={3} />
                  </span>
                  <span>In-Person OPD Consultation</span>
                </li>
                {qualifications.map((q) => (
                  <li key={q}>
                    <span className={styles.greenDot} aria-hidden="true">
                      <Check size={10} strokeWidth={3} />
                    </span>
                    <span>{q}</span>
                  </li>
                ))}
                <li>
                  <span className={styles.greenDot} aria-hidden="true">
                    <Check size={10} strokeWidth={3} />
                  </span>
                  <span>Center-wise Slot Booking</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Interactive Profile Tabs */}
          <div className={styles.tabsWrap}>
            <div className={styles.tabButtons} role="tablist" aria-label="Doctor details">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "about"}
                className={activeTab === "about" ? styles.tabActive : styles.tabBtn}
                onClick={() => setActiveTab("about")}
              >
                <UserCheck size={14} aria-hidden="true" />
                <span>About Doctor</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "education"}
                className={activeTab === "education" ? styles.tabActive : styles.tabBtn}
                onClick={() => setActiveTab("education")}
              >
                <GraduationCap size={14} aria-hidden="true" />
                <span>Education</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "experience"}
                className={activeTab === "experience" ? styles.tabActive : styles.tabBtn}
                onClick={() => setActiveTab("experience")}
              >
                <Award size={14} aria-hidden="true" />
                <span>Experience</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "advisory"}
                className={activeTab === "advisory" ? styles.tabActive : styles.tabBtn}
                onClick={() => setActiveTab("advisory")}
              >
                <Info size={14} aria-hidden="true" />
                <span>Advisory</span>
              </button>
            </div>

            <div className={styles.tabPanel} role="tabpanel">
              {activeTab === "about" && (
                <p>
                  {bio ||
                    `${doctorName} is a verified ${primarySpecialty} practicing across ${centers.length} CareGanga partner center(s).`}
                </p>
              )}
              {activeTab === "education" && (
                <p>
                  {qualifications.length > 0
                    ? `Verified qualifications: ${qualifications.join(", ")}.`
                    : "Qualifications are verified with the partner center."}
                </p>
              )}
              {activeTab === "experience" && (
                <p>
                  {Number.isSafeInteger(experienceYears) && experienceYears >= 0
                    ? `${experienceYears}+ years of clinical practice across verified healthcare centers.`
                    : "Clinical experience verified with the partner center."}
                </p>
              )}
              {activeTab === "advisory" && (
                <p>
                  {notice ||
                    "Doctor schedules are live advisory previews. Verified patients can request a temporary hold and confirm an in-person consultation where current slots and approved fees are available."}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Right Column (4 cols): Consultation Fee & Center-wise Schedule */}
        <div className={styles.rightCol}>
          {/* Card 1: Consultation Fee & CareGanga Contribution */}
          <section className={styles.feeCard} aria-label="Consultation Fee and CareGanga Contribution">
            <div className={styles.cardHeaderGreen}>
              <Users size={16} aria-hidden="true" />
              <span>Consultation Fee &amp; CareGanga Contribution</span>
            </div>

            <div className={styles.feeBody}>
              <div className={styles.feeGrid}>
                <div className={styles.feeCol}>
                  <span className={styles.feeLabel}>Approved Fee</span>
                  <strong className={styles.feeGross}>
                    {approvedFeeMinor !== null ? formatINR(approvedFeeMinor) : "Ask Center"}
                  </strong>
                </div>
                <div className={styles.feeCol}>
                  <span className={styles.feeLabel}>CareGanga Contribution</span>
                  <strong className={styles.feeContrib}>{contributionText}</strong>
                </div>
                <div className={styles.feeCol}>
                  <span className={styles.feeLabel}>Your Payable</span>
                  <strong className={styles.feePayable}>
                    {payableMinor !== null ? formatINR(payableMinor) : "At Center"}
                  </strong>
                </div>
              </div>

              <div className={styles.feeNoteStrip}>
                <Info size={14} className={styles.icoAmber} aria-hidden="true" />
                <span>
                  {contributionMinor > 0
                    ? benefitDisclaimer
                    : "Contact the center to confirm timings. Payment is due at the center unless an approved online option is offered."}
                </span>
              </div>
            </div>
          </section>

          {/* Card 2: Center-wise Schedule & Availability */}
          <section className={styles.scheduleCard} aria-label="Center-wise Schedule and Availability">
            <div className={styles.cardHeaderGreen}>
              <CalendarCheck size={16} aria-hidden="true" />
              <span>Center-wise Schedule &amp; Availability</span>
            </div>

            <div className={styles.scheduleBody}>
              {centers.length === 0 ? (
                <p className={styles.emptySmall} role="status">
                  No current verified center associations are listed.
                </p>
              ) : (
                centers.map((c) => (
                  <article key={c.centerSlug} className={styles.centerSchedRow}>
                    <div className={styles.centerThumb} aria-hidden="true">
                      <Building2 size={22} />
                    </div>

                    <div className={styles.centerSchedMeta}>
                      <h3>
                        <Link href={"/healthcare/centers/" + encodeURIComponent(c.centerSlug)}>
                          {c.centerName}
                        </Link>
                      </h3>
                      <p className={styles.centerAddr}>
                        <MapPin size={12} aria-hidden="true" />
                        <span>
                          {c.address}, {c.pinCode}
                        </span>
                      </p>
                      <Link
                        href={"/healthcare/centers/" + encodeURIComponent(c.centerSlug)}
                        className={styles.centerDetailsLink}
                      >
                        View location and contact details
                      </Link>
                    </div>

                    <div className={styles.centerSchedRight}>
                      <span className={styles.feeChip}>
                        <Clock size={12} aria-hidden="true" />
                        <span>
                          {c.feeMinor !== null ? formatINR(c.feeMinor) : "Ask Center"}
                        </span>
                      </span>
                      {c.feeMinor !== null ? (
                        <Link
                          href={
                            "/health-network/doctors/" +
                            encodeURIComponent(doctorRef) +
                            "/schedule?center=" +
                            encodeURIComponent(c.centerSlug)
                          }
                          className={styles.bookNowBtn}
                        >
                          <span>Book Now</span>
                          <ChevronRight size={14} aria-hidden="true" />
                        </Link>
                      ) : (
                        <Link
                          href={"/healthcare/centers/" + encodeURIComponent(c.centerSlug)}
                          className={styles.bookNowBtnMuted}
                        >
                          <span>View Center</span>
                        </Link>
                      )}
                    </div>
                  </article>
                ))
              )}

              {bookable && (
                <Link
                  href={"/health-network/doctors/" + encodeURIComponent(doctorRef) + "/schedule"}
                  className={styles.primaryBookCta}
                >
                  <CalendarCheck size={16} aria-hidden="true" />
                  <span>View available times &amp; book an in-person appointment</span>
                </Link>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* 4. Bottom Trust & 4-Step Booking Guide Bar */}
      <section className={styles.bottomGuideBar} aria-label="CareGanga Healthcare Benefits and Booking Steps">
        <div className={styles.benefitsStrip}>
          <div className={styles.benefitsBadge}>
            <ShieldCheck size={17} aria-hidden="true" />
            <span>
              CareGanga
              <small>Healthcare Benefits</small>
            </span>
          </div>

          <div className={styles.benefitMiniList}>
            <div className={styles.benefitMini}>
              <Stethoscope size={17} className={styles.icoGreen} aria-hidden="true" />
              <span>
                Doctor Consultation
                <strong>{doctorBenefitSummary}</strong>
              </span>
            </div>
            <div className={styles.benefitMini}>
              <FlaskConical size={17} className={styles.icoGreen} aria-hidden="true" />
              <span>
                Pathology / Lab Test
                <strong>{labBenefitSummary}</strong>
              </span>
            </div>
            <div className={styles.benefitMini}>
              <Pill size={17} className={styles.icoGreen} aria-hidden="true" />
              <span>
                Medicine Order
                <strong>Partner Listing</strong>
              </span>
            </div>
            <div className={styles.benefitMini}>
              <BedDouble size={17} className={styles.icoGreen} aria-hidden="true" />
              <span>
                Nursing &amp; OT Services
                <strong>Partner Listing</strong>
              </span>
            </div>
          </div>
        </div>

        <div className={styles.stepsStrip}>
          <div className={styles.stepItem}>
            <span className={styles.stepNum}>1</span>
            <span>Select Center &amp; Time</span>
          </div>
          <ChevronRight size={14} className={styles.stepArrow} aria-hidden="true" />
          <div className={styles.stepItem}>
            <span className={styles.stepNum}>2</span>
            <span>Confirm Details</span>
          </div>
          <ChevronRight size={14} className={styles.stepArrow} aria-hidden="true" />
          <div className={styles.stepItem}>
            <span className={styles.stepNum}>3</span>
            <span>Make Payment / Visit</span>
          </div>
          <ChevronRight size={14} className={styles.stepArrow} aria-hidden="true" />
          <div className={styles.stepItem}>
            <span className={styles.stepNum}>4</span>
            <span>Get Appointment</span>
          </div>
        </div>
      </section>
    </div>
  );
}
