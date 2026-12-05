import { HealthcarePublicChrome } from "../../shared/healthcare-public-chrome";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  BadgeCheck,
  BedDouble,
  Bone,
  Building2,
  CalendarCheck,
  Droplets,
  FlaskConical,
  HeartHandshake,
  Hospital,
  LayoutGrid,
  LayoutList,
  MapPin,
  Microscope,
  Phone,
  Pill,
  ShieldCheck,
  Sprout,
  Stethoscope,
  Syringe,
} from "lucide-react";
import styles from "./directory.module.css";
import {
  HealthNetworkSearchBar,
  HealthNetworkSidebar,
  WishlistHeartButton,
  type FacetOption,
} from "./directory-controls";
import { HistoryNavButtons } from "../../features/health-network/history-nav-buttons";
import {
  directory,
  directorySearch,
  publicAreas,
  type PublicCenter,
  type PublicDoctor,
} from "../../features/health-network/public-directory-source";
import { currentConsultationBenefits } from "../../features/healthcare-assistance/public-consultation-benefits";
import { publicLabOffers } from "../../features/diagnostics/public-lab-offers";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Healthcare Centers & Doctors | CareGanga",
  description:
    "Find currently verified CareGanga healthcare centers and doctors. Confirm services directly with the center.",
  robots: { index: true, follow: true },
  alternates: { canonical: "/health-network" },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const nice = (value: string) =>
  value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

const rupee = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount / 100);

