import type { Metadata } from "next";
import { HealthcarePublicChrome } from "../../shared/healthcare-public-chrome";
import { publishedCmsArticles } from "../../features/cms-public-content/cms-public-source";
import { EventsBoardClient } from "./events-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Foundation Events | CareGanga",
  robots: { index: false, follow: true },
};

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const raw = (await searchParams).cursor;
  const cursor = typeof raw === "string" && /^[a-z0-9][a-z0-9-]{0,69}$/.test(raw) ? raw : "";
  const feed = await publishedCmsArticles("", cursor, true);

  return (
    <HealthcarePublicChrome>
      <EventsBoardClient
        posts={feed.posts}
        available={feed.available}
        cursor={cursor}
        nextCursor={feed.nextCursor}
      />
    </HealthcarePublicChrome>
  );
}
