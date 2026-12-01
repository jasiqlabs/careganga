"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Calendar, Search, X } from "lucide-react";
import type { CmsArticleSummary } from "../../features/cms-public-content/cms-public-source";

export function EventsBoardClient({
  posts,
  available,
  cursor,
  nextCursor,
}: {
  posts: CmsArticleSummary[];
  available: boolean;
  cursor: string;
  nextCursor: string | null;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [activeEvent, setActiveEvent] = useState<CmsArticleSummary | null>(null);

  useEffect(() => {
    if (!activeEvent) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveEvent(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [activeEvent]);

  const categories = useMemo(
    () =>
      Array.from(new Set(posts.map((p) => p.category).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [posts]
  );

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter(
      (ev) =>
        (category === "All" || ev.category === category) &&
        (!q ||
          ev.title.toLowerCase().includes(q) ||
          ev.excerpt.toLowerCase().includes(q) ||
          ev.category.toLowerCase().includes(q))
    );
  }, [posts, category, search]);

  return (
    <main id="main-content" className="cg-site-content cg-site-notices">
      <div className="cg-site-notice-hero">
        <span className="cg-site-notice-pill">
          <Calendar size={13} /> CareGanga Foundation Public Events
        </span>
        <h1>Foundation Events</h1>
        <p>
          Explore current independently approved Foundation events, medical camps, and community
          drives. Open an event for its current schedule and details.
        </p>
      </div>

      <div className="cg-site-notice-discovery">
        <div className="cg-site-notice-search-row">
          <div className="cg-site-notice-search-wrap">
            <Search size={16} className="cg-site-notice-search-icon" aria-hidden="true" />
            <input
              type="search"
              value={search}
              maxLength={80}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events by keyword..."
              aria-label="Search events by keyword"
            />
          </div>
        </div>
        <div className="cg-site-notice-chips" role="group" aria-label="Event categories">
          <button
            type="button"
            className={category === "All" ? "is-active" : ""}
            onClick={() => setCategory("All")}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={category === cat ? "is-active" : ""}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {!available ? (
        <p role="alert" className="cg-site-gallery-empty">
          Current event information cannot be verified. Please try again.
        </p>
      ) : matches.length === 0 ? (
        <div className="cg-site-empty" role="status">
          <strong>{cursor ? "No more approved events" : "No events published yet"}</strong>
          <p>
            {search || category !== "All"
              ? "Try another keyword or clear your category filter."
              : "Current independently approved events will appear here."}
          </p>
        </div>
      ) : (
        <div className="cg-site-notice-list">
          {matches.map((event) => (
            <article key={event.slug} className="cg-site-notice-card">
              <div className="cg-site-notice-meta">
                <span className="cg-site-notice-badge-priority">APPROVED EVENT</span>
                <span className="cg-site-notice-badge-cat">{event.category.toUpperCase()}</span>
              </div>
              <h2>{event.title}</h2>
              <p className="cg-site-notice-excerpt">{event.excerpt}</p>
              <div className="cg-site-notice-card-footer">
                <time dateTime={event.asOfDate}>
                  <Calendar size={13} aria-hidden="true" /> {event.asOfDate}
                </time>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "12px" }}>
                  <button
                    type="button"
                    className="cg-site-notice-link"
                    style={{ background: "transparent", border: 0, cursor: "pointer", padding: 0 }}
                    onClick={() => setActiveEvent(event)}
                  >
                    Quick view
                  </button>
                  <Link href={event.path} className="cg-site-notice-link">
                    View more <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "center", gap: "12px", marginTop: "18px" }}>
        {cursor && (
          <Link href="/events" className="cg-site-notice-link">
            Return to first page
          </Link>
        )}
        {available && nextCursor && (
          <Link
            href={`/events?cursor=${encodeURIComponent(nextCursor)}`}
            className="cg-site-notice-link"
          >
            View more events <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>

      {activeEvent && (
        <div
          className="cg-site-notice-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveEvent(null);
          }}
        >
          <div className="cg-site-notice-modal">
            <div className="cg-site-notice-modal-head">
              <div className="cg-site-notice-meta">
                <span className="cg-site-notice-badge-priority">APPROVED EVENT</span>
                <span className="cg-site-notice-badge-cat">
                  {activeEvent.category.toUpperCase()}
                </span>
              </div>
              <button
                type="button"
                className="cg-site-notice-modal-close"
                aria-label="Close event preview"
                onClick={() => setActiveEvent(null)}
              >
                <X size={18} />
              </button>
            </div>
            <h2 id="event-modal-title">{activeEvent.title}</h2>
            <p className="cg-site-notice-modal-date">
              <Calendar size={13} aria-hidden="true" /> Published on {activeEvent.asOfDate}
            </p>
            <p className="cg-site-notice-modal-body">{activeEvent.excerpt}</p>
            <div style={{ marginTop: "18px" }}>
              <Link href={activeEvent.path} className="cg-site-notice-link">
                View full event schedule &amp; details <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
