"use client";

export function TasksKpisSkeleton() {
  return (
    <section
      className="cg-tasks-kpi-grid"
      aria-label="Loading task summary metrics"
      aria-busy="true"
    >
      {Array.from({ length: 6 }).map((_, idx) => (
        <div className="cg-tasks-kpi-card" key={idx}>
          <div
            className="cg-tasks-skeleton"
            style={{ width: 38, height: 38, borderRadius: "50%", flexShrink: 0 }}
          />
          <div className="cg-tasks-kpi-meta" style={{ gap: 6 }}>
            <div className="cg-tasks-skeleton" style={{ width: "74%", height: 11 }} />
            <div className="cg-tasks-skeleton" style={{ width: "42%", height: 22 }} />
            <div className="cg-tasks-skeleton" style={{ width: "64%", height: 10 }} />
          </div>
        </div>
      ))}
    </section>
  );
}

export function TasksTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading tasks">
      <div className="cg-tasks-table-wrap cg-tasks-desktop-table">
        <table className="cg-tasks-table">
          <thead>
            <tr>
              {[
                "Task ID",
                "Task Title",
                "Project",
                "Assigned To",
                "Priority",
                "Status",
                "Start Date",
                "Due Date",
                "Progress",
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
                  <div className="cg-tasks-skeleton" style={{ width: 76, height: 20 }} />
                </td>
                <td>
                  <div className="cg-tasks-cell-stack" style={{ gap: 5 }}>
                    <div className="cg-tasks-skeleton" style={{ width: "86%", height: 13 }} />
                    <div className="cg-tasks-skeleton" style={{ width: "54%", height: 10 }} />
                  </div>
                </td>
                <td>
                  <div className="cg-tasks-skeleton" style={{ width: 92, height: 13 }} />
                </td>
                <td>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div
                      className="cg-tasks-skeleton"
                      style={{ width: 24, height: 24, borderRadius: "50%" }}
                    />
                    <div className="cg-tasks-skeleton" style={{ width: 70, height: 12 }} />
                  </div>
                </td>
                <td>
                  <div
                    className="cg-tasks-skeleton"
                    style={{ width: 60, height: 22, borderRadius: 999 }}
                  />
                </td>
                <td>
                  <div
                    className="cg-tasks-skeleton"
                    style={{ width: 76, height: 22, borderRadius: 999 }}
                  />
                </td>
                <td>
                  <div className="cg-tasks-skeleton" style={{ width: 68, height: 12 }} />
                </td>
                <td>
                  <div className="cg-tasks-skeleton" style={{ width: 68, height: 12 }} />
                </td>
                <td>
                  <div className="cg-tasks-cell-stack" style={{ gap: 4 }}>
                    <div className="cg-tasks-skeleton" style={{ width: 32, height: 10 }} />
                    <div
                      className="cg-tasks-skeleton"
                      style={{ width: 64, height: 6, borderRadius: 999 }}
                    />
                  </div>
                </td>
                <td>
                  <div style={{ display: "inline-flex", gap: 5 }}>
                    <div className="cg-tasks-skeleton" style={{ width: 52, height: 28 }} />
                    <div className="cg-tasks-skeleton" style={{ width: 50, height: 28 }} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cg-tasks-mobile-cards">
        {Array.from({ length: Math.min(rows, 3) }).map((_, i) => (
          <div className="cg-tasks-mobile-card" key={i}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div className="cg-tasks-skeleton" style={{ width: 82, height: 20 }} />
              <div
                className="cg-tasks-skeleton"
                style={{ width: 74, height: 22, borderRadius: 999 }}
              />
            </div>
            <div className="cg-tasks-skeleton" style={{ width: "80%", height: 15 }} />
            <div className="cg-tasks-skeleton" style={{ width: "100%", height: 64 }} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div className="cg-tasks-skeleton" style={{ width: 110, height: 22 }} />
              <div className="cg-tasks-skeleton" style={{ width: 92, height: 30 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TasksHistorySkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div style={{ display: "grid", gap: 10 }} aria-busy="true" aria-label="Loading task history">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            padding: "10px 0",
            borderBottom: "1px solid #f1f5f9",
          }}
        >
          <div style={{ display: "grid", gap: 5, flex: 1 }}>
            <div className="cg-tasks-skeleton" style={{ width: "58%", height: 13 }} />
            <div className="cg-tasks-skeleton" style={{ width: "38%", height: 10 }} />
          </div>
          <div className="cg-tasks-skeleton" style={{ width: 64, height: 26 }} />
        </div>
      ))}
    </div>
  );
}

