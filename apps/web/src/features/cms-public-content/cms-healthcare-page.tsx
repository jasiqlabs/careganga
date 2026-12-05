"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { HistoryNavButtons } from "../health-network/history-nav-buttons";
import {
  ArrowRight,
  BadgePercent,
  BedDouble,
  Bone,
  Building2,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronRight,
  Droplet,
  ExternalLink,
  FlaskConical,
  Headset,
  HeartHandshake,
  HeartPulse,
  IndianRupee,
  LayoutGrid,
  Leaf,
  LogIn,
  MapPin,
  MapPinned,
  Microscope,
  Pill,
  Search,
  ShieldCheck,
  Smile,
  Stethoscope,
  X,
} from "lucide-react";
import type { PublicCmsPage } from "./cms-public-page";
import type { PublicCmsNavigation } from "./cms-public-source";
import type { PublicLabOffersResult } from "../diagnostics/public-lab-offers";
import type { currentConsultationBenefits } from "../healthcare-assistance/public-consultation-benefits";
import type { DirectoryResult, PublicArea, PublicCenter } from "../health-network/public-directory-source";

type ConsultationBenefitsResult = Awaited<ReturnType<typeof currentConsultationBenefits>>;

const CATEGORY_CODE_MAP: Record<string, string> = {
  "poly clinic": "POLYCLINIC",
  polyclinic: "POLYCLINIC",
  "diagnostic centre": "DIAGNOSTIC_CENTER",
  "diagnostic center": "DIAGNOSTIC_CENTER",
  "dental clinic": "DENTAL_CLINIC",
  "medical laboratories": "MEDICAL_LABORATORY",
  "medical laboratory": "MEDICAL_LABORATORY",
  "hospital & nursing home": "HOSPITAL",
  "hospital and nursing home": "HOSPITAL",
  "retail pharmacy": "PHARMACY",
  "orthopedic centre": "ORTHOPEDIC_CLINIC",
  "orthopedic center": "ORTHOPEDIC_CLINIC",
  "homoeopathy centre": "HOMEOPATHY_CLINIC",
  "homeopathy centre": "HOMEOPATHY_CLINIC",
  "ayurvedic centre": "AYURVEDIC_CLINIC",
  "ayurvedic center": "AYURVEDIC_CLINIC",
};

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function resolveCategoryCode(title: string): string {
  return CATEGORY_CODE_MAP[title.trim().toLowerCase()] ?? "";
}

const SERVICE_FALLBACK_IMAGES: Record<string, string> = {
  POLYCLINIC: "/images/services/poly-clinic.webp",
  DIAGNOSTIC_CENTER: "/images/services/diagnostic-centre.webp",
  DENTAL_CLINIC: "/images/services/dental-clinic.webp",
  MEDICAL_LABORATORY: "/images/services/medical-laboratory.webp",
  HOSPITAL: "/images/services/hospital-nursing-home.webp",
  NURSING_HOME: "/images/services/hospital-nursing-home.webp",
  PHARMACY: "/images/services/retail-pharmacy.webp",
  ORTHOPEDIC_CLINIC: "/images/services/orthopedic-centre.webp",
  HOMEOPATHY_CLINIC: "/images/services/homoeopathy-centre.webp",
  AYURVEDIC_CLINIC: "/images/services/ayurvedic-centre.webp",
};

function getFallbackServiceImage(code: string, title: string): string {
  if (code && SERVICE_FALLBACK_IMAGES[code]) return SERVICE_FALLBACK_IMAGES[code];
  const resolved = resolveCategoryCode(title);
  if (resolved && SERVICE_FALLBACK_IMAGES[resolved]) return SERVICE_FALLBACK_IMAGES[resolved];
  return "/images/services/poly-clinic.webp";
}

function getServiceIcon(title: string) {
  const key = title.trim().toLowerCase();
  if (key.includes("poly") || key.includes("consult")) return Stethoscope;
  if (key.includes("diagnostic")) return Microscope;
  if (key.includes("dental") || key.includes("tooth")) return Smile;
  if (key.includes("lab") || key.includes("pathology")) return FlaskConical;
  if (key.includes("hospital") || key.includes("nursing")) return BedDouble;
  if (key.includes("pharmacy") || key.includes("medicine")) return Pill;
  if (key.includes("ortho")) return Bone;
  if (key.includes("homoeo") || key.includes("homeo")) return Droplet;
  if (key.includes("ayur")) return Leaf;
  return HeartPulse;
}

