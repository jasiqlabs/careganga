# CareGanga Healthcare Public UI — Backend & CMS Gaps

This file records the exact data/API gaps observed while designing the `/healthcare` public page (`apps/web/src/features/cms-public-content/cms-healthcare-page.tsx`) so that no hardcoded percentages or fake placeholders are shipped in production.

---

## 1. Medicine Order & Nursing / OT Contribution / Discount Percentages

- **UI Location:** `/healthcare` → Top-right **"CareGanga Contribution & Discount"** card (Columns 3 & 4).
- **Expected UI:** Dynamic `Upto X% Contribution` (Medicine Order) and `Upto X% Discount` (Nursing & OT Services).
- **Current Backend State:**
  - `CG-22` (Pharmacy ERP), `CG-23` (Nursing ERP), and `CG-24` (OT/Procedure ERP) are currently **OFF / unimplemented**.
  - Only per-center indicative partner listings (`GET /api/v1/public/health-network/partner-offers/:centerSlug`) exist without Foundation-controlled contribution or discount percentages.
- **Current Truthful UI Behavior:** Displays `Partner / Listing` instead of hardcoded `20%` or `30%`.
- **Closure Action:** When `CG-22 / CG-23 / CG-24` (or an admin-controlled public policy projection) exposes Foundation contribution/discount rates, bind Columns 3 & 4 directly to that API response.

---

## 2. Hero Doctor & Patient Photo (`HERO` CMS Asset)

- **UI Location:** `/healthcare` → Top-left emerald green **"CareGanga Healthcare Assistance"** banner card (right-side photo).
- **Current Backend State:**
  - Bound dynamically to `page.assets.find((a) => a.role === "HERO")` from `publishedCmsPage("healthcare")` (`CG-18` CMS).
  - If no `HERO` image asset is uploaded and published for the `healthcare` CMS page, no photo URL is returned.
- **Current Truthful UI Behavior:** Renders a clean `HeartPulse` fallback graphic inside the emerald banner when no `HERO` asset exists.
- **Closure Action:** Upload and publish an approved `HERO` image on the `healthcare` page in CG-18 CMS Admin; it will render automatically without code changes.

---

## 3. Doctor Consultation & Lab Discount Dynamic Dependencies

- **Doctor Consultation (`benefits`):** Bound to `GET /api/v1/public/healthcare-assistance/consultation-benefits` (`CG-17`). If no approved active consultation policy exists in the database, it truthfully displays `Policy / At Booking` instead of a hardcoded `50%`.
- **Lab Test & Diagnostics (`labOffers`):** Bound to `GET /api/v1/public/diagnostics/offers` (`CG-16`), computing the max percentage difference between `basePriceMinor` and `patientPriceMinor`. If no discounted lab offers exist, it truthfully displays `Approved / Lab Rates` instead of a hardcoded `40%`.

---

## 4. Service Categories & District Dropdowns

- **Service Categories (`Select Service` & `Our Healthcare Services` cards):** Driven dynamically from `HEALTHCARE_CATEGORIES` section + `FEATURE` assets in `publishedCmsPage("healthcare")`.
- **Location (`Location (District)`):** Driven dynamically from `GET /api/v1/public/health-network/facets` (`publicAreas()` filtered by `level === "DISTRICT"`). If no districts are seeded/approved in the database, only `All Districts` appears.
