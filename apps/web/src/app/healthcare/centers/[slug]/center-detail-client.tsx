"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  BedDouble,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FlaskConical,
  Globe,
  HandHeart,
  Headphones,
  HeartPulse,
  Home,
  Info,
  ListChecks,
  Mail,
  MapPin,
  Microscope,
  Phone,
  Pill,
  ShieldAlert,
  ShoppingCart,
  Stethoscope,
  Users,
  Zap,
} from "lucide-react";
import { HealthSelect } from "../../../../features/health-network/health-select";
import { CenterLocationMap } from "../../../../features/health-network/center-location-map";
import { HistoryNavButtons } from "../../../../features/health-network/history-nav-buttons";
import styles from "./center-detail.module.css";

export interface CenterDetailData {
  slug: string;
  centerName: string;
  providerName: string;
  typeLabel: string;
  address: string;
  pinCode: string;
  publicPhone: string | null;
  timeZone: string;
  latitude: number | null;
  longitude: number | null;
  notice: string;
  hours: Array<{
    weekdayName: string;
    opens: string;
    closes: string;
    service: string;
  }>;
  serviceNames: string[];
  heroPhotoUrl: string | null;
  heroPhotoAlt: string;
  description: string | null;
  facilities: string[];
  publicEmail: string | null;
  hoursNote: string | null;
  faqs: Array<{ question: string; answer: string }>;
}

export interface CenterDoctorItem {
  doctorRef: string;
  doctorName: string;
  qualifications: string[];
  specialties: string[];
  experienceYears: number;
  feeMinor: number | null;
}

export interface CenterBenefitItem {
  title: string;
  mode: "PERCENT" | "FIXED";
  supportLabel: string;
  feeMinor: number | null;
  payableMinor: number | null;
}

export interface CenterLabItem {
  offerRef: string;
  name: string;
  basePriceMinor: string;
  patientPriceMinor: string;
}