const formatPaise = (minor: string) => {
  const num = Number(minor);
  if (!Number.isFinite(num)) return "\u20B90";
  return (
    "\u20B9" +
    (num / 100).toLocaleString("en-IN", {
      minimumFractionDigits: num % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
};

const CATEGORIES: ReadonlyArray<readonly [string, string]> = [
  ["POLYCLINIC", "Poly Clinic"],
  ["DIAGNOSTIC_CENTER", "Diagnostic Centre"],
  ["DENTAL_CLINIC", "Dental Clinic"],
  ["MEDICAL_LABORATORY", "Medical Laboratories"],
  ["HOSPITAL", "Hospital"],
  ["NURSING_HOME", "Nursing Home"],
  ["PHARMACY", "Retail Pharmacy"],
  ["ORTHOPEDIC_CLINIC", "Orthopedic Centre"],
  ["HOMEOPATHY_CLINIC", "Homoeopathy Centre"],
  ["AYURVEDIC_CLINIC", "Ayurvedic Centre"],
];

function ToothOutlineIcon({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M7 3c-2.2 0-4 1.8-4 4.2 0 2.5.9 4.5 1.5 6.8.6 2.3 1.2 5.5 2.5 5.5 1.1 0 1.4-2.5 2.2-4.2.5-1 1.4-1.3 2.8-1.3s2.3.3 2.8 1.3c.8 1.7 1.1 4.2 2.2 4.2 1.3 0 1.9-3.2 2.5-5.5.6-2.3 1.5-4.3 1.5-6.8C21 4.8 19.2 3 17 3c-1.8 0-3.2.9-5 .9S8.8 3 7 3z" />
    </svg>
  );
}

function getCategoryIcon(code: string) {
  switch (code) {
    case "POLYCLINIC":
      return Building2;
    case "DIAGNOSTIC_CENTER":
      return Microscope;
    case "DENTAL_CLINIC":
      return ToothOutlineIcon;
    case "MEDICAL_LABORATORY":
      return FlaskConical;
    case "HOSPITAL":
      return Hospital;
    case "NURSING_HOME":
      return BedDouble;
    case "PHARMACY":
      return Pill;
    case "ORTHOPEDIC_CLINIC":
      return Bone;
    case "HOMEOPATHY_CLINIC":
      return Droplets;
    case "AYURVEDIC_CLINIC":
      return Sprout;
    default:
      return Building2;
  }
}

function getServiceMiniIcon(service: string) {
  const key = service.toUpperCase();
  if (key.includes("CONSULT")) return Stethoscope;
  if (key.includes("DIAGNOSTIC") || key.includes("PATHOLOGY")) return FlaskConical;
  if (key.includes("PHARMACY")) return Pill;
  if (key.includes("NURSING") || key.includes("IPD")) return BedDouble;
  if (key.includes("SURGERY") || key.includes("OT")) return Syringe;
  return Activity;
}

export default async function HealthcareDirectory({ searchParams }: Props) {
  const raw = await searchParams;
  const ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  const rescheduleRef = typeof raw.reschedule === "string" && ID.test(raw.reschedule) ? raw.reschedule : "";
  const rescheduleVersion = typeof raw.version === "string" ? Number(raw.version) : NaN;
  const canReschedule = !!rescheduleRef && Number.isSafeInteger(rescheduleVersion) && rescheduleVersion > 0;
  const tab = canReschedule || raw.tab === "doctors" ? "doctors" : "centers";

  const [areas, benefits, labOffers, allCentersRes] = await Promise.all([
    publicAreas(),
    currentConsultationBenefits(),
    publicLabOffers(new URLSearchParams()),
    directory<PublicCenter>("centers", new URLSearchParams()),
  ]);

  const states = areas.filter((x) => x.level === "STATE");
  const districts = areas.filter((x) => x.level === "DISTRICT");
  const blocks = areas.filter((x) => x.level === "BLOCK");

  const requestedState = typeof raw.state === "string" ? raw.state : "";
  const requestedDistrict = typeof raw.district === "string" ? raw.district : "";
  const requestedBlock = typeof raw.block === "string" ? raw.block : "";

  const selectedState = states.some((a) => a.value === requestedState) ? requestedState : "";
  const selectedDistrict =
    selectedState && districts.some((a) => a.value === requestedDistrict && a.parentRef === selectedState)
      ? requestedDistrict
      : "";
  const selectedBlock =
    selectedDistrict && blocks.some((a) => a.value === requestedBlock && a.parentRef === selectedDistrict)
      ? requestedBlock
      : "";

  const query = directorySearch({
    ...raw,
    state: selectedState,
    district: selectedDistrict,
    block: selectedBlock,
  });

  const result =
    tab === "doctors"
      ? await directory<PublicDoctor>("doctors", query)
      : await directory<PublicCenter>("centers", query);

  const view = raw.view === "list" ? "list" : raw.view === "map" ? "map" : "grid";
  const sortBy = raw.sort === "name" ? "name" : "recommended";
  const activeCategory = query.get("category") ?? "";
  const activeService = query.get("service") ?? "";
  const activeBenefit =
    raw.benefit === "consultation" || raw.benefit === "lab" ? raw.benefit : "";
  const activePin = query.get("pin") ?? "";
  const activeQuery = typeof raw.q === "string" ? raw.q : "";

  const filterHref = (category: string, layout = view, nextSort = sortBy) => {
    const p = new URLSearchParams(query);
    p.delete("after");
    p.set("tab", tab);
    p.set("view", layout);
    if (nextSort === "name") p.set("sort", "name");
    else p.delete("sort");
    if (activeBenefit) p.set("benefit", activeBenefit);
    if (category) p.set("category", category);
    else p.delete("category");
    if (canReschedule) {
      p.set("reschedule", rescheduleRef);
      p.set("version", String(rescheduleVersion));
    }
    return "/health-network?" + p.toString();
  };

  const next = new URLSearchParams(query);
  next.set("view", view);
  if (activeBenefit) next.set("benefit", activeBenefit);
  if (result.next) next.set("after", result.next);
  if (canReschedule) {
    next.set("reschedule", rescheduleRef);
    next.set("version", String(rescheduleVersion));
  }

  // Dynamic Hero Metrics from live CG-17 & CG-16 APIs
  const doctorMetric = (() => {
    if (benefits.state !== "READY" || benefits.items.length === 0) {
      return { top: "Policy", bottom: "At Booking" };
    }
    const percents = benefits.items
      .filter((i) => i.mode === "PERCENT" && i.percentBasisPoints !== null)
      .map((i) => Math.round((i.percentBasisPoints ?? 0) / 100));
    if (percents.length > 0) {
      const maxPct = Math.max(...percents);
      const minPct = Math.min(...percents);
      return { top: minPct === maxPct ? `${maxPct}%` : `Upto ${maxPct}%`, bottom: "Contribution" };
    }
    const fixed = benefits.items
      .filter((i) => i.mode === "FIXED" && i.fixedSupportMinor !== null)
      .map((i) => Number(i.fixedSupportMinor ?? 0))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (fixed.length > 0) {
      return { top: `Upto ${formatPaise(String(Math.max(...fixed)))}`, bottom: "Contribution" };
    }
    return { top: "Policy", bottom: "At Booking" };
  })();

  const labMetric = (() => {
    if (labOffers.state !== "READY" || labOffers.items.length === 0) {
      return { top: "Approved", bottom: "Lab Rates" };
    }
    const discounts = labOffers.items
      .map((o) => {
        const base = Number(o.basePriceMinor);
        const pat = Number(o.patientPriceMinor);
        if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(pat) || pat >= base) return 0;
        return Math.round(((base - pat) / base) * 100);
      })
      .filter((d) => d > 0);
    if (discounts.length > 0) {
      return { top: `Upto ${Math.max(...discounts)}%`, bottom: "Discount" };
    }
    return { top: "Approved", bottom: "Lab Rates" };
  })();

  const benefitsByCenter = new Map(
    benefits.state === "READY" ? benefits.items.map((b) => [b.centerSlug, b]) : []
  );
  const labCenterSlugs = new Set(
    labOffers.state === "READY" ? labOffers.items.map((o) => o.centerSlug) : []
  );

  // Live facet counts computed from unfiltered backend centers
  const allCenterItems = allCentersRes.state === "READY" ? allCentersRes.items : [];
  const typeCounts = new Map<string, number>();
  const serviceCounts = new Map<string, number>();
  for (const c of allCenterItems) {
    typeCounts.set(c.type, (typeCounts.get(c.type) ?? 0) + 1);
    for (const s of c.declaredServices) {
      serviceCounts.set(s, (serviceCounts.get(s) ?? 0) + 1);
    }
  }

  const centerTypeFacets: FacetOption[] = [
    { value: "", label: "Verified Centers", count: allCenterItems.length },
    ...Array.from(typeCounts.entries()).map(([code, count]) => ({
      value: code,
      label: nice(code),
      count,
    })),
  ];

  const benefitFacets: FacetOption[] = [
    {
      value: "consultation",
      label: `${doctorMetric.top} ${doctorMetric.bottom}`,
      count: allCenterItems.filter((c) => benefitsByCenter.has(c.slug)).length,
    },
    {
      value: "lab",
      label: `${labMetric.top} ${labMetric.bottom}`,
      count: allCenterItems.filter((c) => labCenterSlugs.has(c.slug)).length,
    },
  ];

  const facilityFacets: FacetOption[] = (
    ["CONSULTATION", "DIAGNOSTICS", "PHARMACY", "NURSING", "SURGERY", "EMERGENCY"] as const
  ).map((svc) => ({
    value: svc,
    label: nice(svc),
    count: serviceCounts.get(svc) ?? 0,
  }));

  const rawCenterItems =
    tab === "centers" && result.state === "READY" ? (result.items as PublicCenter[]) : [];
  const benefitFilteredCenters = rawCenterItems.filter((c) => {
    if (activeBenefit === "consultation") return benefitsByCenter.has(c.slug);
    if (activeBenefit === "lab") return labCenterSlugs.has(c.slug);
    return true;
  });
  const sortedCenterItems =
    sortBy === "name"
      ? [...benefitFilteredCenters].sort((a, b) => a.centerName.localeCompare(b.centerName))
      : benefitFilteredCenters;

  const doctorItems =
    tab === "doctors" && result.state === "READY" ? (result.items as PublicDoctor[]) : [];
  const sortedDoctorItems =
    sortBy === "name"
      ? [...doctorItems].sort((a, b) => a.doctorName.localeCompare(b.doctorName))
      : doctorItems;

  const displayedCount =
    result.state === "READY"
      ? tab === "centers"
        ? sortedCenterItems.length
        : sortedDoctorItems.length
      : 0;

  const locationSummary =
    (selectedDistrict && districts.find((d) => d.value === selectedDistrict)?.label) ||
    (selectedState && states.find((s) => s.value === selectedState)?.label) ||
    "All Locations";

  return (
    <HealthcarePublicChrome>
      <main className={"cg-public-shell " + styles.directoryPage}>
        {/* 1. Unified Single-Container Hero Banner with Golden S-Curve Sloper */}
        <section className={styles.unifiedHero} aria-label="Healthcare Service Listing & Partner Center Search">
          {/* Zone A + Zone B: Left Dark Green Promo + Blended Clinic Building */}
          <div className={styles.heroLeftStage}>
            <div className={styles.heroBuildingBg} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/health-network-clinic.webp" alt="" />
            </div>
            <div className={styles.heroGreenOverlay} aria-hidden="true" />

            <div className={styles.heroLeftRow}>
              <div className={styles.heroIconBox} aria-hidden="true">
                <Stethoscope size={30} strokeWidth={2.2} />
              </div>
              <div className={styles.heroTextCol}>
                <h1>
                  Healthcare Service Listing &amp;
                  <span>Partner Center Search</span>
                </h1>
                <p>
                  Find verified healthcare centers, compare services, view discounts &amp; book online with CareGanga contribution.
                </p>
                {canReschedule && (
                  <p className={styles.rescheduleNotice} role="status">
                    Choose another verified doctor and an available time. Your existing appointment remains confirmed until the change succeeds.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Zone C: Right Cream Panel with Double-Layered Golden S-Curve Sloper */}
          <div className={styles.heroRightPanel}>
            <svg
              className={styles.sloperSvg}
              viewBox="0 0 110 200"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="cgSloperGoldInner" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#d99b16" />
                  <stop offset="50%" stopColor="#f5c342" />
                  <stop offset="100%" stopColor="#c9890b" />
                </linearGradient>
                <linearGradient id="cgSloperCream" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#fdf8e7" />
                  <stop offset="100%" stopColor="#fbf2d5" />
                </linearGradient>
              </defs>
              {/* Outer Light Gold Wave Ribbon */}
              <path
                d="M 110,0 L 82,0 C 48,16 46,158 12,196 L 0,200 L 110,200 Z"
                fill="#f7d560"
              />
              {/* Inner Deep Gold Parallel Ribbon */}
              <path
                d="M 110,0 L 89,0 C 56,18 54,158 20,196 L 8,200 L 110,200 Z"
                fill="url(#cgSloperGoldInner)"
              />
              {/* Cream Panel Fill */}
              <path
                d="M 110,0 L 96,0 C 64,20 62,158 28,196 L 18,200 L 110,200 Z"
                fill="url(#cgSloperCream)"
              />
            </svg>

            <div className={styles.heroRightInner}>
              <div className={styles.contribPillHeader}>
                <HeartHandshake size={18} strokeWidth={2.2} aria-hidden="true" />
                <span>CareGanga Contribution &amp; Discount</span>
              </div>

              <div className={styles.contribGrid}>
                <div className={styles.contribCol}>
                  <Stethoscope size={24} className={styles.icoGreen} aria-hidden="true" />
                  <span className={styles.contribTitle}>Doctor Consultation</span>
                  <strong className={styles.contribVal}>{doctorMetric.top}</strong>
                  <span className={styles.contribSub}>{doctorMetric.bottom}</span>
                </div>
                <div className={styles.contribCol}>
                  <FlaskConical size={24} className={styles.icoBlue} aria-hidden="true" />
                  <span className={styles.contribTitle}>Lab Test &amp; Diagnostics</span>
                  <strong className={styles.contribVal}>{labMetric.top}</strong>
                  <span className={styles.contribSub}>{labMetric.bottom}</span>
                </div>
                <div className={styles.contribCol}>
                  <Pill size={24} className={styles.icoGreen} aria-hidden="true" />
                  <span className={styles.contribTitle}>Medicine Order</span>
                  <strong className={styles.contribVal}>Partner</strong>
                  <span className={styles.contribSub}>Listing</span>
                </div>
                <div className={styles.contribCol}>
                  <BedDouble size={24} className={styles.icoPurple} aria-hidden="true" />
                  <span className={styles.contribTitle}>Nursing &amp; OT Services</span>
                  <strong className={styles.contribVal}>Partner</strong>
                  <span className={styles.contribSub}>Listing</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Horizontal Category Strip */}
        {!canReschedule && tab === "centers" && (
          <nav className={styles.categoryStrip} aria-label="Healthcare center categories">
            <Link
              href={filterHref("")}
              className={activeCategory === "" ? styles.catCardActive : styles.catCard}
              aria-current={activeCategory === "" ? "page" : undefined}
            >
              <LayoutGrid size={20} aria-hidden="true" />
              <div className={styles.catText}>
                <strong>All Services</strong>
                <span>({CATEGORIES.length} Categories)</span>
              </div>
            </Link>
            {CATEGORIES.map(([code, label]) => {
              const Icon = getCategoryIcon(code);
              const isActive = activeCategory === code;
              return (
                <Link
                  key={code}
                  href={filterHref(code)}
                  className={isActive ? styles.catCardActive : styles.catCard}
                  aria-current={isActive ? "page" : undefined}
                >
                  <Icon size={20} className={isActive ? "" : styles.icoGreen} aria-hidden="true" />
                  <span className={styles.catLabel}>{label}</span>
                </Link>
              );
            })}
          </nav>
        )}

        <div className={styles.subNavRow} role="navigation" aria-label="Directory views">
          <HistoryNavButtons fallbackBackHref="/healthcare" />
          {!canReschedule && (
            <Link
              href="/health-network?tab=centers"
              className={tab === "centers" ? styles.subNavActive : styles.subNavLink}
              aria-current={tab === "centers" ? "page" : undefined}
            >
              Centers
            </Link>
          )}
          <Link
            href={
              "/health-network?tab=doctors" +
              (canReschedule
                ? "&reschedule=" + encodeURIComponent(rescheduleRef) + "&version=" + rescheduleVersion
                : "")
            }
            className={tab === "doctors" ? styles.subNavActive : styles.subNavLink}
            aria-current={tab === "doctors" ? "page" : undefined}
          >
            Doctors
          </Link>
          {!canReschedule && (
            <Link href="/health-network/lab-tests" className={styles.subNavLink}>
              Lab Tests &amp; Prices
            </Link>
          )}
          <Link href="/patients/me" className={styles.subNavLink}>
            My Patient Profile
          </Link>
        </div>

        {/* 3. Main Content Area: Left Sidebar + Right Search & Results */}
        <div className={styles.mainGrid}>
          {/* Left Sidebar: Filter Centers */}
          <HealthNetworkSidebar
            tab={tab}
            view={view}
            sortBy={sortBy}
            activeCategory={activeCategory}
            activeService={activeService}
            activeBenefit={activeBenefit}
            activePin={activePin}
            selectedState={selectedState}
            selectedDistrict={selectedDistrict}
            selectedBlock={selectedBlock}
            activeDay={typeof raw.day === "string" ? raw.day : ""}
            activeFacility={typeof raw.facility === "string" ? raw.facility : ""}
            activeQuery={activeQuery}
            specialty={typeof raw.specialty === "string" ? raw.specialty : ""}
            minFee={typeof raw.minFee === "string" ? raw.minFee : ""}
            maxFee={typeof raw.maxFee === "string" ? raw.maxFee : ""}
            minExperience={typeof raw.minExperience === "string" ? raw.minExperience : ""}
            maxExperience={typeof raw.maxExperience === "string" ? raw.maxExperience : ""}
            canReschedule={canReschedule}
            rescheduleRef={rescheduleRef}
            rescheduleVersion={rescheduleVersion}
            centerTypeFacets={centerTypeFacets}
            benefitFacets={benefitFacets}
            facilityFacets={facilityFacets}
            districts={districts}
            blocks={blocks}
          />

          {/* Right Content: Search Bar + Results Sub-header + Cards */}
          <div className={styles.rightContent}>
            <HealthNetworkSearchBar
              tab={tab}
              view={view}
              sortBy={sortBy}
              selectedState={selectedState}
              activeCategory={activeCategory}
              activeQuery={activeQuery}
              activeBenefit={activeBenefit}
              activeService={activeService}
              canReschedule={canReschedule}
              rescheduleRef={rescheduleRef}
              rescheduleVersion={rescheduleVersion}
              states={states}
              categories={CATEGORIES}
            />

            {/* Results Sub-header Row */}
            <div className={styles.resultsBar}>
              <div className={styles.foundText}>
                <span>Found</span>
                <span className={styles.foundBadge}>{displayedCount}</span>
                <strong>
                  {tab === "centers" ? "Verified Centers" : "Verified Doctors"} in {locationSummary}
                </strong>
              </div>

              <div className={styles.resultsControls}>
                <div className={styles.sortWrap}>
                  <span>Sort By:</span>
                  <Link
                    href={filterHref(activeCategory, view, "recommended")}
                    className={sortBy === "recommended" ? styles.sortActive : styles.sortLink}
                  >
                    Recommended
                  </Link>
                  <Link
                    href={filterHref(activeCategory, view, "name")}
                    className={sortBy === "name" ? styles.sortActive : styles.sortLink}
                  >
                    Name A–Z
                  </Link>
                </div>

                <div className={styles.viewToggle} role="navigation" aria-label="Result layout">
                  <Link
                    href={filterHref(activeCategory, "grid")}
                    className={view === "grid" ? styles.viewBtnActive : styles.viewBtn}
                    aria-current={view === "grid" ? "page" : undefined}
                  >
                    <LayoutGrid size={15} aria-hidden="true" />
                    <span>Grid</span>
                  </Link>
                  <Link
                    href={filterHref(activeCategory, "list")}
                    className={view === "list" ? styles.viewBtnActive : styles.viewBtn}
                    aria-current={view === "list" ? "page" : undefined}
                  >
                    <LayoutList size={15} aria-hidden="true" />
                    <span>List</span>
                  </Link>
                </div>

                <Link
                  href={filterHref(activeCategory, view === "map" ? "grid" : "map")}
                  className={view === "map" ? styles.mapViewBtnActive : styles.mapViewBtn}
                  aria-current={view === "map" ? "page" : undefined}
                >
                  <MapPin size={15} aria-hidden="true" />
                  <span>{view === "map" ? "Exit Map" : "Map View"}</span>
                </Link>
              </div>
            </div>

            {/* Results Grid / List / Map View */}
            <section className={styles.resultsWrap} aria-live="polite">
              {result.state === "UNAVAILABLE" ? (
                <div className={styles.emptyCard} role="alert">
                  <p>
                    Current verified directory results could not be checked. Please try again. No outdated listing is shown.
                  </p>
                </div>
              ) : result.items.length === 0 ? (
                <div className={styles.emptyCard}>
                  <p>No currently approved listings match your search.</p>
                </div>
              ) : view === "map" && tab === "centers" ? (
                <div className={styles.mapGrid}>
                  {sortedCenterItems.map((c) => {
                    const hasCoords =
                      typeof c.latitude === "number" &&
                      Number.isFinite(c.latitude) &&
                      Math.abs(c.latitude) <= 90 &&
                      typeof c.longitude === "number" &&
                      Number.isFinite(c.longitude) &&
                      Math.abs(c.longitude) <= 180;
                    const mapHref = hasCoords
                      ? "https://www.google.com/maps/search/?api=1&query=" +
                        encodeURIComponent(c.latitude + "," + c.longitude)
                      : "https://www.google.com/maps/search/?api=1&query=" +
                        encodeURIComponent(c.centerName + " " + c.address + " " + c.pinCode);
                    return (
                      <article key={c.slug} className={styles.mapCard}>
                        <div className={styles.cardTitleRow}>
                          <div>
                            <h3>
                              <Link href={"/healthcare/centers/" + encodeURIComponent(c.slug)}>
                                {c.centerName}
                              </Link>
                              <BadgeCheck size={16} className={styles.verifiedTick} aria-hidden="true" />
                            </h3>
                            <p className={styles.cardAddr}>
                              <MapPin size={13} aria-hidden="true" />
                              <span>
                                {c.address} ({c.pinCode})
                              </span>
                            </p>
                          </div>
                          <span className={styles.typeChip}>{nice(c.type)}</span>
                        </div>

                        <div className={styles.mapCoordRow}>
                          <span>
                            {hasCoords
                              ? `Coordinates: ${c.latitude?.toFixed(4)}, ${c.longitude?.toFixed(4)}`
                              : "Location Pin: " + c.pinCode}
                          </span>
                        </div>

                        <div className={styles.cardActions}>
                          <a
                            href={mapHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.btnOutline}
                          >
                            Open in Google Maps
                          </a>
                          <Link
                            href={"/healthcare/centers/" + encodeURIComponent(c.slug)}
                            className={styles.btnPrimary}
                          >
                            View Center &amp; Book
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className={view === "list" ? styles.cardsList : styles.cardsGrid}>
                  {tab === "centers"
                    ? sortedCenterItems.map((c) => {
                        const centerBenefit = benefitsByCenter.get(c.slug);
                        const hasLabOffer = labCenterSlugs.has(c.slug);
                        const isPartner = c.providerName.toLowerCase().includes("partner");
                        const CatIcon = getCategoryIcon(c.type);
                        const isLab =
                          c.type === "DIAGNOSTIC_CENTER" || c.type === "MEDICAL_LABORATORY";
                        const primaryBookHref = isLab
                          ? "/health-network/lab-tests?center=" + encodeURIComponent(c.slug)
                          : "/health-network?tab=doctors&center=" + encodeURIComponent(c.slug);
                        const mapHref =
                          typeof c.latitude === "number" &&
                          Number.isFinite(c.latitude) &&
                          Math.abs(c.latitude) <= 90 &&
                          typeof c.longitude === "number" &&
                          Number.isFinite(c.longitude) &&
                          Math.abs(c.longitude) <= 180
                            ? "https://www.google.com/maps/search/?api=1&query=" +
                              encodeURIComponent(c.latitude + "," + c.longitude)
                            : null;

                        return (
                          <article key={c.slug} className={styles.centerCard}>
                            <div className={styles.cardMedia}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={
                                  c.photo
                                    ? "/healthcare/centers/" +
                                      encodeURIComponent(c.slug) +
                                      "/photos/" +
                                      encodeURIComponent(c.photo.fileRef)
                                    : "/images/health-network-clinic.webp"
                                }
                                alt={c.photo ? c.photo.altText : c.centerName}
                                loading="lazy"
                                decoding="async"
                              />
                              <span className={isPartner ? styles.statusPillPartner : styles.statusPill}>
                                {isPartner ? (
                                  <ShieldCheck size={13} aria-hidden="true" />
                                ) : (
                                  <MapPin size={13} aria-hidden="true" />
                                )}
                                <span>{isPartner ? "Partner" : "Verified"}</span>
                              </span>
                              <WishlistHeartButton centerName={c.centerName} />
                            </div>

                            <div className={styles.cardBody}>
                              <div className={styles.cardTitleRow}>
                                <div className={styles.cardTitleMeta}>
                                  <h3>
                                    <Link href={"/healthcare/centers/" + encodeURIComponent(c.slug)}>
                                      {c.centerName}
                                    </Link>
                                    <BadgeCheck size={16} className={styles.verifiedTick} aria-hidden="true" />
                                  </h3>
                                  <p className={styles.cardAddr}>
                                    <MapPin size={13} aria-hidden="true" />
                                    <span>
                                      {c.address} ({c.pinCode})
                                    </span>
                                  </p>
                                </div>
                                <span className={styles.typeChip}>
                                  <CatIcon size={14} className={styles.icoGreen} aria-hidden="true" />
                                  <span>{nice(c.type)}</span>
                                </span>
                              </div>

                              {/* Highlighted 2-Col Benefit Strip */}
                              <div className={styles.benefitStripGrid}>
                                <div className={styles.benefitColItem}>
                                  <Stethoscope size={17} className={styles.icoGreen} aria-hidden="true" />
                                  <div className={styles.benefitColText}>
                                    <span className={styles.benefitColLabel}>
                                      {centerBenefit ? "Doctor Consultation:" : "Provider:"}
                                    </span>
                                    <strong className={centerBenefit ? styles.benefitRed : styles.benefitDark}>
                                      {centerBenefit
                                        ? centerBenefit.mode === "PERCENT" &&
                                          centerBenefit.percentBasisPoints !== null
                                          ? `${Math.round(centerBenefit.percentBasisPoints / 100)}% Contribution`
                                          : `Upto ${formatPaise(centerBenefit.fixedSupportMinor ?? "0")} Contribution`
                                        : c.providerName}
                                    </strong>
                                  </div>
                                </div>

                                <div className={styles.benefitColItem}>
                                  {hasLabOffer ? (
                                    <FlaskConical size={17} className={styles.icoGreen} aria-hidden="true" />
                                  ) : (
                                    <ShieldCheck size={17} className={styles.icoGreen} aria-hidden="true" />
                                  )}
                                  <div className={styles.benefitColText}>
                                    <span className={styles.benefitColLabel}>
                                      {hasLabOffer ? "Lab Test:" : "Network Status:"}
                                    </span>
                                    <strong className={hasLabOffer ? styles.benefitRed : styles.benefitDark}>
                                      {hasLabOffer ? `${labMetric.top} ${labMetric.bottom}` : "Verified Center"}
                                    </strong>
                                  </div>
                                </div>
                              </div>

                              {/* Facility Mini-Cards Row */}
                              {c.declaredServices.length > 0 && (
                                <div className={styles.miniGrid} aria-label="Declared center services">
                                  {c.declaredServices.slice(0, 5).map((svc) => {
                                    const SvcIcon = getServiceMiniIcon(svc);
                                    return (
                                      <div key={svc} className={styles.miniTile}>
                                        <SvcIcon size={17} className={styles.icoGreen} aria-hidden="true" />
                                        <span>{nice(svc)}</span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Bottom Action Row */}
                              <div className={styles.cardActions}>
                                <Link
                                  href={"/healthcare/centers/" + encodeURIComponent(c.slug)}
                                  className={styles.btnOutlinePill}
                                >
                                  View Details
                                </Link>
                                <Link href={primaryBookHref} className={styles.btnPrimaryPill}>
                                  {isLab ? (
                                    <FlaskConical size={15} aria-hidden="true" />
                                  ) : (
                                    <CalendarCheck size={15} aria-hidden="true" />
                                  )}
                                  <span>{isLab ? "Book Test" : "Book Appointment"}</span>
                                </Link>
                                {c.publicPhone ? (
                                  <a
                                    href={"tel:" + c.publicPhone}
                                    className={styles.btnPhone}
                                    aria-label={"Call " + c.centerName}
                                  >
                                    <Phone size={15} aria-hidden="true" />
                                  </a>
                                ) : mapHref ? (
                                  <a
                                    href={mapHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={styles.btnPhone}
                                    aria-label={"Directions to " + c.centerName}
                                  >
                                    <MapPin size={15} aria-hidden="true" />
                                  </a>
                                ) : null}
                              </div>
                            </div>
                          </article>
                        );
                      })
                    : sortedDoctorItems.map((d) => (
                        <article key={d.doctorRef + ":" + d.centerSlug} className={styles.centerCard}>
                          <div className={styles.cardBody}>
                            <div className={styles.cardTitleRow}>
                              <div>
                                <h3>
                                  <Link href={"/health-network/doctors/" + encodeURIComponent(d.doctorRef)}>
                                    {d.doctorName}
                                  </Link>
                                  <BadgeCheck size={16} className={styles.verifiedTick} aria-hidden="true" />
                                </h3>
                                <p className={styles.cardAddr}>
                                  <Building2 size={13} aria-hidden="true" />
                                  <span>{d.centerName}</span>
                                </p>
                              </div>
                              {Number.isInteger(d.experienceYears) && d.experienceYears >= 0 && (
                                <span className={styles.typeChip}>
                                  {d.experienceYears} {d.experienceYears === 1 ? "yr" : "yrs"} exp
                                </span>
                              )}
                            </div>

                            <p className={styles.docMeta}>
                              {d.specialties.join(", ") || "Specialty not listed"}
                              {d.qualifications.length > 0 ? " · " + d.qualifications.join(", ") : ""}
                            </p>
                            <p className={styles.cardAddr}>
                              <MapPin size={13} aria-hidden="true" />
                              <span>
                                {d.address}, {d.pinCode}
                              </span>
                            </p>

                            <div className={styles.benefitStrip}>
                              <div className={styles.benefitRow}>
                                <Stethoscope size={15} className={styles.icoGreen} aria-hidden="true" />
                                <span>
                                  Consultation Fee:{" "}
                                  <strong className={styles.benefitRed}>
                                    {d.fee ? rupee(d.fee.amountMinor) : "Fee not listed"}
                                  </strong>
                                  {d.fee ? " · In-person" : ""}
                                </span>
                              </div>
                            </div>

                            <div className={styles.cardActions}>
                              <Link
                                href={"/health-network/doctors/" + encodeURIComponent(d.doctorRef)}
                                className={styles.btnOutline}
                              >
                                View Profile
                              </Link>
                              {!canReschedule && d.fee && (
                                <Link
                                  href={
                                    "/health-network/doctors/" +
                                    encodeURIComponent(d.doctorRef) +
                                    "/schedule?center=" +
                                    encodeURIComponent(d.centerSlug)
                                  }
                                  className={styles.btnPrimary}
                                >
                                  <CalendarCheck size={15} aria-hidden="true" />
                                  <span>Book Appointment</span>
                                </Link>
                              )}
                              {canReschedule && d.fee && (
                                <Link
                                  href={
                                    "/health-network/doctors/" +
                                    encodeURIComponent(d.doctorRef) +
                                    "/schedule?center=" +
                                    encodeURIComponent(d.centerSlug) +
                                    "&reschedule=" +
                                    encodeURIComponent(rescheduleRef) +
                                    "&version=" +
                                    rescheduleVersion
                                  }
                                  className={styles.btnPrimary}
                                >
                                  Choose Time
                                </Link>
                              )}
                            </div>
                          </div>
                        </article>
                      ))}
                </div>
              )}

              {result.state === "READY" && result.next && (
                <div className={styles.nextRow}>
                  <Link href={"/health-network?tab=" + tab + "&" + next.toString()} className={styles.btnOutline}>
                    Next results
                  </Link>
                </div>
              )}
            </section>
          </div>
        </div>

        <p className={styles.disclaimer}>
          Listings do not imply availability, a booking, a benefit amount, or a medical recommendation.
        </p>
      </main>
    </HealthcarePublicChrome>
  );
}
