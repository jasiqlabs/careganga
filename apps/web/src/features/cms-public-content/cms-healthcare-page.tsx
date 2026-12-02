"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgePercent,
  BedDouble,
  Bone,
  Building2,
  Check,
  ChevronDown,
  Droplet,
  FlaskConical,
  HeartPulse,
  LayoutGrid,
  Leaf,
  MapPin,
  Microscope,
  Pill,
  Search,
  ShieldCheck,
  Smile,
  Stethoscope,
} from "lucide-react";
import type { PublicCmsPage } from "./cms-public-page";
import type { PublicCmsNavigation } from "./cms-public-source";
import type { PublicLabOffersResult } from "../diagnostics/public-lab-offers";
import type { currentConsultationBenefits } from "../healthcare-assistance/public-consultation-benefits";
import type { PublicArea } from "../health-network/public-directory-source";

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
  if (!Number.isFinite(num)) return "₹0";
  return "₹" + (num / 100).toLocaleString("en-IN", { minimumFractionDigits: num % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 });
}

export function CmsHealthcareView({
  page,
  navigation: _navigation,
  benefits,
  labOffers,
  areas = [],
}: {
  page: PublicCmsPage;
  navigation?: PublicCmsNavigation | null;
  benefits?: ConsultationBenefitsResult | null;
  labOffers?: PublicLabOffersResult | null;
  areas?: PublicArea[];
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
  const searchBarRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (searchBarRef.current && !searchBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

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

  const labsHref = "/health-network/lab-tests";

  return (
    <div className="cg-hc-root">
      {/* 1. Compact Single-Row Horizontal Search Bar */}
      <div className="cg-hc-body cg-hc-body-compact">
        <div className="cg-hc-container">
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
                  return (
                    <article key={cat.title + "-" + idx} className="cg-hc-cat-card">
                      <div className="cg-hc-cat-media">
                        {cat.asset ? (
                          <img src={cat.asset.src} alt={cat.asset.altText || cat.title} loading="lazy" />
                        ) : (
                          <div className="cg-hc-cat-placeholder" aria-hidden="true">
                            <ServiceIcon size={28} />
                          </div>
                        )}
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
                      {` · Max ${formatPaise(item.maximumSupportMinor)}`}
                      {item.feeMinor !== null ? ` · Fee ${formatPaise(item.feeMinor)}` : ""}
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
