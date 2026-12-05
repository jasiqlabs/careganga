"use client";

export function ProjectsKpisSkeleton() {
  return (
    <section
      className="cg-proj-kpi-grid"
      aria-label="Loading project statistics"
      aria-busy="true"
    >
      {Array.from({ length: 5 }).map((_, index) => (
        <div className="cg-proj-kpi-card cg-proj-skeleton-card" key={index}>
          <div className="cg-proj-skeleton cg-proj-skel-circle" />
          <div className="cg-proj-kpi-meta" style={{ flex: 1 }}>
            <div className="cg-proj-skeleton cg-proj-skel-line-sm" />
            <div className="cg-proj-skeleton cg-proj-skel-line-lg" />
            <div className="cg-proj-skeleton cg-proj-skel-line-xs" />
          </div>
        </div>
      ))}
    </section>
  );
}

export function ProjectsTableRowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <>
      <div className="cg-proj-table-wrap cg-proj-desktop-table" aria-busy="true">
        <table className="cg-proj-table">
          <thead>
            <tr>
              {[
                "Project Code",
                "Project Name",
                "Category",
                "Location",
                "Start Date",
                "End Date",
                "Budget (₹)",
                "Progress",
                "Status",
                "Project Director",
                "Actions",
              ].map((head) => (
                <th key={head}>{head}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }).map((_, i) => (
              <tr key={i} className="cg-proj-skel-row">
                <td>
                  <div className="cg-proj-skeleton" style={{ width: 82, height: 18, borderRadius: 6 }} />
                </td>
                <td>
                  <div className="cg-proj-skel-stack">
                    <div className="cg-proj-skeleton" style={{ width: "86%", height: 14 }} />
                    <div className="cg-proj-skeleton" style={{ width: "52%", height: 11 }} />
                  </div>
                </td>
                <td>
                  <div className="cg-proj-skeleton" style={{ width: 72, height: 14 }} />
                </td>
                <td>
                  <div className="cg-proj-skeleton" style={{ width: 88, height: 14 }} />
                </td>
                <td>
                  <div className="cg-proj-skeleton" style={{ width: 68, height: 13 }} />
                </td>
                <td>
                  <div className="cg-proj-skeleton" style={{ width: 64, height: 13 }} />
                </td>
                <td>
                  <div className="cg-proj-skeleton" style={{ width: 60, height: 14 }} />
                </td>
                <td>
                  <div className="cg-proj-skel-stack">
                    <div className="cg-proj-skeleton" style={{ width: 32, height: 11 }} />
                    <div className="cg-proj-skeleton" style={{ width: 64, height: 6, borderRadius: 999 }} />
                  </div>
                </td>
                <td>
                  <div className="cg-proj-skeleton" style={{ width: 70, height: 22, borderRadius: 999 }} />
                </td>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div className="cg-proj-skeleton" style={{ width: 24, height: 24, borderRadius: "50%" }} />
                    <div className="cg-proj-skeleton" style={{ width: 68, height: 13 }} />
                  </div>
                </td>
                <td>
                  <div style={{ display: "inline-flex", gap: 4 }}>
                    <div className="cg-proj-skeleton" style={{ width: 28, height: 28, borderRadius: 7 }} />
                    <div className="cg-proj-skeleton" style={{ width: 28, height: 28, borderRadius: 7 }} />
                    <div className="cg-proj-skeleton" style={{ width: 28, height: 28, borderRadius: 7 }} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cg-proj-mobile-cards" aria-busy="true">
        {Array.from({ length: Math.min(rows, 4) }).map((_, i) => (
          <div className="cg-proj-mobile-card" key={i}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div className="cg-proj-skeleton" style={{ width: 95, height: 18, borderRadius: 6 }} />
              <div className="cg-proj-skeleton" style={{ width: 68, height: 22, borderRadius: 999 }} />
            </div>
            <div className="cg-proj-skeleton" style={{ width: "78%", height: 16 }} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div className="cg-proj-skeleton" style={{ width: "100%", height: 13 }} />
              <div className="cg-proj-skeleton" style={{ width: "100%", height: 13 }} />
            </div>
            <div className="cg-proj-skeleton" style={{ width: "100%", height: 7, borderRadius: 999 }} />
          </div>
        ))}
      </div>
    </>
  );
}

export function ProjectsAnalyticsSkeleton() {
  return (
    <aside className="cg-proj-aside" aria-label="Loading project analytics" aria-busy="true">
      {/* Project Overview Donut Skeleton */}
      <section className="cg-proj-card cg-proj-aside-card">
        <div className="cg-proj-skeleton" style={{ width: 120, height: 16, marginBottom: 14 }} />
        <div className="cg-proj-donut-skel-wrap">
          <div className="cg-proj-skeleton cg-proj-donut-skel-ring" />
          <div className="cg-proj-skel-stack" style={{ flex: 1 }}>
            <div className="cg-proj-skeleton" style={{ width: "85%", height: 12 }} />
            <div className="cg-proj-skeleton" style={{ width: "75%", height: 12 }} />
            <div className="cg-proj-skeleton" style={{ width: "80%", height: 12 }} />
            <div className="cg-proj-skeleton" style={{ width: "70%", height: 12 }} />
          </div>
        </div>
      </section>

      {/* Budget Overview Skeleton */}
      <section className="cg-proj-card cg-proj-aside-card">
        <div className="cg-proj-skeleton" style={{ width: 140, height: 16, marginBottom: 12 }} />
        <div className="cg-proj-skel-stack" style={{ gap: 10 }}>
          <div className="cg-proj-skeleton" style={{ width: "100%", height: 14 }} />
          <div className="cg-proj-skeleton" style={{ width: "100%", height: 8, borderRadius: 999 }} />
          <div className="cg-proj-skeleton" style={{ width: "100%", height: 14 }} />
          <div className="cg-proj-skeleton" style={{ width: "100%", height: 8, borderRadius: 999 }} />
        </div>
      </section>

      {/* Top Categories Skeleton */}
      <section className="cg-proj-card cg-proj-aside-card">
        <div className="cg-proj-skeleton" style={{ width: 145, height: 16, marginBottom: 12 }} />
        <div className="cg-proj-skel-stack" style={{ gap: 10 }}>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="cg-proj-skel-stack" style={{ gap: 5 }}>
              <div className="cg-proj-skeleton" style={{ width: "70%", height: 12 }} />
              <div className="cg-proj-skeleton" style={{ width: "100%", height: 6, borderRadius: 999 }} />
            </div>
          ))}
        </div>
      </section>

      {/* Recent Activities Skeleton */}
      <section className="cg-proj-card cg-proj-aside-card">
        <div className="cg-proj-skeleton" style={{ width: 125, height: 16, marginBottom: 12 }} />
        <div className="cg-proj-skel-stack" style={{ gap: 12 }}>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <div className="cg-proj-skeleton" style={{ width: 10, height: 10, borderRadius: "50%" }} />
              <div className="cg-proj-skel-stack" style={{ flex: 1 }}>
                <div className="cg-proj-skeleton" style={{ width: "85%", height: 13 }} />
                <div className="cg-proj-skeleton" style={{ width: "50%", height: 10 }} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </aside>
  );
}