export interface CenterPartnerOfferItem {
  serviceKind: string;
  name: string;
  indicativePriceMinor: string | null;
  description: string;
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

const PASTEL_COLORS = ["#ECFDF5", "#EFF6FF", "#FDF2F8", "#FFFBEB", "#F5F3FF"];

export function CenterDetailClient({
  center,
  doctors,
  benefits,
  labs,
  partnerOffers,
  partnerCaution,
}: {
  center: CenterDetailData;
  doctors: CenterDoctorItem[];
  benefits: CenterBenefitItem[];
  labs: CenterLabItem[];
  partnerOffers: CenterPartnerOfferItem[];
  partnerCaution: string;
}) {
  const [activeTab, setActiveTab] = useState("overview");

  const dateOptions = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(now.getTime() + i * 86400000);
      const iso = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(dt);
      const disp = new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      }).format(dt);
      return {
        value: iso,
        label: i === 0 ? `Today, ${disp}` : disp,
      };
    });
  }, []);

  const [selectedDate, setSelectedDate] = useState(
    () => dateOptions[0]?.value ?? ""
  );

  const summarizedHours = useMemo(() => {
    if (center.hours.length === 0) return null;
    const first = center.hours[0];
    return `${center.hours.length} day(s) · ${first.opens} – ${first.closes}`;
  }, [center.hours]);

  const primaryBenefit = benefits[0] ?? null;

  const facilityList =
    center.facilities.length > 0 ? center.facilities : center.serviceNames;

  const departmentRows = useMemo(() => {
    const map = new Map<
      string,
      { department: string; doctorCount: number; firstDoctorRef: string }
    >();
    for (const d of doctors) {
      const dept = d.specialties[0] ?? "General Consultation";
      const existing = map.get(dept);
      if (existing) {
        existing.doctorCount += 1;
      } else {
        map.set(dept, {
          department: dept,
          doctorCount: 1,
          firstDoctorRef: d.doctorRef,
        });
      }
    }
    return Array.from(map.values());
  }, [doctors]);

  const navTabs = [
    { id: "overview", label: "Overview" },
    { id: "doctors", label: "Doctors" },
    { id: "services", label: "Services & Tests" },
    { id: "facilities", label: "Facilities" },
    { id: "availability", label: "Schedule & Availability" },
    { id: "pricing", label: "Pricing & Discounts" },
    { id: "contact", label: "Location & Contact" },
  ];

  return (
    <div className={styles.pageShell}>
      {/* 1. Top Breadcrumb Bar */}
      <div className={styles.breadcrumbBar}>
        <nav aria-label="Breadcrumb" className={styles.breadcrumbNav}>
          <HistoryNavButtons fallbackBackHref="/health-network" />
          <Link href="/" className={styles.crumbHome}>
            <Home size={14} aria-hidden="true" />
            <span>Home</span>
          </Link>
          <span>&gt;</span>
          <Link href="/healthcare" className={styles.crumbLink}>
            Healthcare Assistance
          </Link>
          <span>&gt;</span>
          <Link href="/health-network" className={styles.crumbLink}>
            Partner Centers
          </Link>
          <span>&gt;</span>
          <span className={styles.crumbCurrent}>Center Details</span>
        </nav>

        <span className={styles.routeBadge}>
          Partner Healthcare Center – Details &amp; Facilities
        </span>
      </div>

      {/* 2. Top 3-Part Hero Card */}
      <section className={styles.heroCard} aria-labelledby="center-title">
        <div className={styles.heroPhotoBox}>
          {center.heroPhotoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={center.heroPhotoUrl}
              alt={center.heroPhotoAlt}
              className={styles.heroPhotoImg}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src="/images/health-network-clinic.webp"
              alt={center.centerName}
              className={styles.heroPhotoImg}
            />
          )}
        </div>

        <div>
          <div className={styles.heroTitleRow}>
            <h1 id="center-title" className={styles.heroTitle}>
              {center.centerName}
            </h1>
            <BadgeCheck
              size={20}
              className={styles.icoBlue}
              aria-label="Verified healthcare center"
            />
          </div>

          <span className={styles.verifiedPill}>
            <CheckCircle2 size={13} aria-hidden="true" />
            <span>Partner Healthcare Center (Verified)</span>
          </span>

          <div className={styles.heroMetaList}>
            <div className={styles.heroMetaItem}>
              <MapPin size={14} className={styles.icoGreen} aria-hidden="true" />
              <span>
                {center.address}, {center.pinCode}
              </span>
            </div>

            <div className={styles.heroMetaRow}>
              <span className={styles.heroMetaItem}>
                <Building2
                  size={14}
                  className={styles.icoGreen}
                  aria-hidden="true"
                />
                <span>{center.typeLabel}</span>
              </span>
              {center.publicPhone && (
                <span className={styles.heroMetaItem}>
                  <Phone
                    size={14}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <a href={`tel:${center.publicPhone}`}>{center.publicPhone}</a>
                </span>
              )}
            </div>

            {center.publicEmail && (
              <div className={styles.heroMetaItem}>
                <Mail size={14} className={styles.icoGreen} aria-hidden="true" />
                <a href={`mailto:${center.publicEmail}`}>{center.publicEmail}</a>
              </div>
            )}

            {summarizedHours && (
              <div className={styles.heroMetaItem}>
                <Clock
                  size={14}
                  className={styles.icoGreen}
                  aria-hidden="true"
                />
                <span>{summarizedHours}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Hero Box: CareGanga Contribution & Discount */}
        <div className={styles.contribCard}>
          <div className={styles.contribHead}>
            <HandHeart size={15} aria-hidden="true" />
            <span>CareGanga Contribution &amp; Discount</span>
          </div>
          <div className={styles.contribGrid}>
            <div className={styles.contribTile}>
              <span>Doctor Consultation</span>
              <strong>
                {primaryBenefit
                  ? primaryBenefit.supportLabel
                  : "Policy Checked at Booking"}
              </strong>
            </div>
            <div className={styles.contribTile}>
              <span>Lab &amp; Diagnostics</span>
              <strong>
                {labs.length > 0
                  ? `${labs.length} Approved Tests`
                  : "Center Rates"}
              </strong>
            </div>
            <div className={styles.contribTile}>
              <span>Medicine Order</span>
              <strong>
                {partnerOffers.some((o) =>
                  o.serviceKind.toUpperCase().includes("MED")
                )
                  ? "Partner Listed"
                  : "Enquire at Center"}
              </strong>
            </div>
            <div className={styles.contribTile}>
              <span>Nursing / OT</span>
              <strong>
                {partnerOffers.some(
                  (o) =>
                    o.serviceKind.toUpperCase().includes("NURS") ||
                    o.serviceKind.toUpperCase().includes("PROC")
                )
                  ? "Partner Listed"
                  : "Enquire at Center"}
              </strong>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Horizontal Sub-Navigation Bar */}
      <nav className={styles.subNav} aria-label="Center sections">
        {navTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setActiveTab(t.id);
              const el = document.getElementById(t.id);
              if (el) {
                el.scrollIntoView({ behavior: "smooth", block: "center" });
              }
            }}
            className={
              activeTab === t.id ? styles.subNavTabActive : styles.subNavTab
            }
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* 4. Aligned 2-Band 3-Column Workspace (3 / 6 / 3) */}
      <div className={styles.bandGrid}>
        {/* Band 1: About This Center | Available Services & Pricing | Quick Actions */}
        <div className={styles.bandRow}>
          <section
            id="overview"
            className={`${styles.card} ${
              activeTab === "overview" ? styles.highlightedCard : ""
            }`}
          >
            <div className={styles.cardHead}>
              <h2 className={styles.cardHeadTitle}>
                <Info size={15} aria-hidden="true" />
                <span>About This Center</span>
              </h2>
            </div>
            <div className={styles.cardBody}>
              <p className={styles.aboutText}>
                {center.description ||
                  `${center.centerName} is a verified ${center.typeLabel.toLowerCase()} operated by ${center.providerName} within the CareGanga Healthcare Network.`}
              </p>
              <ul className={styles.checkList}>
                <li>
                  <CheckCircle2
                    size={14}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>Verified &amp; Partner Center</span>
                </li>
                <li>
                  <CheckCircle2
                    size={14}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>
                    {benefits.length > 0
                      ? "Foundation Contribution Available"
                      : "Transparent Approved Pricing"}
                  </span>
                </li>
                <li>
                  <CheckCircle2
                    size={14}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>Quality &amp; Affordable Healthcare</span>
                </li>
                <li>
                  <CheckCircle2
                    size={14}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>Verified Doctors &amp; Published Timings</span>
                </li>
              </ul>
            </div>
          </section>

          <section
            id="services"
            className={`${styles.card} ${
              activeTab === "services" || activeTab === "pricing"
                ? styles.highlightedCard
                : ""
            }`}
          >
            <div className={styles.cardHead}>
              <h2 className={styles.cardHeadTitle}>
                <ListChecks size={15} aria-hidden="true" />
                <span>Available Services at This Center</span>
              </h2>
            </div>

            <div className={styles.cardBody}>
              {center.serviceNames.length > 0 ? (
                <div className={styles.pastelGrid}>
                  {center.serviceNames.slice(0, 5).map((srv, idx) => (
                    <div
                      key={srv}
                      className={styles.pastelTile}
                      style={{
                        background: PASTEL_COLORS[idx % PASTEL_COLORS.length],
                      }}
                    >
                      {idx % 3 === 0 ? (
                        <Stethoscope
                          size={18}
                          className={styles.icoGreen}
                          aria-hidden="true"
                        />
                      ) : idx % 3 === 1 ? (
                        <Microscope
                          size={18}
                          className={styles.icoGreen}
                          aria-hidden="true"
                        />
                      ) : (
                        <Pill
                          size={18}
                          className={styles.icoGreen}
                          aria-hidden="true"
                        />
                      )}
                      <span>{srv}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className={styles.aboutText}>
                  {center.typeLabel} services published by {center.providerName}.
                </p>
              )}

              {/* Consultation & Service Pricing Table */}
              <div id="pricing" className={styles.pricingCreamBox}>
                <div className={styles.pricingHead}>
                  <HeartPulse
                    size={16}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>
                    Consultation &amp; Service Pricing (After CareGanga
                    Contribution)
                  </span>
                </div>

                <div className={styles.pricingTableWrap}>
                  <table className={styles.pricingTable}>
                    <thead>
                      <tr>
                        <th>Service</th>
                        <th>Actual Fee (₹)</th>
                        <th>CareGanga Support</th>
                        <th>Payable (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {benefits.length > 0 ? (
                        benefits.slice(0, 4).map((b, idx) => (
                          <tr key={`${b.title}-${idx}`}>
                            <td>
                              <strong>{b.title}</strong>
                            </td>
                            <td>
                              {b.feeMinor !== null ? (
                                <span className={styles.strikeFee}>
                                  {formatINR(b.feeMinor)}
                                </span>
                              ) : (
                                "Verified at booking"
                              )}
                            </td>
                            <td>
                              <span className={styles.supportText}>
                                {b.supportLabel}
                              </span>
                            </td>
                            <td>
                              {b.payableMinor !== null ? (
                                <span className={styles.payableBadge}>
                                  {formatINR(b.payableMinor)}
                                </span>
                              ) : (
                                "Checked at booking"
                              )}
                            </td>
                          </tr>
                        ))
                      ) : doctors[0]?.feeMinor ? (
                        <tr>
                          <td>
                            <strong>Doctor Consultation</strong>
                          </td>
                          <td>{formatINR(doctors[0].feeMinor)}</td>
                          <td>Center-controlled</td>
                          <td>
                            <span className={styles.payableBadge}>
                              {formatINR(doctors[0].feeMinor)}
                            </span>
                          </td>
                        </tr>
                      ) : null}

                      {labs.slice(0, 2).map((lab) => (
                        <tr key={lab.offerRef}>
                          <td>
                            <strong>Lab: {lab.name}</strong>
                          </td>
                          <td>{formatINR(Number(lab.basePriceMinor))}</td>
                          <td>Partner commercial price</td>
                          <td>
                            <span className={styles.payableBadge}>
                              {formatINR(Number(lab.patientPriceMinor))}
                            </span>
                          </td>
                        </tr>
                      ))}

                      {partnerOffers.slice(0, 2).map((po, i) => (
                        <tr key={`${po.name}-${i}`}>
                          <td>
                            <strong>{po.name}</strong>
                          </td>
                          <td>
                            {po.indicativePriceMinor
                              ? formatINR(Number(po.indicativePriceMinor))
                              : "On enquiry"}
                          </td>
                          <td>Indicative partner offer</td>
                          <td>
                            {po.indicativePriceMinor
                              ? formatINR(Number(po.indicativePriceMinor))
                              : "Enquire at center"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <p className={styles.policyNote}>
                  Conditional, currently active policies; not a discount
                  guarantee. Eligibility, verified fee, consent, and accepted
                  contribution are checked when you book. {partnerCaution}
                </p>
              </div>
            </div>
          </section>

          <section className={styles.card} aria-label="Quick Actions">
            <div className={styles.cardHead}>
              <h2 className={styles.cardHeadTitle}>
                <Zap size={15} color="#facc15" aria-hidden="true" />
                <span>Quick Actions</span>
              </h2>
            </div>
            <div className={styles.cardBody}>
              <div className={styles.quickActionsStack}>
                {doctors.length > 0 ? (
                  <Link
                    href={`/health-network/doctors/${encodeURIComponent(
                      doctors[0].doctorRef
                    )}/schedule?center=${encodeURIComponent(center.slug)}`}
                    className={styles.qaBtnGreen}
                  >
                    <Calendar size={15} aria-hidden="true" />
                    <span>Book Doctor Appointment</span>
                  </Link>
                ) : (
                  <a href="#doctors" className={styles.qaBtnGreen}>
                    <Calendar size={15} aria-hidden="true" />
                    <span>Book Doctor Appointment</span>
                  </a>
                )}

                <Link
                  href={`/health-network/lab-tests?center=${encodeURIComponent(
                    center.slug
                  )}`}
                  className={styles.qaBtnBlue}
                >
                  <FlaskConical size={15} aria-hidden="true" />
                  <span>Book Lab Test</span>
                </Link>

                <Link href="/healthcare?tab=pharmacy" className={styles.qaBtnAmber}>
                  <ShoppingCart size={15} aria-hidden="true" />
                  <span>Order Medicine</span>
                </Link>

                <Link href="/healthcare?tab=nursing" className={styles.qaBtnPurple}>
                  <BedDouble size={15} aria-hidden="true" />
                  <span>Book Nursing / OT Service</span>
                </Link>

                {center.publicPhone && (
                  <a
                    href={`tel:${center.publicPhone}`}
                    className={styles.qaBtnWhite}
                  >
                    <Phone
                      size={15}
                      className={styles.icoGreen}
                      aria-hidden="true"
                    />
                    <span>Enquiry / Call Now</span>
                  </a>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Band 2: Center Facilities | Our Doctors + Today's Availability | Location & Map + Contact */}
        <div className={styles.bandRow}>
          <section
            id="facilities"
            className={`${styles.card} ${
              activeTab === "facilities" ? styles.highlightedCard : ""
            }`}
          >
            <div className={styles.cardHead}>
              <h2 className={styles.cardHeadTitle}>
                <Building2 size={15} aria-hidden="true" />
                <span>Center Facilities</span>
              </h2>
            </div>
            <div className={styles.facilitiesGrid}>
              {facilityList.length > 0 ? (
                facilityList.slice(0, 8).map((fac, idx) => (
                  <div key={`${fac}-${idx}`} className={styles.facilityTile}>
                    {idx % 4 === 0 ? (
                      <Stethoscope
                        size={18}
                        className={styles.icoGreen}
                        aria-hidden="true"
                      />
                    ) : idx % 4 === 1 ? (
                      <FlaskConical
                        size={18}
                        className={styles.icoGreen}
                        aria-hidden="true"
                      />
                    ) : idx % 4 === 2 ? (
                      <Activity
                        size={18}
                        className={styles.icoGreen}
                        aria-hidden="true"
                      />
                    ) : (
                      <Pill
                        size={18}
                        className={styles.icoGreen}
                        aria-hidden="true"
                      />
                    )}
                    <span>{fac}</span>
                  </div>
                ))
              ) : (
                <p className={styles.aboutText} style={{ gridColumn: "1 / -1" }}>
                  Contact the center to confirm available on-site facilities.
                </p>
              )}
            </div>
          </section>

          {/* Center-Bottom Split: Our Doctors + Today's Availability */}
          <div className={styles.centerSplit}>
            <section
              id="doctors"
              className={`${styles.card} ${
                activeTab === "doctors" ? styles.highlightedCard : ""
              }`}
            >
              <div className={styles.subCardHead}>
                <h2 className={styles.subCardTitle}>
                  <Users size={15} className={styles.icoGreen} aria-hidden="true" />
                  <span>Our Doctors (Available at This Center)</span>
                </h2>
                <Link
                  href={`/health-network?tab=doctors&center=${encodeURIComponent(
                    center.slug
                  )}`}
                  className={styles.viewAllLink}
                >
                  <span>View All Doctors</span>
                  <ArrowRight size={12} aria-hidden="true" />
                </Link>
              </div>

              <div className={styles.doctorsRow}>
                {doctors.length > 0 ? (
                  doctors.map((d) => (
                    <article key={d.doctorRef} className={styles.docMiniCard}>
                      <div className={styles.docMiniTop}>
                        <div className={styles.docMiniAvatar} aria-hidden="true">
                          {initials(d.doctorName)}
                        </div>
                        <div className={styles.docMiniMeta}>
                          <strong>{d.doctorName}</strong>
                          <span>
                            {d.specialties[0] ?? "Verified Specialist"}
                          </span>
                          {d.qualifications.length > 0 && (
                            <span>{d.qualifications.join(", ")}</span>
                          )}
                        </div>
                      </div>
                      <div
                        style={{
                          fontSize: "0.7rem",
                          color: "#334155",
                          fontWeight: 600,
                        }}
                      >
                        {d.feeMinor !== null
                          ? `In-person fee: ${formatINR(d.feeMinor)}`
                          : "Fee checked at booking"}
                      </div>
                      <Link
                        href={`/health-network/doctors/${encodeURIComponent(
                          d.doctorRef
                        )}/schedule?center=${encodeURIComponent(center.slug)}`}
                        className={styles.bookNowBtn}
                      >
                        Book Now
                      </Link>
                    </article>
                  ))
                ) : (
                  <p className={styles.aboutText}>
                    No doctors currently listed at this center.
                  </p>
                )}
              </div>
            </section>

            <section
              id="availability"
              className={`${styles.card} ${
                activeTab === "availability" ? styles.highlightedCard : ""
              }`}
              style={{ overflow: "visible" }}
            >
              <div className={styles.subCardHead}>
                <h2 className={styles.subCardTitle}>
                  <Calendar
                    size={15}
                    className={styles.icoGreen}
                    aria-hidden="true"
                  />
                  <span>Today&apos;s Availability</span>
                </h2>
                <div className={styles.compactSelectWrap}>
                  <HealthSelect
                    value={selectedDate}
                    options={dateOptions}
                    onChange={setSelectedDate}
                    ariaLabel="Select availability date"
                  />
                </div>
              </div>

              <table className={styles.deptTable}>
                <thead>
                  <tr>
                    <th>Department</th>
                    <th>Doctors</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {departmentRows.length > 0 ? (
                    departmentRows.map((row) => (
                      <tr key={row.department}>
                        <td>
                          <strong>{row.department}</strong>
                        </td>
                        <td style={{ color: "#0b6e31", fontWeight: 700 }}>
                          {row.doctorCount} Verified
                        </td>
                        <td>
                          <Link
                            href={`/health-network/doctors/${encodeURIComponent(
                              row.firstDoctorRef
                            )}/schedule?center=${encodeURIComponent(
                              center.slug
                            )}&date=${encodeURIComponent(selectedDate)}`}
                            className={styles.bookSmallPill}
                          >
                            Book
                          </Link>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={3}>Check center contact for timings.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </section>
          </div>

          {/* Right Column of Band 2: Location & Map + Compact Contact */}
          <div className={styles.colStack}>
            <section
              id="contact"
              className={`${styles.card} ${
                activeTab === "contact" ? styles.highlightedCard : ""
              }`}
              aria-label="Location and Map"
            >
              <div className={styles.cardHead}>
                <h2 className={styles.cardHeadTitle}>
                  <MapPin size={15} aria-hidden="true" />
                  <span>Location &amp; Map</span>
                </h2>
              </div>
              <div className={styles.cardBody}>
                <CenterLocationMap
                  centerName={center.centerName}
                  address={center.address}
                  pinCode={center.pinCode}
                  latitude={center.latitude}
                  longitude={center.longitude}
                />
              </div>
            </section>

            <div className={styles.contactCard}>
              <strong style={{ color: "#0f172a", fontSize: "0.8rem" }}>
                Contact &amp; Support
              </strong>
              {center.publicPhone && (
                <div className={styles.heroMetaItem}>
                  <Phone size={13} className={styles.icoGreen} aria-hidden="true" />
                  <a href={`tel:${center.publicPhone}`}>{center.publicPhone}</a>
                </div>
              )}
              {center.publicEmail && (
                <div className={styles.heroMetaItem}>
                  <Mail size={13} className={styles.icoGreen} aria-hidden="true" />
                  <a href={`mailto:${center.publicEmail}`}>{center.publicEmail}</a>
                </div>
              )}
              <div className={styles.supportRow}>
                <Headphones size={13} aria-hidden="true" />
                <span>
                  Need help?{" "}
                  <Link href="/contact" style={{ color: "#0b6e31", fontWeight: 700 }}>
                    Contact CareGanga
                  </Link>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
