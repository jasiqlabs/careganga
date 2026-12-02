export default function HealthNetworkLoading() {
  return (
    <div className="role-workspace" aria-busy="true" aria-label="Loading healthcare workspace">
      <div className="cg-hstats-grid" aria-hidden="true">
        <div className="cg-hstat-card cg-hstat-card--green" style={{ opacity: 0.6 }}>
          <div className="cg-hstat-icon cg-hstat-icon--green">…</div>
          <div className="cg-hstat-meta">
            <span className="cg-hstat-label">Loading…</span>
            <strong className="cg-hstat-value">—</strong>
          </div>
        </div>
        <div className="cg-hstat-card cg-hstat-card--blue" style={{ opacity: 0.6 }}>
          <div className="cg-hstat-icon cg-hstat-icon--blue">…</div>
          <div className="cg-hstat-meta">
            <span className="cg-hstat-label">Loading…</span>
            <strong className="cg-hstat-value">—</strong>
          </div>
        </div>
        <div className="cg-hstat-card cg-hstat-card--amber" style={{ opacity: 0.6 }}>
          <div className="cg-hstat-icon cg-hstat-icon--amber">…</div>
          <div className="cg-hstat-meta">
            <span className="cg-hstat-label">Loading…</span>
            <strong className="cg-hstat-value">—</strong>
          </div>
        </div>
        <div className="cg-hstat-card cg-hstat-card--purple" style={{ opacity: 0.6 }}>
          <div className="cg-hstat-icon cg-hstat-icon--purple">…</div>
          <div className="cg-hstat-meta">
            <span className="cg-hstat-label">Loading…</span>
            <strong className="cg-hstat-value">—</strong>
          </div>
        </div>
      </div>
      <div className="cg-hcard" style={{ minHeight: 160 }}>
        <div className="cg-hcard-header">
          <h2>Loading healthcare records…</h2>
        </div>
        <div className="cg-hcard-body">
          <p className="cg-module-loading" role="status">
            Fetching verified healthcare data…
          </p>
        </div>
      </div>
    </div>
  );
}