function formatPaise(minor: string): string {
  const num = Number(minor);
  if (!Number.isFinite(num)) return "\u20B90";
  return "\u20B9" + (num / 100).toLocaleString("en-IN", { minimumFractionDigits: num % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 });
}

export function CmsHealthcareView({
  page,
  navigation: _navigation,
  benefits,
  labOffers,
  areas = [],
  centers,
}: {
  page: PublicCmsPage;
  navigation?: PublicCmsNavigation | null;
  benefits?: ConsultationBenefitsResult | null;
  labOffers?: PublicLabOffersResult | null;
  areas?: PublicArea[];
  centers?: DirectoryResult<PublicCenter> | null;
}) {
  const categoriesSection = page.sections.find((s) => s.kind === "HEALTHCARE_CATEGORIES");
  const cf = categoriesSection?.fields ?? {};

  const categories = useMemo(() => {
    const raw = Array.isArray(cf.categories) ? cf.categories : [];
    return raw
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item)))
      .map((item, idx) => ({
        title: str(item.title),
        description: str(item.description),
        code: resolveCategoryCode(str(item.title)),
        asset: page.assets.find((a) => a.role === "FEATURE" && a.order === idx),
      }))
      .filter((c) => c.title.length > 0);
  }, [cf.categories, page.assets]);

  const selectableCategories = useMemo(
    () => categories.filter((c) => c.code.length > 0),
    [categories]
  );

  const districts = useMemo(
    () => areas.filter((a) => a.level === "DISTRICT"),
    [areas]
  );

  const [selectedService, setSelectedService] = useState("");
  const [selectedDistrict, setSelectedDistrict] = useState("");
  const [selectedCenterType, setSelectedCenterType] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [openMenu, setOpenMenu] = useState<"service" | "district" | "centerType" | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const searchBarRef = useRef<HTMLFormElement>(null);

  const filteredCenters = useMemo(() => {
    if (!centers || centers.state !== "READY") return [];
    const pinTrim = pinCode.trim();
    const districtLabel = selectedDistrict
      ? (districts.find((d) => d.value === selectedDistrict)?.label ?? "").toLowerCase()
      : "";
    return centers.items.filter((c) => {
      if (selectedCenterType && c.type !== selectedCenterType) return false;
      if (pinTrim && !c.pinCode.startsWith(pinTrim)) return false;
      if (districtLabel && !c.address.toLowerCase().includes(districtLabel)) return false;
      return true;
    });
  }, [centers, selectedCenterType, pinCode, selectedDistrict, districts]);

  useEffect(() => {
    if (!openMenu && !mapOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (openMenu && searchBarRef.current && !searchBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenu(null);
        setMapOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu, mapOpen]);

  const selectedStateRef = useMemo(() => {
    if (!selectedDistrict) return "";
    return districts.find((d) => d.value === selectedDistrict)?.parentRef ?? "";
  }, [districts, selectedDistrict]);

  const selectedServiceLabel = selectedService || "Select Service";
  const selectedDistrictLabel =
    districts.find((d) => d.value === selectedDistrict)?.label || "All Districts";
  const selectedCenterTypeLabel =
    selectableCategories.find((c) => c.code === selectedCenterType)?.title || "All Centers";

  const sectionHeading = str(cf.heading);
  const sectionIntro = str(cf.intro);

  // Dynamic Doctor Consultation metric from CG-17 approved policies
  const doctorMetric = useMemo(() => {
    if (benefits?.state !== "READY" || benefits.items.length === 0) {
      return { top: "Policy", bottom: "At Booking" };
    }
    const percentRates = benefits.items
      .filter((i) => i.mode === "PERCENT" && i.percentBasisPoints !== null)
      .map((i) => Math.round((i.percentBasisPoints ?? 0) / 100));
    if (percentRates.length > 0) {
      const maxPct = Math.max(...percentRates);
      const minPct = Math.min(...percentRates);
      return {
        top: minPct === maxPct ? `${maxPct}%` : `Upto ${maxPct}%`,
        bottom: "Contribution",
      };
    }
    const fixedAmounts = benefits.items
      .filter((i) => i.mode === "FIXED" && i.fixedSupportMinor !== null)
      .map((i) => Number(i.fixedSupportMinor ?? 0))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (fixedAmounts.length > 0) {
      const maxFixed = Math.max(...fixedAmounts);
      return {
        top: `Upto ${formatPaise(String(maxFixed))}`,
        bottom: "Contribution",
      };
    }
    return { top: "Policy", bottom: "At Booking" };
  }, [benefits]);

  // Dynamic Lab Test & Diagnostics metric from CG-16 approved lab offers
  const labMetric = useMemo(() => {
    if (labOffers?.state !== "READY" || labOffers.items.length === 0) {
      return { top: "Approved", bottom: "Lab Rates" };
    }
    const discounts = labOffers.items
      .map((o) => {
        const base = Number(o.basePriceMinor);
        const patient = Number(o.patientPriceMinor);
        if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(patient) || patient >= base) return 0;
        return Math.round(((base - patient) / base) * 100);
      })
      .filter((d) => d > 0);
    if (discounts.length > 0) {
      const maxDiscount = Math.max(...discounts);
      return { top: `Upto ${maxDiscount}%`, bottom: "Discount" };
    }
    return { top: "Approved", bottom: "Lab Rates" };
  }, [labOffers]);

  const labsHref = "/health-network/lab-tests";

  return (
    <div className="cg-hc-root" style={{ overflowX: "hidden", maxWidth: "100%" }}>
      {/* 1. Top Two-Column Split Hero Banner + Compact Search Bar */}
      <div className="cg-hc-body cg-hc-body-compact">
        <div className="cg-hc-container">
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              marginBottom: 10,
              fontSize: "0.78rem",
              color: "#475569",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, minWidth: 0 }}>
              <HistoryNavButtons fallbackBackHref="/" />
              <Link href="/" style={{ textDecoration: "none", fontWeight: 600 }}>
                Home
              </Link>
              <span aria-hidden="true">&gt;</span>
              <span style={{ color: "#0b6e31", fontWeight: 700 }}>
                Healthcare Assistance
              </span>
            </div>
          </div>
          <section className="cg-hc-split-hero" aria-label="CareGanga Healthcare Assistance Overview">
            {/* Left Banner Card (~55% / 7 cols) */}
            <div className="cg-hc-hero-left">
              <div className="cg-hc-hero-left-content">
                <h1 className="cg-hc-split-title">
                  CareGanga
                  <span>Healthcare Assistance</span>
                </h1>
                <p className="cg-hc-split-sub">
                  A Complete Healthcare Network with Trusted &amp; Partner Services
                </p>
                <ul className="cg-hc-split-checklist">
                  <li>
                    <span className="cg-hc-check-dot" aria-hidden="true">
                      <Check size={11} strokeWidth={3} />
                    </span>
                    <span>Verified Centers &amp; Professionals</span>
                  </li>
                  <li>
                    <span className="cg-hc-check-dot" aria-hidden="true">
                      <Check size={11} strokeWidth={3} />
                    </span>
                    <span>Affordable &amp; Quality Care</span>
                  </li>
                  <li>
                    <span className="cg-hc-check-dot" aria-hidden="true">
                      <Check size={11} strokeWidth={3} />
                    </span>
                    <span>Foundation Contribution &amp; Discount</span>
                  </li>
                  <li>
                    <span className="cg-hc-check-dot" aria-hidden="true">
                      <Check size={11} strokeWidth={3} />
                    </span>
                    <span>Easy Online Booking &amp; Support</span>
                  </li>
                </ul>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 8,
                    marginTop: 12,
                  }}
                >
                  <Link
                    href="/patients/me"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "7px 14px",
                      borderRadius: 999,
                      background: "linear-gradient(90deg, #FACC15 0%, #EAB308 100%)",
                      color: "#0F172A",
                      fontSize: "0.78rem",
                      fontWeight: 800,
                      textDecoration: "none",
                      boxShadow: "0 2px 8px rgba(0, 0, 0, 0.18)",
                    }}
                  >
                    <LogIn size={14} aria-hidden="true" />
                    <span>Patient Login / My Profile</span>
                  </Link>
                  <Link
                    href="/health-network?tab=doctors"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "7px 14px",
                      borderRadius: 999,
                      background: "rgba(255, 255, 255, 0.14)",
                      border: "1px solid rgba(255, 255, 255, 0.35)",
                      color: "#FFFFFF",
                      fontSize: "0.78rem",
                      fontWeight: 700,
                      textDecoration: "none",
                    }}
                  >
                    <span>Find Doctors &amp; Book</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="cg-hc-hero-left-media">
                <img
                  src="/images/healthcare-hero-doctor-patient.webp"
                  alt="CareGanga doctor speaking with an elderly patient"
                />
              </div>

              <svg
                className="cg-hc-hero-wave"
                viewBox="0 0 800 90"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M0,45 C180,95 430,15 800,62 L800,90 L0,90 Z"
                  fill="url(#cgHcGoldWave)"
                />
                <defs>
                  <linearGradient id="cgHcGoldWave" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#eab308" />
                    <stop offset="55%" stopColor="#facc15" />
                    <stop offset="100%" stopColor="#fde047" />
                  </linearGradient>
                </defs>
              </svg>
            </div>

            {/* Right Banner Card: CareGanga Contribution & Discount (~45% / 5 cols) */}
            <div className="cg-hc-hero-right">
              <div className="cg-hc-contrib-head">
                <span className="cg-hc-contrib-head-ico" aria-hidden="true">
                  <HeartHandshake size={28} strokeWidth={2.2} />
                </span>
                <h2>CareGanga Contribution &amp; Discount</h2>
              </div>

              <div className="cg-hc-contrib-grid">
                <div className="cg-hc-contrib-col">
                  <span className="cg-hc-contrib-ico cg-ico-green" aria-hidden="true">
                    <Stethoscope size={40} strokeWidth={2.2} />
                  </span>
                  <span className="cg-hc-contrib-label">Doctor Consultation</span>
                  <div className="cg-hc-contrib-pill">
                    <strong>{doctorMetric.top}</strong>
                    <span>{doctorMetric.bottom}</span>
                  </div>
                </div>

                <div className="cg-hc-contrib-col">
                  <span className="cg-hc-contrib-ico cg-ico-blue" aria-hidden="true">
                    <FlaskConical size={40} strokeWidth={2.2} />
                  </span>
                  <span className="cg-hc-contrib-label">Lab Test &amp; Diagnostics</span>
                  <div className="cg-hc-contrib-pill">
                    <strong>{labMetric.top}</strong>
                    <span>{labMetric.bottom}</span>
                  </div>
                </div>

                <div className="cg-hc-contrib-col">
                  <span className="cg-hc-contrib-ico cg-ico-green" aria-hidden="true">
                    <Pill size={40} strokeWidth={2.2} />
                  </span>
                  <span className="cg-hc-contrib-label">Medicine Order</span>
                  <div className="cg-hc-contrib-pill">
                    <strong>Partner</strong>
                    <span>Listing</span>
                  </div>
                </div>

                <div className="cg-hc-contrib-col">
                  <span className="cg-hc-contrib-ico cg-ico-purple" aria-hidden="true">
                    <BedDouble size={40} strokeWidth={2.2} />
                  </span>
                  <span className="cg-hc-contrib-label">Nursing &amp; OT Services</span>
                  <div className="cg-hc-contrib-pill">
                    <strong>Partner</strong>
                    <span>Listing</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="cg-hc-searchbar-wrap" aria-label="Find and book healthcare service">
            <form
              ref={searchBarRef}
              className="cg-hc-searchbar-form"
              action="/health-network"
              method="get"
              aria-label="Search verified healthcare services and centers"
            >
              <input type="hidden" name="tab" value="centers" />
              {selectedService && <input type="hidden" name="service" value={selectedService} />}
              {selectedDistrict && <input type="hidden" name="district" value={selectedDistrict} />}
              {selectedStateRef && <input type="hidden" name="state" value={selectedStateRef} />}
              {selectedCenterType && <input type="hidden" name="category" value={selectedCenterType} />}

              {/* Left Title Badge */}
              <div className="cg-hc-searchbar-badge">
                <Search size={18} className="cg-hc-searchbar-badge-ico" aria-hidden="true" />
                <span>Find &amp; Book Healthcare Service</span>
              </div>

              {/* Field 1: Select Service (Custom Dropdown) */}
              <div className="cg-hc-bar-field">
                <span id="cg-hc-service-label" className="cg-hc-sr-only">
                  Select Service
                </span>
                <button
                  type="button"
                  className={`cg-hc-bar-trigger ${openMenu === "service" ? "is-open" : ""}`}
                  aria-haspopup="listbox"
                  aria-expanded={openMenu === "service"}
                  aria-labelledby="cg-hc-service-label"
                  onClick={() => setOpenMenu((m) => (m === "service" ? null : "service"))}
                >
                  <LayoutGrid size={16} className="cg-hc-bar-ico" aria-hidden="true" />
                  <span className="cg-hc-bar-value">{selectedServiceLabel}</span>
                  <ChevronDown
                    size={15}
                    className={`cg-hc-bar-chev ${openMenu === "service" ? "is-rotated" : ""}`}
                    aria-hidden="true"
                  />
                </button>
                {openMenu === "service" && (
                  <ul className="cg-hc-bar-menu" role="listbox" aria-labelledby="cg-hc-service-label">
                    <li>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selectedService === ""}
                        className={`cg-hc-bar-option ${selectedService === "" ? "is-selected" : ""}`}
                        onClick={() => {
                          setSelectedService("");
                          setOpenMenu(null);
                        }}
                      >
                        <span>Select Service</span>
                        {selectedService === "" && <Check size={14} aria-hidden="true" />}
                      </button>
                    </li>
                    {categories.map((cat) => {
                      const active = selectedService === cat.title;
                      return (
                        <li key={cat.title}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={active}
                            className={`cg-hc-bar-option ${active ? "is-selected" : ""}`}
                            onClick={() => {
                              setSelectedService(cat.title);
                              setOpenMenu(null);
                            }}
                          >
                            <span>{cat.title}</span>
                            {active && <Check size={14} aria-hidden="true" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Field 2: Location (District) (Custom Dropdown) */}
              <div className="cg-hc-bar-field cg-hc-bar-field-labeled">
                <span id="cg-hc-district-label" className="cg-hc-bar-float-label">
                  Location (District)
                </span>
                <button
                  type="button"
                  className={`cg-hc-bar-trigger ${openMenu === "district" ? "is-open" : ""}`}
                  aria-haspopup="listbox"
                  aria-expanded={openMenu === "district"}
                  aria-labelledby="cg-hc-district-label"
                  onClick={() => setOpenMenu((m) => (m === "district" ? null : "district"))}
                >
                  <MapPin size={16} className="cg-hc-bar-ico" aria-hidden="true" />
                  <span className="cg-hc-bar-value">{selectedDistrictLabel}</span>
                  <ChevronDown
                    size={15}
                    className={`cg-hc-bar-chev ${openMenu === "district" ? "is-rotated" : ""}`}
                    aria-hidden="true"
                  />
                </button>
                {openMenu === "district" && (
                  <ul className="cg-hc-bar-menu" role="listbox" aria-labelledby="cg-hc-district-label">
                    <li>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selectedDistrict === ""}
                        className={`cg-hc-bar-option ${selectedDistrict === "" ? "is-selected" : ""}`}
                        onClick={() => {
                          setSelectedDistrict("");
                          setOpenMenu(null);
                        }}
                      >
                        <span>All Districts</span>
                        {selectedDistrict === "" && <Check size={14} aria-hidden="true" />}
                      </button>
                    </li>
                    {districts.map((d) => {
                      const active = selectedDistrict === d.value;
                      return (
                        <li key={d.value}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={active}
                            className={`cg-hc-bar-option ${active ? "is-selected" : ""}`}
                            onClick={() => {
                              setSelectedDistrict(d.value);
                              setOpenMenu(null);
                            }}
                          >
                            <span>{d.label}</span>
                            {active && <Check size={14} aria-hidden="true" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Field 3: Center Type (Custom Dropdown) */}
              <div className="cg-hc-bar-field cg-hc-bar-field-labeled">
                <span id="cg-hc-center-type-label" className="cg-hc-bar-float-label">
                  Center Type
                </span>
                <button
                  type="button"
                  className={`cg-hc-bar-trigger ${openMenu === "centerType" ? "is-open" : ""}`}
                  aria-haspopup="listbox"
                  aria-expanded={openMenu === "centerType"}
                  aria-labelledby="cg-hc-center-type-label"
                  onClick={() => setOpenMenu((m) => (m === "centerType" ? null : "centerType"))}
                >
                  <Building2 size={16} className="cg-hc-bar-ico" aria-hidden="true" />
                  <span className="cg-hc-bar-value">{selectedCenterTypeLabel}</span>
                  <ChevronDown
                    size={15}
                    className={`cg-hc-bar-chev ${openMenu === "centerType" ? "is-rotated" : ""}`}
                    aria-hidden="true"
                  />
                </button>
                {openMenu === "centerType" && (
                  <ul className="cg-hc-bar-menu" role="listbox" aria-labelledby="cg-hc-center-type-label">
                    <li>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selectedCenterType === ""}
                        className={`cg-hc-bar-option ${selectedCenterType === "" ? "is-selected" : ""}`}
                        onClick={() => {
                          setSelectedCenterType("");
                          setOpenMenu(null);
                        }}
                      >
                        <span>All Centers</span>
                        {selectedCenterType === "" && <Check size={14} aria-hidden="true" />}
                      </button>
                    </li>
                    {selectableCategories.map((cat) => {
                      const active = selectedCenterType === cat.code;
                      return (
                        <li key={cat.code + "-" + cat.title}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={active}
                            className={`cg-hc-bar-option ${active ? "is-selected" : ""}`}
                            onClick={() => {
                              setSelectedCenterType(cat.code);
                              setOpenMenu(null);
                            }}
                          >
                            <span>{cat.title}</span>
                            {active && <Check size={14} aria-hidden="true" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Field 4: Pin Code (Optional) */}
              <div className="cg-hc-bar-field cg-hc-bar-field-labeled cg-hc-bar-field-pin">
                <label className="cg-hc-bar-float-label" htmlFor="cg-hc-pin">
                  Pin Code (Optional)
                </label>
                <div className="cg-hc-bar-control">
                  <MapPin size={16} className="cg-hc-bar-ico" aria-hidden="true" />
                  <input
                    id="cg-hc-pin"
                    name="pin"
                    inputMode="numeric"
                    maxLength={6}
                    pattern="[1-9][0-9]{5}"
                    placeholder="e.g. 742101"
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                  />
                </div>
              </div>

              {/* Right Action Button */}
              <button type="submit" className="cg-hc-bar-submit">
                <Search size={16} aria-hidden="true" />
                <span>Search</span>
              </button>
            </form>
          </section>

          {/* 3. CMS Healthcare Service Categories Grid */}
          {categories.length > 0 && (
            <section className="cg-hc-section cg-hc-services-section" aria-label="Our Healthcare Services">
              <div className="cg-hc-services-header">
                <div className="cg-hc-services-title-group">
                  <LayoutGrid size={22} className="cg-hc-services-grid-ico" aria-hidden="true" />
                  <h2 className="cg-hc-services-heading">{sectionHeading || "Our Healthcare Services"}</h2>
                  <p className="cg-hc-services-sub">
                    {sectionIntro || "Explore and book a wide range of healthcare facilities from our verified partner network."}
                  </p>
                </div>

                <div className="cg-hc-services-notice" role="note">
                  <span className="cg-hc-services-notice-ico" aria-hidden="true">
                    <BadgePercent size={18} />
                  </span>
                  <span className="cg-hc-services-notice-text">
                    <strong>Discount &amp; Contribution Percentage is Admin Controlled</strong>
                    <span>and will be applied automatically at the time of booking.</span>
                  </span>
                </div>
              </div>

              <div className="cg-hc-cat-grid">
                {categories.map((cat, idx) => {
                  const ServiceIcon = getServiceIcon(cat.title);
                  const fallbackSrc = getFallbackServiceImage(cat.code, cat.title);
                  const isCustomCmsUpload = Boolean(
                    cat.asset?.src && !cat.asset.src.includes("/release-media/")
                  );
                  const imgSrc = isCustomCmsUpload ? cat.asset!.src : fallbackSrc;
                  return (
                    <article key={cat.title + "-" + idx} className="cg-hc-cat-card">
                      <div className="cg-hc-cat-media">
                        <img
                          src={imgSrc}
                          alt={cat.asset?.altText || cat.title}
                          loading="eager"
                          decoding="async"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (!img.dataset.fallbackApplied) {
                              img.dataset.fallbackApplied = "1";
                              img.src = fallbackSrc;
                            }
                          }}
                        />
                      </div>

                      <div className="cg-hc-cat-icon-badge" aria-hidden="true">
                        <ServiceIcon size={20} strokeWidth={2} />
                      </div>

                      <div className="cg-hc-cat-body">
                        <h3>{cat.title}</h3>
                        {cat.description && <p>{cat.description}</p>}
                      </div>

                      <Link
                        className="cg-hc-cat-cta"
                        href={
                          "/health-network?tab=centers" +
                          (cat.code ? "&category=" + encodeURIComponent(cat.code) : "")
                        }
                      >
                        <span>Find &amp; Book</span>
                        <ArrowRight size={13} aria-hidden="true" />
                      </Link>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3B. Full-Width Horizontal Trust Strip & Map Action Bar */}
          <section className="cg-hc-trust-strip" aria-label="CareGanga Healthcare Guarantees and Map">
            <div className="cg-hc-trust-items">
              <div className="cg-hc-trust-item">
                <ShieldCheck size={24} strokeWidth={2} className="cg-hc-trust-ico" aria-hidden="true" />
                <span className="cg-hc-trust-text">
                  <span>Verified</span>
                  <span>Partners</span>
                </span>
              </div>

              <div className="cg-hc-trust-item">
                <BadgePercent size={24} strokeWidth={2} className="cg-hc-trust-ico" aria-hidden="true" />
                <span className="cg-hc-trust-text">
                  <span>Foundation</span>
                  <span>Contribution</span>
                </span>
              </div>

              <div className="cg-hc-trust-item">
                <span className="cg-hc-trust-rupee" aria-hidden="true">
                  <IndianRupee size={13} strokeWidth={2.4} />
                </span>
                <span className="cg-hc-trust-text">
                  <span>Affordable</span>
                  <span>Healthcare</span>
                </span>
              </div>

              <div className="cg-hc-trust-item">
                <CalendarCheck size={24} strokeWidth={2} className="cg-hc-trust-ico" aria-hidden="true" />
                <span className="cg-hc-trust-text">
                  <span>Easy</span>
                  <span>Online Booking</span>
                </span>
              </div>

              <div className="cg-hc-trust-item">
                <MapPin size={24} strokeWidth={2} className="cg-hc-trust-ico" aria-hidden="true" />
                <span className="cg-hc-trust-text">
                  <span>Multiple</span>
                  <span>Centers</span>
                </span>
              </div>

              <div className="cg-hc-trust-item">
                <Headset size={24} strokeWidth={2} className="cg-hc-trust-ico" aria-hidden="true" />
                <span className="cg-hc-trust-text">
                  <span>Dedicated</span>
                  <span>Support</span>
                </span>
              </div>
            </div>

            <button
              type="button"
              className="cg-hc-map-cta"
              onClick={() => setMapOpen(true)}
            >
              <MapPinned size={19} strokeWidth={2} className="cg-hc-map-cta-ico" aria-hidden="true" />
              <span>View All Centers on Map</span>
              <ChevronRight size={16} strokeWidth={2.4} className="cg-hc-map-cta-chev" aria-hidden="true" />
            </button>
          </section>

          {mapOpen && (
            <div
              className="cg-hc-map-backdrop"
              role="dialog"
              aria-modal="true"
              aria-labelledby="cg-hc-map-modal-title"
              onClick={(e) => {
                if (e.target === e.currentTarget) setMapOpen(false);
              }}
            >
              <div className="cg-hc-map-modal">
                <div className="cg-hc-map-modal-head">
                  <div>
                    <h2 id="cg-hc-map-modal-title">Verified Healthcare Centers</h2>
                    <p>
                      {centers?.state === "READY"
                        ? `${filteredCenters.length} verified partner center${filteredCenters.length === 1 ? "" : "s"} from live directory`
                        : "Live center directory"}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="cg-hc-map-close"
                    aria-label="Close centers map view"
                    onClick={() => setMapOpen(false)}
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="cg-hc-map-modal-body">
                  {!centers || centers.state !== "READY" ? (
                    <div className="cg-hc-map-empty">
                      <p>Live center coordinates are temporarily unavailable. Please try again or browse the directory.</p>
                      <Link href="/health-network?tab=centers" className="cg-hc-cat-cta" style={{ maxWidth: 220 }}>
                        <span>Open Centers Directory</span>
                        <ArrowRight size={13} aria-hidden="true" />
                      </Link>
                    </div>
                  ) : filteredCenters.length === 0 ? (
                    <div className="cg-hc-map-empty">
                      <p>No verified centers match your current filter selection.</p>
                      <Link href="/health-network?tab=centers" className="cg-hc-cat-cta" style={{ maxWidth: 220 }}>
                        <span>View All Centers</span>
                        <ArrowRight size={13} aria-hidden="true" />
                      </Link>
                    </div>
                  ) : (
                    <div className="cg-hc-map-list">
                      {filteredCenters.map((c) => {
                        const mapUrl =
                          typeof c.latitude === "number" && typeof c.longitude === "number"
                            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.latitude},${c.longitude}`)}`
                            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.centerName} ${c.address} ${c.pinCode}`)}`;
                        return (
                          <article key={c.slug} className="cg-hc-map-card">
                            <div className="cg-hc-map-card-top">
                              <div>
                                <h3>{c.centerName}</h3>
                                <p className="cg-hc-map-provider">{c.providerName}</p>
                              </div>
                              <span className="cg-hc-map-type">{c.type.replaceAll("_", " ")}</span>
                            </div>

                            <p className="cg-hc-map-addr">
                              <MapPin size={14} aria-hidden="true" />
                              <span>{c.address} â€” {c.pinCode}</span>
                            </p>

                            {c.declaredServices.length > 0 && (
                              <div className="cg-hc-map-tags">
                                {c.declaredServices.slice(0, 4).map((svc) => (
                                  <span key={svc} className="cg-hc-map-tag">{svc}</span>
                                ))}
                              </div>
                            )}

                            <div className="cg-hc-map-actions">
                              <a
                                href={mapUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="cg-hc-map-btn-outline"
                              >
                                <ExternalLink size={14} aria-hidden="true" />
                                <span>Open in Google Maps</span>
                              </a>
                              <Link
                                href={`/healthcare/centers/${encodeURIComponent(c.slug)}`}
                                className="cg-hc-map-btn-primary"
                                onClick={() => setMapOpen(false)}
                              >
                                <span>Book Now</span>
                                <ArrowRight size={14} aria-hidden="true" />
                              </Link>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 4. Approved Consultation Benefits (from Backend API) */}
          {benefits?.state === "READY" && benefits.items.length > 0 && (
            <section
              className="cg-hc-section"
              aria-label="Currently approved consultation contribution policies"
            >
              <div className="cg-hc-section-head">
                <h2>Currently Approved Consultation Support</h2>
                <p>
                  Where applicable, the Foundation may contribute toward an eligible in-person
                  consultation based on verified patient eligibility and current policy caps.
                </p>
              </div>
              <div className="cg-hc-info-grid">
                {benefits.items.slice(0, 4).map((item, i) => (
                  <article
                    key={item.centerSlug + ":" + (item.doctorRef ?? "center") + ":" + i}
                    className="cg-hc-info-card"
                  >
                    <div className="cg-hc-info-badge">
                      <ShieldCheck size={14} aria-hidden="true" />
                      <span>Approved Policy</span>
                    </div>
                    <h3>{item.centerName}</h3>
                    {item.doctorName && <p className="cg-hc-info-sub">{item.doctorName}</p>}
                    <p className="cg-hc-info-detail">
                      {item.mode === "PERCENT" && item.percentBasisPoints !== null
                        ? `${(item.percentBasisPoints / 100).toFixed(2)}% possible Foundation contribution`
                        : `Fixed possible Foundation contribution of ${formatPaise(item.fixedSupportMinor ?? "0")}`}
                      {` Â· Max ${formatPaise(item.maximumSupportMinor)}`}
                      {item.feeMinor !== null ? ` Â· Fee ${formatPaise(item.feeMinor)}` : ""}
                    </p>
                    <Link
                      href={"/healthcare/centers/" + encodeURIComponent(item.centerSlug)}
                      className="cg-hc-cat-link"
                    >
                      <span>View center</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* 5. Currently Approved Lab Tests & Prices (from Backend API) */}
          {labOffers?.state === "READY" && labOffers.items.length > 0 && (
            <section
              className="cg-hc-section"
              aria-label="Currently approved partner laboratory tests"
            >
              <div className="cg-hc-section-head">
                <h2>Approved Partner Laboratory Tests</h2>
                <p>
                  Verified partner laboratory commercial prices. Contact the verified laboratory to
                  confirm appointments or test preparation.
                </p>
              </div>
              <div className="cg-hc-info-grid">
                {labOffers.items.slice(0, 3).map((offer) => (
                  <article key={offer.offerRef} className="cg-hc-info-card">
                    <div className="cg-hc-lab-top">
                      <span className="cg-hc-lab-price">{formatPaise(offer.patientPriceMinor)}</span>
                    </div>
                    <h3>{offer.name}</h3>
                    <p className="cg-hc-info-sub">{offer.centerName}</p>
                    <Link
                      href={"/health-network/lab-tests?center=" + encodeURIComponent(offer.centerSlug)}
                      className="cg-hc-cat-link"
                    >
                      <span>View lab test options</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </article>
                ))}
              </div>
              <div className="cg-hc-section-cta">
                <Link href={labsHref} className="cg-hc-btn-outline">
                  <span>Browse all approved tests and prices</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
