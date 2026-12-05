"use client";

export function OperationsSummarySkeletons() {
  return (
    <div
      className="cg-osum-skel-stack"
      aria-label="Loading operational summary sections"
      aria-busy="true"
    >
      {/* Snapshot metadata bar placeholder */}
      <div className="cg-osum-snapshot-bar">
        <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
          <div
            className="cg-osum-skeleton"
            style={{ width: 16, height: 16, borderRadius: "50%", flexShrink: 0 }}
          />
          <div
            className="cg-osum-skeleton"
            style={{ width: "min(360px, 82%)", height: 14 }}
          />
        </div>
      </div>

      {/* 4 Metric Cards Skeletons */}
      <div className="cg-osum-metrics-grid">
        {[6, 6, 5, 8].map((rowCount, cardIdx) => (
          <div key={cardIdx} className="cg-osum-metric-card">
            <div className="cg-osum-metric-card-head">
              <div className="cg-osum-metric-title-wrap">
                <div
                  className="cg-osum-skeleton"
                  style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0 }}
                />
                <div
                  className="cg-osum-skeleton"
                  style={{ width: 92, height: 16 }}
                />
              </div>
            </div>

            <div className="cg-osum-total-box">
              <div className="cg-osum-skeleton" style={{ width: 46, height: 13 }} />
              <div className="cg-osum-skeleton" style={{ width: 34, height: 22 }} />
            </div>

            <div className="cg-osum-metric-list">
              {Array.from({ length: rowCount - 1 }).map((_, rowIdx) => (
                <div key={rowIdx} className="cg-osum-skel-row">
                  <div
                    className="cg-osum-skeleton"
                    style={{ width: `${56 + ((rowIdx * 11) % 28)}%`, height: 12 }}
                  />
                  <div
                    className="cg-osum-skeleton"
                    style={{ width: 22, height: 14 }}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Linked Finance Budget Skeleton */}
      <div className="cg-osum-finance-card">
        <div className="cg-osum-section-head">
          <div className="cg-osum-section-title-group">
            <div
              className="cg-osum-skeleton"
              style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0 }}
            />
            <div style={{ display: "grid", gap: 6 }}>
              <div className="cg-osum-skeleton" style={{ width: 165, height: 16 }} />
              <div className="cg-osum-skeleton" style={{ width: 210, height: 11 }} />
            </div>
          </div>
          <div
            className="cg-osum-skeleton"
            style={{ width: 108, height: 24, borderRadius: 999 }}
          />
        </div>

        <div className="cg-osum-finance-grid">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="cg-osum-finance-tile">
              <div className="cg-osum-skeleton" style={{ width: 105, height: 11 }} />
              <div className="cg-osum-skeleton" style={{ width: 124, height: 22 }} />
            </div>
          ))}
        </div>
      </div>

      {/* Recent Permitted Events Skeleton */}
      <div className="cg-osum-events-card">
        <div className="cg-osum-section-head">
          <div className="cg-osum-section-title-group">
            <div
              className="cg-osum-skeleton"
              style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0 }}
            />
            <div style={{ display: "grid", gap: 6 }}>
              <div className="cg-osum-skeleton" style={{ width: 175, height: 16 }} />
              <div className="cg-osum-skeleton" style={{ width: 195, height: 11 }} />
            </div>
          </div>
          <div
            className="cg-osum-skeleton"
            style={{ width: 70, height: 22, borderRadius: 999 }}
          />
        </div>

        <div className="cg-osum-table-wrap cg-osum-desktop-table">
          <table className="cg-osum-table">
            <thead>
              <tr>
                {["Source", "Record", "Action", "Status", "Time (IST)"].map((col) => (
                  <th key={col}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 4 }).map((_, idx) => (
                <tr key={idx}>
                  <td>
                    <div
                      className="cg-osum-skeleton"
                      style={{ width: 76, height: 22, borderRadius: 999 }}
                    />
                  </td>
                  <td>
                    <div
                      className="cg-osum-skeleton"
                      style={{ width: `${65 + ((idx * 13) % 25)}%`, height: 13 }}
                    />
                  </td>
                  <td>
                    <div className="cg-osum-skeleton" style={{ width: 90, height: 13 }} />
                  </td>
                  <td>
                    <div
                      className="cg-osum-skeleton"
                      style={{ width: 82, height: 22, borderRadius: 999 }}
                    />
                  </td>
                  <td>
                    <div className="cg-osum-skeleton" style={{ width: 128, height: 12 }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="cg-osum-mobile-events">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="cg-osum-mobile-event-card">
              <div className="cg-osum-mobile-event-top">
                <div
                  className="cg-osum-skeleton"
                  style={{ width: 74, height: 20, borderRadius: 999 }}
                />
                <div
                  className="cg-osum-skeleton"
                  style={{ width: 82, height: 20, borderRadius: 999 }}
                />
              </div>
              <div className="cg-osum-skeleton" style={{ width: "78%", height: 14 }} />
              <div className="cg-osum-skeleton" style={{ width: "54%", height: 12 }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
