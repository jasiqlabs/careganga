import type { Metadata } from "next";
import { HealthcarePublicChrome } from "../../shared/healthcare-public-chrome";
import { publishedCmsArticles } from "../../features/cms-public-content/cms-public-source";
import { BlogDirectoryClient } from "./blog-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Blog | CareGanga Foundation",
  robots: { index: false, follow: true },
};

type Query = { searchParams: Promise<{ category?: string; cursor?: string }> };

export default async function FoundationArticles({ searchParams }: Query) {
  const { category = "", cursor = "" } = await searchParams;
  const safeCategory =
    typeof category === "string" && category.length <= 80 && /^[\p{L}0-9 &-]*$/u.test(category)
      ? category.trim()
      : "";
  const safeCursor =
    typeof cursor === "string" && /^[a-z0-9][a-z0-9-]{0,69}$/.test(cursor) ? cursor : "";
  const content = await publishedCmsArticles("", safeCursor);

  return (
    <HealthcarePublicChrome>
      <main id="main-content">
        <BlogDirectoryClient
          posts={content.posts}
          initialCategory={safeCategory}
          nextCursor={content.nextCursor}
          hasCursor={Boolean(safeCursor)}
          available={content.available}
        />
      </main>
    </HealthcarePublicChrome>
  );
}
