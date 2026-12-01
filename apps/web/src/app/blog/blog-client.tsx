"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Calendar, Clock, Search, SlidersHorizontal } from "lucide-react";
import type { CmsArticleSummary } from "../../features/cms-public-content/cms-public-source";
import styles from "./blog.module.css";

const BASE_CATEGORIES = [
  "All",
  "Education",
  "Health",
  "Community",
  "Success Stories",
  "Volunteer Stories",
  "Environment",
];

function formatDate(iso: string) {
  const d = new Date(iso + "T00:00:00Z");
  if (!Number.isFinite(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function BlogDirectoryClient({
  posts,
  initialCategory,
  nextCursor,
  hasCursor,
  available,
}: {
  posts: CmsArticleSummary[];
  initialCategory: string;
  nextCursor: string | null;
  hasCursor: boolean;
  available: boolean;
}) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(initialCategory || "All");
  const [showAllCats, setShowAllCats] = useState(true);

  const categories = useMemo(() => {
    const set = new Set<string>(BASE_CATEGORIES);
    for (const p of posts) {
      if (p.category?.trim()) set.add(p.category.trim());
    }
    return Array.from(set);
  }, [posts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      const catOk =
        selectedCategory === "All" ||
        p.category.trim().toLowerCase() === selectedCategory.toLowerCase();
      if (!catOk) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [posts, search, selectedCategory]);

  return (
    <div className={styles.root}>
      <div className={styles.inner}>
        <nav className={styles.breadcrumb} aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">›</span>
          <Link href="/gallery">Media &amp; Resources</Link>
          <span aria-hidden="true">›</span>
          <span className={styles.breadcrumbCurrent} aria-current="page">Blog</span>
        </nav>

        <h1 className={styles.title}>Blog</h1>
        <p className={styles.subtitle}>Stories, insights and updates from CareGanga Foundation.</p>

        <div className={styles.searchRow}>
          <div className={styles.searchBox}>
            <input
              type="search"
              className={styles.searchInput}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search blog..."
              aria-label="Search blog"
            />
            <button type="button" className={styles.searchBtn} aria-label="Search">
              <Search size={16} />
            </button>
          </div>
          <button
            type="button"
            className={styles.filterBtn}
            onClick={() => setShowAllCats((v) => !v)}
          >
            <SlidersHorizontal size={15} /> Filter
          </button>
        </div>

        {showAllCats && (
          <div className={styles.catRow} role="group" aria-label="Blog categories">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`${styles.catPill} ${selectedCategory === cat ? styles.catPillActive : ""}`}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {!available ? (
          <div className={styles.emptyCard} role="alert">
            Articles cannot be verified right now. Try again later.
          </div>
        ) : filtered.length === 0 ? (
          <div className={styles.emptyCard} role="status">
            <strong>No articles published yet</strong>
            <p style={{ margin: "6px 0 0" }}>
              {selectedCategory !== "All" || search
                ? "Try another category or search term."
                : "Current approved Foundation articles will appear here."}
            </p>
          </div>
        ) : (
          <div className={styles.grid}>
            {filtered.map((post) => (
              <article className={styles.card} key={post.slug}>
                <div className={styles.thumbWrap}>
                  {post.coverSrc ? (
                    <img src={post.coverSrc} alt={post.title} loading="lazy" />
                  ) : (
                    <BookOpen size={30} />
                  )}
                </div>
                <div className={styles.cardBody}>
                  <span className={styles.catBadge}>{post.category || "General"}</span>
                  <h2 className={styles.cardTitle}>{post.title}</h2>
                  <div className={styles.metaRow}>
                    <span className={styles.metaItem}>
                      <Calendar size={13} /> {formatDate(post.asOfDate)}
                    </span>
                    <span className={styles.metaItem}>
                      <Clock size={13} /> 5 min read
                    </span>
                  </div>
                  <Link href={post.path} className={styles.readMore}>
                    Read More <ArrowRight size={14} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}

        {(hasCursor || nextCursor) && (
          <div className={styles.pagination}>
            {hasCursor && (
              <Link href="/blog" className={styles.pageBtn} aria-label="First page">
                ‹
              </Link>
            )}
            <span className={`${styles.pageBtn} ${styles.pageBtnActive}`}>1</span>
            {nextCursor && (
              <Link
                href={`/blog?cursor=${encodeURIComponent(nextCursor)}`}
                className={styles.pageBtn}
                aria-label="Next page"
              >
                ›
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
