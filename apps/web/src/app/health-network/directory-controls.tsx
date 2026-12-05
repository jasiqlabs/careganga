"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  BriefcaseMedical,
  Check,
  ChevronDown,
  Filter,
  Heart,
  HeartPulse,
  LayoutGrid,
  MapPin,
  Search,
  Stethoscope,
} from "lucide-react";
import styles from "./directory.module.css";

export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

interface DropdownOption {
  value: string;
  label: string;
}

function CustomDropdown({
  id,
  name,
  value,
  onChange,
  options,
  variant = "bar",
}: {
  id: string;
  name: string;
  value: string;
  onChange: (val: string) => void;
  options: DropdownOption[];
  variant?: "bar" | "side";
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
    <div className={styles.customDropWrap} ref={wrapRef}>
      {value && <input type="hidden" name={name} value={value} />}
      <button
        id={id}
        type="button"
        className={variant === "side" ? styles.customDropTriggerSide : styles.customDropTrigger}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={styles.customDropValue}>{currentLabel}</span>
        <ChevronDown
          size={15}
          className={`${styles.customDropChev} ${open ? styles.customDropChevRotated : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul className={styles.customDropMenu} role="listbox">
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <li key={opt.value || "all"}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={active ? styles.customDropSelected : styles.customDropOption}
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

interface SidebarProps {
  tab: "centers" | "doctors";
  view: "grid" | "list" | "map";
  sortBy: "recommended" | "name";
  activeCategory: string;
  activeService: string;
  activeBenefit: string;
  activePin: string;
  selectedState: string;
  selectedDistrict: string;
  selectedBlock: string;
  activeDay: string;
  activeFacility: string;
  activeQuery: string;
  specialty: string;
  minFee: string;
  maxFee: string;
  minExperience: string;
  maxExperience: string;
  canReschedule: boolean;
  rescheduleRef: string;
  rescheduleVersion: number;
  centerTypeFacets: FacetOption[];
  benefitFacets: FacetOption[];
  facilityFacets: FacetOption[];
  districts: Array<{ value: string; label: string; parentRef: string | null }>;
  blocks: Array<{ value: string; label: string; parentRef: string | null }>;
}

export function HealthNetworkSidebar(props: SidebarProps) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [districtVal, setDistrictVal] = useState(props.selectedDistrict);
  const [blockVal, setBlockVal] = useState(props.selectedBlock);
  const [dayVal, setDayVal] = useState(props.activeDay);

  const buildUrl = (overrides: Record<string, string>) => {
    const p = new URLSearchParams();
    p.set("tab", props.tab);
    p.set("view", props.view);
    if (props.sortBy === "name") p.set("sort", "name");
    if (props.canReschedule) {
      p.set("reschedule", props.rescheduleRef);
      p.set("version", String(props.rescheduleVersion));
    }

    const state: Record<string, string> = {
      category: props.activeCategory,
      service: props.activeService,
      benefit: props.activeBenefit,
      pin: props.activePin,
      state: props.selectedState,
      district: props.selectedDistrict,
      block: props.selectedBlock,
      day: props.activeDay,
      facility: props.activeFacility,
      q: props.activeQuery,
      specialty: props.specialty,
      minFee: props.minFee,
      maxFee: props.maxFee,
      minExperience: props.minExperience,
      maxExperience: props.maxExperience,
      ...overrides,
    };

    for (const [k, v] of Object.entries(state)) {
      if (v && v.trim()) p.set(k, v.trim());
    }
    return "/health-network?" + p.toString();
  };

  const toggleFacet = (key: "category" | "service" | "benefit", val: string, current: string) => {
    const nextVal = current === val ? "" : val;
    router.push(buildUrl({ [key]: nextVal }));
  };

  return (
    <aside className={styles.sidebar} aria-label="Filter directory">
      <div className={styles.sidebarHead}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Filter size={18} strokeWidth={2.2} aria-hidden="true" />
          <span>Filter {props.tab === "centers" ? "Centers" : "Doctors"}</span>
        </span>
        <button
          type="button"
          className={styles.mobileFilterToggle}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? "Hide Filters" : "Show Filters"}
        </button>
      </div>

      <form
        action="/health-network"
        method="get"
        className={`${styles.sidebarForm} ${mobileOpen ? "" : styles.sidebarFormCollapsedMobile}`}
      >
        <input type="hidden" name="tab" value={props.tab} />
        <input type="hidden" name="view" value={props.view} />
        {props.sortBy === "name" && <input type="hidden" name="sort" value="name" />}
        {props.activeBenefit && <input type="hidden" name="benefit" value={props.activeBenefit} />}
        {props.selectedState && <input type="hidden" name="state" value={props.selectedState} />}
        {props.activeQuery && <input type="hidden" name="q" value={props.activeQuery} />}
        {props.canReschedule && (
          <>
            <input type="hidden" name="reschedule" value={props.rescheduleRef} />
            <input type="hidden" name="version" value={props.rescheduleVersion} />
          </>
        )}

        {/* 1. Center Type */}
        <div className={styles.facetGroup}>
          <h3>
            <Stethoscope size={16} className={styles.icoGreen} aria-hidden="true" />
            <span>Center Type</span>
          </h3>
          <div className={styles.facetList}>
            {props.centerTypeFacets.map((item) => {
              const checked =
                item.value === "" ? props.activeCategory === "" : props.activeCategory === item.value;
              return (
                <button
                  key={item.value || "all"}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  className={styles.facetBtnRow}
                  onClick={() =>
                    item.value === ""
                      ? router.push(buildUrl({ category: "" }))
                      : toggleFacet("category", item.value, props.activeCategory)
                  }
                >
                  <span className={styles.facetCheckLeft}>
                    <span className={checked ? styles.squareChecked : styles.squareBox} aria-hidden="true">
                      {checked && <Check size={12} strokeWidth={3} />}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  <span className={styles.facetPillBadge}>{item.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. CareGanga Benefit */}
        <div className={styles.facetGroup}>
          <h3>
            <HeartPulse size={16} className={styles.icoGreen} aria-hidden="true" />
            <span>CareGanga Benefit</span>
          </h3>
          <div className={styles.facetList}>
            {props.benefitFacets.map((item) => {
              const checked = props.activeBenefit === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  className={styles.facetBtnRow}
                  onClick={() => toggleFacet("benefit", item.value, props.activeBenefit)}
                >
                  <span className={styles.facetCheckLeft}>
                    <span className={checked ? styles.squareChecked : styles.squareBox} aria-hidden="true">
                      {checked && <Check size={12} strokeWidth={3} />}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  <span className={styles.facetPillBadge}>{item.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Facilities */}
        <div className={styles.facetGroup}>
          <h3>
            <LayoutGrid size={16} className={styles.icoGreen} aria-hidden="true" />
            <span>Facilities</span>
          </h3>
          <div className={styles.facetList}>
            {props.facilityFacets.map((item) => {
              const checked = props.activeService === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  className={styles.facetBtnRow}
                  onClick={() => toggleFacet("service", item.value, props.activeService)}
                >
                  <span className={styles.facetCheckLeft}>
                    <span className={checked ? styles.squareChecked : styles.squareBox} aria-hidden="true">
                      {checked && <Check size={12} strokeWidth={3} />}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  <span className={styles.facetPillBadge}>{item.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Additional Backend Filters */}
        <div className={styles.facetGroup}>
          <h3>
            <MapPin size={16} className={styles.icoGreen} aria-hidden="true" />
            <span>Location &amp; Advanced</span>
          </h3>

          <label className={styles.sideLabel}>
            <span>PIN code (optional)</span>
            <input
              name="pin"
              defaultValue={props.activePin}
              inputMode="numeric"
              pattern="[1-9][0-9]{5}"
              maxLength={6}
              placeholder="6-digit PIN"
            />
          </label>

          {props.selectedState &&
            props.districts.some((a) => a.parentRef === props.selectedState) && (
              <div className={styles.sideLabel}>
                <label htmlFor="hn-side-district">District</label>
                <CustomDropdown
                  id="hn-side-district"
                  name="district"
                  variant="side"
                  value={districtVal}
                  onChange={setDistrictVal}
                  options={[
                    { value: "", label: "All districts" },
                    ...props.districts
                      .filter((a) => a.parentRef === props.selectedState)
                      .map((a) => ({ value: a.value, label: a.label })),
                  ]}
                />
              </div>
            )}

          {props.selectedDistrict &&
            props.blocks.some((a) => a.parentRef === props.selectedDistrict) && (
              <div className={styles.sideLabel}>
                <label htmlFor="hn-side-block">Block (optional)</label>
                <CustomDropdown
                  id="hn-side-block"
                  name="block"
                  variant="side"
                  value={blockVal}
                  onChange={setBlockVal}
                  options={[
                    { value: "", label: "All blocks" },
                    ...props.blocks
                      .filter((a) => a.parentRef === props.selectedDistrict)
                      .map((a) => ({ value: a.value, label: a.label })),
                  ]}
                />
              </div>
            )}

          <div className={styles.sideLabel}>
            <label htmlFor="hn-side-day">Operating weekday</label>
            <CustomDropdown
              id="hn-side-day"
              name="day"
              variant="side"
              value={dayVal}
              onChange={setDayVal}
              options={[
                { value: "", label: "Any recorded day" },
                ...["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map(
                  (v, i) => ({ value: String(i), label: v })
                ),
              ]}
            />
          </div>

          <label className={styles.sideLabel}>
            <span>Facilities (optional)</span>
            <input
              name="facility"
              defaultValue={props.activeFacility}
              maxLength={80}
              placeholder="e.g. Wheelchair access"
            />
          </label>

          {props.tab === "doctors" && (
            <>
              <label className={styles.sideLabel}>
                <span>Specialty</span>
                <input
                  name="specialty"
                  defaultValue={props.specialty}
                  maxLength={60}
                  placeholder="e.g. General Medicine"
                />
              </label>
              <div className={styles.sidePairRow}>
                <label className={styles.sideLabel}>
                  <span>Min fee (₹)</span>
                  <input
                    name="minFee"
                    inputMode="numeric"
                    type="number"
                    min={0}
                    max={9999999}
                    placeholder="0"
                    defaultValue={props.minFee}
                  />
                </label>
                <label className={styles.sideLabel}>
                  <span>Max fee (₹)</span>
                  <input
                    name="maxFee"
                    inputMode="numeric"
                    type="number"
                    min={0}
                    max={9999999}
                    placeholder="Any"
                    defaultValue={props.maxFee}
                  />
                </label>
              </div>
              <div className={styles.sidePairRow}>
                <label className={styles.sideLabel}>
                  <span>Min exp (yrs)</span>
                  <input
                    name="minExperience"
                    inputMode="numeric"
                    type="number"
                    min={0}
                    max={70}
                    placeholder="0"
                    defaultValue={props.minExperience}
                  />
                </label>
                <label className={styles.sideLabel}>
                  <span>Max exp (yrs)</span>
                  <input
                    name="maxExperience"
                    inputMode="numeric"
                    type="number"
                    min={0}
                    max={70}
                    placeholder="Any"
                    defaultValue={props.maxExperience}
                  />
                </label>
              </div>
            </>
          )}
        </div>

        <div className={styles.sidebarActions}>
          <button type="submit" className={styles.applyBtn}>
            Apply Filters
          </button>
          <Link
            href={
              "/health-network?tab=" +
              props.tab +
              (props.canReschedule
                ? "&reschedule=" +
                  encodeURIComponent(props.rescheduleRef) +
                  "&version=" +
                  props.rescheduleVersion
                : "")
            }
            className={styles.resetLink}
          >
            Reset filters
          </Link>
        </div>
      </form>
    </aside>
  );
}

interface SearchBarProps {
  tab: "centers" | "doctors";
  view: "grid" | "list" | "map";
  sortBy: "recommended" | "name";
  selectedState: string;
  activeCategory: string;
  activeQuery: string;
  activeBenefit: string;
  activeService: string;
  canReschedule: boolean;
  rescheduleRef: string;
  rescheduleVersion: number;
  states: Array<{ value: string; label: string }>;
  categories: ReadonlyArray<readonly [string, string]>;
}

export function HealthNetworkSearchBar(props: SearchBarProps) {
  const [stateVal, setStateVal] = useState(props.selectedState);
  const [catVal, setCatVal] = useState(props.activeCategory);
  const [qVal, setQVal] = useState(props.activeQuery);

  return (
    <form
      action="/health-network"
      method="get"
      className={styles.topSearchBar}
      aria-label="Search centers and doctors"
    >
      <input type="hidden" name="tab" value={props.tab} />
      <input type="hidden" name="view" value={props.view} />
      {props.sortBy === "name" && <input type="hidden" name="sort" value="name" />}
      {props.activeBenefit && <input type="hidden" name="benefit" value={props.activeBenefit} />}
      {props.activeService && <input type="hidden" name="service" value={props.activeService} />}
      {props.canReschedule && (
        <>
          <input type="hidden" name="reschedule" value={props.rescheduleRef} />
          <input type="hidden" name="version" value={props.rescheduleVersion} />
        </>
      )}

      {/* Field 1: Location (State / District) */}
      <div className={styles.searchBoxField}>
        <MapPin size={20} strokeWidth={2} className={styles.icoGreen} aria-hidden="true" />
        <div className={styles.searchBoxStack}>
          <label htmlFor="hn-state" className={styles.searchBoxLabel}>
            Location (State / District)
          </label>
          <CustomDropdown
            id="hn-state"
            name="state"
            variant="bar"
            value={stateVal}
            onChange={setStateVal}
            options={[
              { value: "", label: "All Locations" },
              ...props.states.map((a) => ({ value: a.value, label: a.label })),
            ]}
          />
        </div>
      </div>

      {/* Field 2: Service Type */}
      <div className={styles.searchBoxField}>
        <BriefcaseMedical size={20} strokeWidth={2} className={styles.icoGreen} aria-hidden="true" />
        <div className={styles.searchBoxStack}>
          <label htmlFor="hn-cat" className={styles.searchBoxLabel}>
            Service Type
          </label>
          <CustomDropdown
            id="hn-cat"
            name="category"
            variant="bar"
            value={catVal}
            onChange={setCatVal}
            options={[
              { value: "", label: "All Services" },
              ...props.categories.map(([code, label]) => ({ value: code, label })),
            ]}
          />
        </div>
      </div>

      {/* Field 3: Search by Center / Lab Name */}
      <div className={styles.searchBoxWide}>
        <Search size={20} strokeWidth={2} className={styles.icoGreen} aria-hidden="true" />
        <div className={styles.searchBoxStack}>
          <label htmlFor="hn-q" className={styles.searchBoxLabelDark}>
            Search by Center / Lab Name
          </label>
          <input
            id="hn-q"
            name="q"
            type="search"
            maxLength={80}
            value={qVal}
            onChange={(e) => setQVal(e.target.value)}
            placeholder={
              props.tab === "doctors"
                ? "Enter doctor name or qualification..."
                : "Enter center name, test, or service..."
            }
          />
        </div>
      </div>

      {/* Right CTA Button */}
      <button type="submit" className={styles.topSearchBtn}>
        <Search size={17} strokeWidth={2.2} aria-hidden="true" />
        <span>Search {props.tab === "centers" ? "Centers" : "Doctors"}</span>
      </button>
    </form>
  );
}

export function WishlistHeartButton({ centerName }: { centerName: string }) {
  const [saved, setSaved] = useState(false);
  return (
    <button
      type="button"
      className={styles.wishlistBtn}
      aria-label={(saved ? "Remove " : "Save ") + centerName}
      aria-pressed={saved}
      onClick={() => setSaved((s) => !s)}
    >
      <Heart
        size={17}
        strokeWidth={2}
        color={saved ? "#dc2626" : "#111827"}
        fill={saved ? "#dc2626" : "none"}
      />
    </button>
  );
}