export function TasksAsideSkeleton() {
  return (
    <aside className="cg-tasks-aside" aria-label="Loading task operational panels" aria-busy="true">
      {/* Tasks by Status */}
      <section className="cg-tasks-card cg-tasks-panel-card">
        <div className="cg-tasks-skeleton" style={{ width: 120, height: 15 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            className="cg-tasks-skeleton"
            style={{ width: 96, height: 96, borderRadius: "50%", flexShrink: 0 }}
          />
          <div style={{ flex: 1, display: "grid", gap: 7 }}>
            <div className="cg-tasks-skeleton" style={{ width: "86%", height: 11 }} />
            <div className="cg-tasks-skeleton" style={{ width: "74%", height: 11 }} />
            <div className="cg-tasks-skeleton" style={{ width: "80%", height: 11 }} />
          </div>
        </div>
      </section>

      {/* Tasks by Priority */}
      <section className="cg-tasks-card cg-tasks-panel-card">
        <div className="cg-tasks-skeleton" style={{ width: 126, height: 15 }} />
        <div style={{ display: "grid", gap: 11 }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} style={{ display: "grid", gap: 5 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <div className="cg-tasks-skeleton" style={{ width: 60, height: 11 }} />
                <div className="cg-tasks-skeleton" style={{ width: 42, height: 11 }} />
              </div>
              <div
                className="cg-tasks-skeleton"
                style={{ width: "100%", height: 7, borderRadius: 999 }}
              />
            </div>
          ))}
        </div>
      </section>

      {/* Overdue Tasks */}
      <section className="cg-tasks-card cg-tasks-panel-card">
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <div className="cg-tasks-skeleton" style={{ width: 110, height: 15 }} />
          <div className="cg-tasks-skeleton" style={{ width: 48, height: 13 }} />
        </div>
        <div className="cg-tasks-skeleton" style={{ width: "100%", height: 48 }} />
      </section>

      {/* Quick Actions */}
      <section className="cg-tasks-card cg-tasks-panel-card">
        <div className="cg-tasks-skeleton" style={{ width: 105, height: 15 }} />
        <div className="cg-tasks-quick-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="cg-tasks-skeleton"
              style={{ width: "100%", height: 84, borderRadius: 11 }}
            />
          ))}
        </div>
      </section>

      {/* Approval Workflow */}
      <section className="cg-tasks-card cg-tasks-panel-card">
        <div className="cg-tasks-skeleton" style={{ width: 132, height: 15 }} />
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} style={{ display: "grid", placeItems: "center", gap: 6, flex: 1 }}>
              <div
                className="cg-tasks-skeleton"
                style={{ width: 34, height: 34, borderRadius: "50%" }}
              />
              <div className="cg-tasks-skeleton" style={{ width: "80%", height: 10 }} />
            </div>
          ))}
        </div>
      </section>
    </aside>
  );
}

export function TaskDetailSkeleton() {
  return (
    <section
      className="cg-tasks-detail-page"
      aria-label="Loading task details"
      aria-busy="true"
    >
      <div className="cg-tasks-detail-topbar">
        <div style={{ display: "grid", gap: 6 }}>
          <div className="cg-tasks-skeleton" style={{ width: 160, height: 12 }} />
          <div className="cg-tasks-skeleton" style={{ width: 190, height: 22 }} />
        </div>
        <div className="cg-tasks-skeleton" style={{ width: 128, height: 36, borderRadius: 8 }} />
      </div>

      <div className="cg-tasks-card" style={{ padding: 20, display: "grid", gap: 10 }}>
        <div className="cg-tasks-skeleton" style={{ width: 92, height: 20 }} />
        <div className="cg-tasks-skeleton" style={{ width: "62%", height: 24 }} />
        <div style={{ display: "flex", gap: 8 }}>
          <div className="cg-tasks-skeleton" style={{ width: 96, height: 24, borderRadius: 999 }} />
          <div className="cg-tasks-skeleton" style={{ width: 110, height: 24, borderRadius: 999 }} />
        </div>
      </div>

      <div className="cg-tasks-detail-grid">
        <div className="cg-tasks-card" style={{ padding: 18, display: "grid", gap: 12 }}>
          <div className="cg-tasks-skeleton" style={{ width: 140, height: 16 }} />
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between" }}>
              <div className="cg-tasks-skeleton" style={{ width: "30%", height: 13 }} />
              <div className="cg-tasks-skeleton" style={{ width: "44%", height: 13 }} />
            </div>
          ))}
        </div>
        <div className="cg-tasks-card" style={{ padding: 18, display: "grid", gap: 12 }}>
          <div className="cg-tasks-skeleton" style={{ width: 150, height: 16 }} />
          <div className="cg-tasks-skeleton" style={{ width: 72, height: 32 }} />
          <div className="cg-tasks-skeleton" style={{ width: "100%", height: 8, borderRadius: 999 }} />
          <div style={{ display: "flex", gap: 8 }}>
            <div className="cg-tasks-skeleton" style={{ width: 105, height: 36 }} />
            <div className="cg-tasks-skeleton" style={{ width: 130, height: 36 }} />
          </div>
        </div>
      </div>
    </section>
  );
}