export function ProjectDetailSkeleton() {
  return (
    <section
      className="cg-pd-root cg-proj-detail-skeleton"
      aria-label="Loading project details"
      aria-busy="true"
    >
      <div className="cg-pd-topbar">
        <div className="cg-proj-skeleton" style={{ width: 240, height: 18, borderRadius: 6 }} />
        <div className="cg-proj-skeleton" style={{ width: 92, height: 34, borderRadius: 8 }} />
      </div>

      <div className="cg-pd-header-grid">
        <div className="cg-proj-card cg-pd-header-card" style={{ minHeight: 152 }}>
          <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
            <div className="cg-proj-skeleton" style={{ width: 116, height: 116, borderRadius: 12, flexShrink: 0 }} />
            <div className="cg-proj-skel-stack" style={{ flex: 1, gap: 9 }}>
              <div className="cg-proj-skeleton" style={{ width: 96, height: 22, borderRadius: 999 }} />
              <div className="cg-proj-skeleton" style={{ width: "78%", height: 22 }} />
              <div className="cg-proj-skeleton" style={{ width: "60%", height: 14 }} />
              <div className="cg-proj-skeleton" style={{ width: "48%", height: 14 }} />
            </div>
          </div>
        </div>
        <div className="cg-proj-card cg-pd-header-card" style={{ minHeight: 152 }}>
          <div className="cg-proj-skeleton" style={{ width: 124, height: 13, marginBottom: 14 }} />
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <div className="cg-proj-skeleton" style={{ width: 46, height: 46, borderRadius: "50%" }} />
            <div className="cg-proj-skel-stack" style={{ flex: 1, gap: 8 }}>
              <div className="cg-proj-skeleton" style={{ width: "72%", height: 16 }} />
              <div className="cg-proj-skeleton" style={{ width: "54%", height: 12 }} />
              <div className="cg-proj-skeleton" style={{ width: "44%", height: 12 }} />
            </div>
          </div>
        </div>
        <div className="cg-proj-card cg-pd-header-card" style={{ minHeight: 152 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 14, alignItems: "center" }}>
            <div className="cg-proj-skel-stack" style={{ flex: 1, gap: 9 }}>
              <div className="cg-proj-skeleton" style={{ width: 92, height: 12 }} />
              <div className="cg-proj-skeleton" style={{ width: 144, height: 20 }} />
              <div className="cg-proj-skeleton" style={{ width: 108, height: 28, borderRadius: 8 }} />
            </div>
            <div className="cg-proj-skeleton" style={{ width: 88, height: 88, borderRadius: 10, flexShrink: 0 }} />
          </div>
        </div>
      </div>

      <div className="cg-pd-kpi-grid">
        {Array.from({ length: 6 }).map((_, i) => (
          <div className="cg-proj-card cg-pd-kpi-card" key={i} style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <div className="cg-proj-skeleton" style={{ width: 38, height: 38, borderRadius: 10, flexShrink: 0 }} />
            <div className="cg-proj-skel-stack" style={{ flex: 1, gap: 7 }}>
              <div className="cg-proj-skeleton" style={{ width: "72%", height: 11 }} />
              <div className="cg-proj-skeleton" style={{ width: "56%", height: 18 }} />
            </div>
          </div>
        ))}
      </div>

      <div className="cg-pd-tabs-bar" style={{ padding: 8 }}>
        <div style={{ display: "flex", gap: 8, overflow: "hidden" }}>
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="cg-proj-skeleton" style={{ width: 98, height: 34, borderRadius: 8, flexShrink: 0 }} />
          ))}
        </div>
      </div>

      <div className="cg-pd-row-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div className="cg-proj-card" key={i} style={{ minHeight: 220 }}>
            <div className="cg-proj-skeleton" style={{ width: "48%", height: 16, marginBottom: 16 }} />
            <div className="cg-proj-skel-stack" style={{ gap: 10 }}>
              <div className="cg-proj-skeleton" style={{ width: "92%", height: 12 }} />
              <div className="cg-proj-skeleton" style={{ width: "84%", height: 12 }} />
              <div className="cg-proj-skeleton" style={{ width: "76%", height: 12 }} />
              <div className="cg-proj-skeleton" style={{ width: "68%", height: 12 }} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
