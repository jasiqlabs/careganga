# CareGanga Master Typography (`CG Master Typography`)

When the user asks for **"CG Master Typography"** / **"same font lagao"** / **"Schedule page wala font"**, always use the single shared font system already defined in `apps/web/src/app/globals.css`:

- **Primary UI Font (`--cg-font-primary`)**: `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` (weights `400`, `500`, `600`, `700`).
- **Brand / Logo Subtitle (`--cg-font-brand`)**: `'Montserrat', sans-serif` (weights `600`, `700`, `letter-spacing: 0.2em`, uppercase).
- **Hierarchy**:
  - Page Titles (`h1`, `.heading-main`): `Inter`, `700`, `letter-spacing: -0.02em`.
  - Section / Card / Table Headers (`h2`, `h3`, `.section-title`): `Inter`, `600`.
  - KPI Numbers (`.kpi-number`): `Inter`, `700`, `font-variant-numeric: tabular-nums`.
  - Tabs / Sidebar / Buttons: `Inter`, `500`–`600`.
  - Body / Table Cells / Subtitles: `Inter`, `400`.
- **Rule**: Never introduce `Georgia`, `Arial`, or ad-hoc fonts on CG-14/CG-15 admin, center, or public healthcare pages; always inherit or reference `var(--cg-font-primary)` / `var(--cg-font-brand)`.
