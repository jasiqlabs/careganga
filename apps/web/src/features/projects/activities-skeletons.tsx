"use client";

export function ActivitiesKpisSkeleton() {
  return (
    <section
      className="cg-act-kpi-grid"
      aria-label="Loading activity metrics"
      aria-busy="true"
    >
      {Array.from({ length: 5 }).map((_, idx) => (
        <div className="cg-act-kpi-card" key={idx}>
          <div
            className="cg-act-skeleton"
            style={{ width: 40, height: 40, borderRadius: "50%", flexShrink: 0 }}
          />
          <div className="cg-act-kpi-meta" style={{ gap: 6 }}>
            <div
              className="cg-act-skeleton"
              style={{ width: "74%", height: 11 }}
            />
            <div
              className="cg-act-skeleton"
              style={{ width: "38%", height: 22 }}
            />
            <div
              className="cg-act-skeleton"
              style={{ width: "60%", height: 10 }}
            />
          </div>
        </div>
      ))}
    </section>
  );
}

export function ActivitiesFiltersSkeleton() {
  return (
    <section
      className="cg-act-card cg-act-filters-card"
      aria-label="Loading activity filters"
      aria-busy="true"
    >
      <div className="cg-act-card-header">
        <div className="cg-act-card-title-group">
          <div
            className="cg-act-skeleton"
            style={{ width: 28, height: 28, borderRadius: 8 }}
          />
          <div
            className="cg-act-skeleton"
            style={{ width: 170, height: 16 }}
          />
        </div>
        <div
          className="cg-act-skeleton"
          style={{ width: 96, height: 32, borderRadius: 8 }}
        />
      </div>
      <div className="cg-act-filters-grid" style={{ marginTop: 14 }}>
        {Array.from({ length: 10 }).map((_, idx) => (
          <div key={idx} className="cg-act-filter-field">
            <div
              className="cg-act-skeleton"
              style={{ width: "54%", height: 11 }}
            />
            <div
              className="cg-act-skeleton"
              style={{ width: "100%", height: 38, borderRadius: 8 }}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

export function ActivitiesTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading activities">
      <div className="cg-act-table-wrap cg-act-desktop-table">
        <table className="cg-act-table">
          <thead>
            <tr>
              {[
                "Activity ID",
                "Activity Name",
                "Project / Program",
                "Category",
                "Location",
                "Date & Time",
                "Assigned Staff",
                "Status",
                "Actions",
              ].map((head) => (
                <th key={head}>{head}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }).map((_, i) => (
              <tr key={i}>
                <td>
                  <div
                    className="cg-act-skeleton"
                    style={{ width: 66, height: 22, borderRadius: 6 }}
                  />
                </td>
                <td>
                  <div className="cg-act-cell-stack" style={{ gap: 5 }}>
                    <div
                      className="cg-act-skeleton"
                      style={{ width: "86%", height: 13 }}
                    />
                    <div
                      className="cg-act-skeleton"
                      style={{ width: "56%", height: 10 }}
                    />
                  </div>
                </td>
                <td>
                  <div className="cg-act-cell-stack" style={{ gap: 5 }}>
                    <div
                      className="cg-act-skeleton"
                      style={{ width: 88, height: 13 }}
                    />
                    <div
                      className="cg-act-skeleton"
                      style={{ width: 56, height: 10 }}
                    />
                  </div>
                </td>
                <td>
                  <div
                    className="cg-act-skeleton"
                    style={{ width: 72, height: 22, borderRadius: 999 }}
                  />
                </td>
                <td>
                  <div className="cg-act-cell-stack" style={{ gap: 5 }}>
                    <div
                      className="cg-act-skeleton"
                      style={{ width: "82%", height: 13 }}
                    />
                    <div
                      className="cg-act-skeleton"
                      style={{ width: "52%", height: 10 }}
                    />
                  </div>
                </td>
                <td>
                  <div
                    className="cg-act-skeleton"
                    style={{ width: 96, height: 12 }}
                  />
                </td>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div
                      className="cg-act-skeleton"
                      style={{ width: 24, height: 24, borderRadius: "50%" }}
                    />
                    <div
                      className="cg-act-skeleton"
                      style={{ width: 72, height: 12 }}
                    />
                  </div>
                </td>
                <td>
                  <div
                    className="cg-act-skeleton"
                    style={{ width: 74, height: 22, borderRadius: 999 }}
                  />
                </td>
                <td>
                  <div
                    className="cg-act-skeleton"
                    style={{
                      width: 64,
                      height: 28,
                      borderRadius: 7,
                      marginLeft: "auto",
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cg-act-mobile-cards">
        {Array.from({ length: Math.min(rows, 3) }).map((_, i) => (
          <div className="cg-act-mobile-card" key={i}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div
                className="cg-act-skeleton"
                style={{ width: 76, height: 22, borderRadius: 6 }}
              />
              <div
                className="cg-act-skeleton"
                style={{ width: 74, height: 22, borderRadius: 999 }}
              />
            </div>
            <div
              className="cg-act-skeleton"
              style={{ width: "82%", height: 15 }}
            />
            <div
              className="cg-act-skeleton"
              style={{ width: "100%", height: 64, borderRadius: 8 }}
            />
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div
                className="cg-act-skeleton"
                style={{ width: 114, height: 24, borderRadius: 999 }}
              />
              <div
                className="cg-act-skeleton"
                style={{ width: 72, height: 30, borderRadius: 7 }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ActivitiesAsideSkeleton() {
  return (
    <aside
      className="cg-act-aside"
      aria-label="Loading activity overview panels"
      aria-busy="true"
    >
      {/* Activities Overview */}
      <section className="cg-act-card cg-act-panel-card">
        <div
          className="cg-act-skeleton"
          style={{ width: 136, height: 15 }}
        />
        <div style={{ display: "grid", gap: 11 }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} style={{ display: "grid", gap: 5 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <div
                  className="cg-act-skeleton"
                  style={{ width: 88, height: 11 }}
                />
                <div
                  className="cg-act-skeleton"
                  style={{ width: 26, height: 11 }}
                />
              </div>
              <div
                className="cg-act-skeleton"
                style={{ width: "100%", height: 6, borderRadius: 999 }}
              />
            </div>
          ))}
        </div>
      </section>

      {/* Activity Status */}
      <section className="cg-act-card cg-act-panel-card">
        <div
          className="cg-act-skeleton"
          style={{ width: 112, height: 15 }}
        />
        <div style={{ display: "grid", gap: 11 }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} style={{ display: "grid", gap: 5 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <div
                  className="cg-act-skeleton"
                  style={{ width: 70, height: 11 }}
                />
                <div
                  className="cg-act-skeleton"
                  style={{ width: 42, height: 11 }}
                />
              </div>
              <div
                className="cg-act-skeleton"
                style={{ width: "100%", height: 6, borderRadius: 999 }}
              />
            </div>
          ))}
        </div>
      </section>

      {/* Recent Activities */}
      <section className="cg-act-card cg-act-panel-card">
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <div
            className="cg-act-skeleton"
            style={{ width: 122, height: 15 }}
          />
          <div
            className="cg-act-skeleton"
            style={{ width: 48, height: 13 }}
          />
        </div>
        <div style={{ display: "grid", gap: 9 }}>
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="cg-act-skeleton"
              style={{ width: "100%", height: 50, borderRadius: 9 }}
            />
          ))}
        </div>
      </section>

      {/* Quick Actions */}
      <section className="cg-act-card cg-act-panel-card">
        <div
          className="cg-act-skeleton"
          style={{ width: 106, height: 15 }}
        />
        <div className="cg-act-quick-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="cg-act-skeleton"
              style={{ width: "100%", height: 82, borderRadius: 12 }}
            />
          ))}
        </div>
      </section>
    </aside>
  );
}

export function ActivityDetailSkeleton() {
  return (
    <section
      className="cg-act-detail-page"
      aria-label="Loading activity details"
      aria-busy="true"
    >
      <div className="cg-act-detail-topbar">
        <div style={{ display: "grid", gap: 6 }}>
          <div
            className="cg-act-skeleton"
            style={{ width: 130, height: 12 }}
          />
          <div
            className="cg-act-skeleton"
            style={{ width: 200, height: 24 }}
          />
        </div>
        <div
          className="cg-act-skeleton"
          style={{ width: 152, height: 36, borderRadius: 8 }}
        />
      </div>

      <div className="cg-act-card cg-act-detail-hero">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <div
            className="cg-act-skeleton"
            style={{ width: 78, height: 22, borderRadius: 6 }}
          />
          <div
            className="cg-act-skeleton"
            style={{ width: 64, height: 22, borderRadius: 6 }}
          />
          <div
            className="cg-act-skeleton"
            style={{ width: 82, height: 22, borderRadius: 999 }}
          />
        </div>
        <div
          className="cg-act-skeleton"
          style={{ width: "56%", height: 24 }}
        />
        <div className="cg-act-hero-highlights">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="cg-act-skeleton"
              style={{ width: "100%", height: 42, borderRadius: 9 }}
            />
          ))}
        </div>
      </div>

      <div className="cg-act-detail-grid">
        <div className="cg-act-card cg-act-detail-card">
          <div
            className="cg-act-skeleton"
            style={{ width: 170, height: 18 }}
          />
          <div className="cg-act-info-grid">
            {Array.from({ length: 9 }).map((_, i) => (
              <div
                key={i}
                className="cg-act-skeleton"
                style={{ width: "100%", height: 54, borderRadius: 10 }}
              />
            ))}
          </div>
          <div
            className="cg-act-skeleton"
            style={{ width: "100%", height: 76, borderRadius: 10 }}
          />
        </div>
        <div className="cg-act-card cg-act-detail-card">
          <div
            className="cg-act-skeleton"
            style={{ width: 150, height: 18 }}
          />
          <div style={{ display: "grid", gap: 8 }}>
            <div
              className="cg-act-skeleton"
              style={{ width: "100%", height: 38, borderRadius: 8 }}
            />
            <div
              className="cg-act-skeleton"
              style={{ width: "100%", height: 38, borderRadius: 8 }}
            />
          </div>
        </div>
      </div>

      <div className="cg-act-card cg-act-detail-card">
        <div
          className="cg-act-skeleton"
          style={{ width: 150, height: 18 }}
        />
        <div
          className="cg-act-skeleton"
          style={{ width: "100%", height: 56, borderRadius: 10 }}
        />
      </div>
    </section>
  );
}
