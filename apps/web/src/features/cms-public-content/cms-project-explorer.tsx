"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Calendar,
  CalendarClock,
  FolderKanban,
  GraduationCap,
  HandHeart,
  Heart,
  HeartPulse,
  Home,
  Layers,
  LayoutGrid,
  MapPin,
  Search,
  Sprout,
  X,
} from "lucide-react";

export type ExplorerProject = {
  slug: string;
  title: string;
  category: string;
  summary: string;
  area: string;
  launch: string | null;
  status: "ACTIVE" | "PLANNED";
  coverSrc: string | null;
};

function categoryIcon(name: string) {
  const key = name.trim().toLowerCase();
  if (key === "all projects") return LayoutGrid;
  if (key.includes("education")) return GraduationCap;
  if (key.includes("health")) return HeartPulse;
  if (key.includes("livelihood")) return Briefcase;
  if (key.includes("social")) return HandHeart;
  if (key.includes("community")) return Home;
  return FolderKanban;
}

export function CmsProjectExplorer({
  slug,
  pageTitle,
  pageIntro,
  teaserHeading,
  projects,
  initialCategory,
  joinHref,
  donateHref,
  isDonatePublished,
}: {
  slug: "our-work" | "upcoming-projects";
  pageTitle: string;
  pageIntro?: string;
  teaserHeading: string;
  heroImageSrc?: string | null;
  heroImageAlt?: string;
  projects: ExplorerProject[];
  initialCategory?: string;
  joinHref?: string;
  donateHref?: string;
  isDonatePublished?: boolean;
}) {
  const dynamicCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = ["All Projects"];
    for (const p of projects) {
      const cat = p.category.trim();
      if (cat && !seen.has(cat.toLowerCase())) {
        seen.add(cat.toLowerCase());
        list.push(cat);
      }
    }
    return list;
  }, [projects]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set("All Projects", projects.length);
    for (const p of projects) {
      const key = p.category.trim().toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [projects]);

  const resolveCategory = (raw?: string) => {
    if (!raw || !raw.trim()) return "All Projects";
    const norm = raw.trim().toLowerCase();
    return dynamicCategories.find((c) => c.toLowerCase() === norm) ?? "All Projects";
  };

  const [selectedCategory, setSelectedCategory] = useState<string>(() =>
    resolveCategory(initialCategory)
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [activeProject, setActiveProject] = useState<ExplorerProject | null>(null);

  useEffect(() => {
    setSelectedCategory(resolveCategory(initialCategory));
  }, [initialCategory, dynamicCategories]);

  useEffect(() => {
    if (!activeProject) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveProject(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [activeProject]);

  const handleSelectCategory = (cat: string) => {
    setSelectedCategory(cat);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (cat === "All Projects") {
        url.searchParams.delete("category");
      } else {
        url.searchParams.set("category", cat);
      }
      window.history.replaceState({}, "", url.pathname + url.search);
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      const catOk =
        selectedCategory === "All Projects" ||
        p.category.trim().toLowerCase() === selectedCategory.toLowerCase();
      if (!catOk) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.area.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q)
      );
    });
  }, [projects, selectedCategory, searchQuery]);

  const activeCount = useMemo(
    () => projects.filter((p) => p.status === "ACTIVE").length,
    [projects]
  );
  const plannedCount = useMemo(
    () => projects.filter((p) => p.status === "PLANNED").length,
    [projects]
  );
  const uniqueAreasCount = useMemo(
    () => new Set(projects.map((p) => p.area.trim().toLowerCase()).filter(Boolean)).size,
    [projects]
  );

  const headingWords = pageTitle.trim().split(/\s+/);
  const titleLead = headingWords.length > 1 ? headingWords.slice(0, -1).join(" ") : pageTitle;
  const titleAccent = headingWords.length > 1 ? headingWords[headingWords.length - 1] : "";

  const sectionHeading =
    selectedCategory === "All Projects"
      ? teaserHeading || (slug === "upcoming-projects" ? "Planned Projects" : "Our Projects")
      : selectedCategory;

  const supportHref = donateHref || "/contact";
  const supportLabel = isDonatePublished ? "Support" : "Enquire";

  if (slug === "upcoming-projects") {
    return (
      <div style={{ background: "#FAF7EE", minHeight: "100vh", paddingBottom: 64 }}>
        <section style={{ position: "relative", width: "100%", height: "clamp(240px,34vw,390px)", overflow: "hidden", background: "#0F2942" }}>
          <img
            src="/images/upcoming-projects-hero.webp"
            alt="CareGanga Upcoming Projects"
            style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center", display: "block" }}
          />
          <svg
            viewBox="0 0 1440 84"
            preserveAspectRatio="none"
            aria-hidden="true"
            style={{ position: "absolute", left: 0, right: 0, bottom: -1, width: "100%", height: "clamp(38px,6vw,74px)", display: "block" }}
          >
            <path d="M0,30 Q720,92 1440,30 L1440,84 L0,84 Z" fill="#FAF7EE" />
          </svg>
        </section>

        <section style={{ padding: "18px 20px 36px", textAlign: "center" }}>
          <div style={{ maxWidth: 820, margin: "0 auto" }}>
            <h1 style={{ fontSize: "clamp(30px,4.5vw,46px)", fontWeight: 800, color: "#0F2942", margin: 0, fontFamily: 'Georgia,"Times New Roman",serif' }}>
              {pageTitle || "Upcoming Projects"}
            </h1>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, margin: "12px auto 14px" }}>
              <span style={{ width: 56, height: 1, background: "#D4A843" }} />
              <Sprout size={18} color="#16A34A" />
              <span style={{ width: 56, height: 1, background: "#D4A843" }} />
            </div>
            <p style={{ fontSize: 15, color: "#475569", margin: 0, lineHeight: 1.6 }}>
              {pageIntro || "Planned humanitarian, environmental and community welfare initiatives by CareGanga Foundation for the coming months."}
            </p>
          </div>
        </section>

        <section style={{ maxWidth: 1120, margin: "0 auto", padding: "0 20px", display: "flex", flexDirection: "column", gap: 20 }}>
          {projects.length === 0 ? (
            <div style={{ background: "#fff", borderRadius: 16, padding: 48, textAlign: "center", border: "1px solid #E2E8F0" }}>
              <p style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0F2942" }}>No upcoming projects published yet.</p>
            </div>
          ) : (
            projects.map((p) => (
              <article
                key={p.slug}
                style={{
                  background: "#fff",
                  borderRadius: 20,
                  border: "1px solid #E2E8F0",
                  boxShadow: "0 8px 28px rgba(15,23,42,0.06)",
                  padding: 20,
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                  gap: 24,
                  alignItems: "center",
                }}
              >
                <div style={{ borderRadius: 14, overflow: "hidden", background: "#F1F5F9", aspectRatio: "16 / 10", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {p.coverSrc ? (
                    <img src={p.coverSrc} alt={p.title} onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <FolderKanban size={36} color="#94A3B8" />
                  )}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 11, fontWeight: 800, padding: "4px 10px", borderRadius: 999, background: "#ECFDF5", color: "#15803D", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <CalendarClock size={12} /> {p.status}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 999, background: "#FDF2F8", color: "#9D174D", textTransform: "uppercase" }}>
                        {p.category}
                      </span>
                    </div>
                    <span style={{ fontSize: 12.5, color: "#64748B", display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <MapPin size={13} /> {p.area}
                    </span>
                  </div>

                  <h2 style={{ margin: 0, fontSize: "clamp(20px, 2.2vw, 25px)", fontWeight: 800, color: "#B91C1C", lineHeight: 1.25 }}>{p.title}</h2>
                  <p style={{ margin: 0, fontSize: 14, color: "#475569", lineHeight: 1.65 }}>{p.summary}</p>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 14, flexWrap: "wrap", paddingTop: 12, borderTop: "1px solid #F1F5F9" }}>
                    <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Calendar size={16} color="#16A34A" />
                        <div>
                          <div style={{ fontSize: 11, color: "#64748B" }}>Launch date</div>
                          <div style={{ fontSize: 13.5, fontWeight: 700, color: "#0F172A" }}>{p.launch || "To be announced"}</div>
                        </div>
                      </div>
                    </div>
                    <Link
                      href={supportHref}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 7,
                        padding: "10px 22px",
                        borderRadius: 999,
                        background: "linear-gradient(135deg, #F97316 0%, #EA580C 100%)",
                        color: "#fff",
                        fontSize: 13.5,
                        fontWeight: 700,
                        textDecoration: "none",
                        boxShadow: "0 4px 14px rgba(234,88,12,0.28)",
                      }}
                    >
                      <Heart size={14} /> Support Project
                    </Link>
                  </div>
                </div>
              </article>
            ))
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="cg-work-v2-root">
      {/* A. Deep Slate Hero Section */}
      <section className="cg-work-v2-hero" aria-label={pageTitle}>
        <div className="cg-work-v2-hero-inner">
          <span className="cg-work-v2-pill">
            <Sprout size={14} aria-hidden="true" />
            {"CMS GROUND INITIATIVES"}
          </span>
          <h1>
            {titleLead} {titleAccent && <span>{titleAccent}</span>}
          </h1>
          <p className="cg-work-v2-lead">
            {pageIntro ||
              "Explore approved CareGanga Foundation initiatives across education, healthcare, livelihood, and community welfare along the Ganga riverbanks."}
          </p>

          <div className="cg-work-v2-search-wrap">
            <Search size={18} aria-hidden="true" className="cg-work-v2-search-icon" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search initiatives by title, location, or category..."
              aria-label="Search projects"
            />
            {searchQuery && (
              <button
                type="button"
                className="cg-work-v2-search-clear"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        <svg
          className="cg-work-v2-wave"
          viewBox="0 0 1440 72"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0,24 Q720,86 1440,24 L1440,72 L0,72 Z" fill="#FAF7EE" />
        </svg>
      </section>

      {/* B. Floating Dynamic Stat Cards (100% derived from CMS projects) */}
      <section className="cg-work-v2-stats-wrap" aria-label="Published project summary">
        <div className="cg-work-v2-stats-grid">
          <article className="cg-work-v2-stat-card">
            <span className="cg-work-v2-stat-icon is-green" aria-hidden="true">
              <FolderKanban size={20} />
            </span>
            <div>
              <strong>{projects.length} Approved Initiatives</strong>
              <p>
                {activeCount} Active · {plannedCount} Planned in CMS
              </p>
            </div>
          </article>
          <article className="cg-work-v2-stat-card">
            <span className="cg-work-v2-stat-icon is-teal" aria-hidden="true">
              <Layers size={20} />
            </span>
            <div>
              <strong>{Math.max(0, dynamicCategories.length - 1)} Focus Categories</strong>
              <p>Dynamically grouped from published Foundation projects</p>
            </div>
          </article>
          <article className="cg-work-v2-stat-card">
            <span className="cg-work-v2-stat-icon is-amber" aria-hidden="true">
              <MapPin size={20} />
            </span>
            <div>
              <strong>{uniqueAreasCount} Regions Covered</strong>
              <p>Verified field locations across riverbank communities</p>
            </div>
          </article>
        </div>
      </section>

      {/* C. Sticky Horizontal Category Filter Bar */}
      <section className="cg-work-v2-filter-sticky" aria-label="Filter projects by category">
        <div className="cg-work-v2-filter-inner" role="tablist">
          {dynamicCategories.map((cat) => {
            const Icon = categoryIcon(cat);
            const isSelected = selectedCategory === cat;
            const count =
              cat === "All Projects"
                ? projects.length
                : categoryCounts.get(cat.toLowerCase()) ?? 0;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={isSelected ? "cg-work-v2-cat-pill is-active" : "cg-work-v2-cat-pill"}
                onClick={() => handleSelectCategory(cat)}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{cat}</span>
                <span className="cg-work-v2-cat-count">{count}</span>
              </button>
            );
          })}
          <Link
            href={"/upcoming-projects"}
            className="cg-work-v2-cat-pill is-cross"
          >
            <CalendarClock size={15} aria-hidden="true" />
            <span>{"Upcoming Projects"}</span>
          </Link>
        </div>
      </section>

      {/* D. Dynamic 3-Column Projects Grid */}
      <section id="cg-work-explorer" className="cg-work-v2-main">
        <div className="cg-work-v2-main-head">
          <div>
            <p className="cg-work-v2-main-eyebrow">VERIFIED PROJECTS</p>
            <h2>{sectionHeading}</h2>
          </div>
          <span className="cg-work-v2-result-pill">
            Showing {filtered.length} of {projects.length}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="cg-work-v2-empty" role="status">
            <FolderKanban size={32} aria-hidden="true" />
            <h3>
              {searchQuery
                ? `No projects matching "${searchQuery}"`
                : selectedCategory !== "All Projects"
                ? `No projects in "${selectedCategory}"`
                : "No projects to display yet"}
            </h3>
            <p>
              {searchQuery || selectedCategory !== "All Projects"
                ? "Try clearing your search or selecting another category."
                : "Published project updates will appear here once approved."}
            </p>
            {(searchQuery || selectedCategory !== "All Projects") && (
              <button
                type="button"
                className="cg-work-v2-btn-primary"
                onClick={() => {
                  setSearchQuery("");
                  handleSelectCategory("All Projects");
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="cg-work-v2-grid">
            {filtered.map((project) => (
              <article key={project.slug} className="cg-work-v2-card">
                <div className="cg-work-v2-card-media">
                  {project.coverSrc ? (
                    <img src={project.coverSrc} alt={project.title} loading="lazy" />
                  ) : (
                    <div className="cg-work-v2-card-placeholder" aria-hidden="true">
                      <Sprout size={34} />
                    </div>
                  )}
                  <span className="cg-work-v2-badge-cat">{project.category}</span>
                  <span
                    className={
                      project.status === "PLANNED"
                        ? "cg-work-v2-badge-status is-planned"
                        : "cg-work-v2-badge-status is-active"
                    }
                  >
                    <span className="cg-work-v2-pulse-dot" aria-hidden="true" />
                    {project.status === "PLANNED" ? "Upcoming" : "Active"}
                  </span>
                </div>

                <div className="cg-work-v2-card-body">
                  <p className="cg-work-v2-card-loc">
                    <MapPin size={14} aria-hidden="true" /> {project.area}
                  </p>
                  <h3>{project.title}</h3>
                  <p className="cg-work-v2-card-summary">{project.summary}</p>
                  <p className="cg-work-v2-card-time">
                    <Calendar size={13} aria-hidden="true" />{" "}
                    {project.launch ? `Planned start: ${project.launch}` : "Ongoing initiative"}
                  </p>

                  <div className="cg-work-v2-card-actions">
                    <button
                      type="button"
                      className="cg-work-v2-btn-outline"
                      onClick={() => setActiveProject(project)}
                    >
                      Read Story <ArrowRight size={14} aria-hidden="true" />
                    </button>
                    <Link href={supportHref} className="cg-work-v2-btn-orange">
                      <Heart size={14} aria-hidden="true" /> {supportLabel}
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Bottom Mission Strip */}
        <div className="cg-work-v2-mission-strip">
          <div>
            <h3>Be a Part of Our Mission</h3>
            <p>Collaborate, volunteer, or support approved community initiatives along the Ganga.</p>
          </div>
          <Link href={joinHref || "/contact"} className="cg-work-v2-btn-primary">
            Join Us <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* E. Accessible Project Detail Modal */}
      {activeProject && (
        <div
          className="cg-site-ngo-doc-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cg-work-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveProject(null);
          }}
        >
          <div className="cg-work-modal">
            <div className="cg-work-modal-header">
              <div className="cg-work-modal-badges">
                <span className="cg-work-v2-badge-cat is-static">{activeProject.category}</span>
                <span
                  className={
                    activeProject.status === "PLANNED"
                      ? "cg-work-v2-badge-status is-planned is-static"
                      : "cg-work-v2-badge-status is-active is-static"
                  }
                >
                  <span className="cg-work-v2-pulse-dot" aria-hidden="true" />
                  {activeProject.status === "PLANNED" ? "Upcoming" : "Active"}
                </span>
              </div>
              <button
                type="button"
                className="cg-site-ngo-doc-modal-x"
                aria-label="Close project details"
                onClick={() => setActiveProject(null)}
              >
                <X size={18} />
              </button>
            </div>
            {activeProject.coverSrc && (
              <div className="cg-work-modal-img-wrap">
                <img src={activeProject.coverSrc} alt={activeProject.title} />
              </div>
            )}
            <div className="cg-work-modal-body">
              <h3 id="cg-work-modal-title">{activeProject.title}</h3>
              <div className="cg-work-card-meta" style={{ marginBottom: "0.85rem" }}>
                <span>
                  <MapPin size={14} aria-hidden="true" /> {activeProject.area}
                </span>
                <span>
                  <Calendar size={14} aria-hidden="true" />{" "}
                  {activeProject.launch ? `Planned start: ${activeProject.launch}` : "Ongoing"}
                </span>
              </div>
              <p>{activeProject.summary}</p>
            </div>
            <div className="cg-work-modal-footer">
              <Link href={supportHref} className="cg-work-v2-btn-orange">
                <Heart size={15} aria-hidden="true" /> {isDonatePublished ? "Donate Now" : "Support or Enquire"}
              </Link>
              <button
                type="button"
                className="cg-work-v2-btn-outline"
                onClick={() => setActiveProject(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
