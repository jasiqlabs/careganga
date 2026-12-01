import type { Metadata } from "next";
import { HealthcarePublicChrome } from "../../../shared/healthcare-public-chrome";
import { AboutCtaBanner } from "../../../features/cms-public-content/cms-about-page";
import {
  publishedCmsNavigation,
  publishedCmsPage,
  selectPublicIntro,
} from "../../../features/cms-public-content/cms-public-source";
import { TeamDirectoryClient, type PublicTeamPerson } from "./team-directory-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Leadership Directory | CareGanga Foundation",
  robots: { index: false, follow: true },
};

export default async function TeamPage() {
  const [aboutRes, homeRes, navigation] = await Promise.all([
    publishedCmsPage("about"),
    publishedCmsPage("home"),
    publishedCmsNavigation(),
  ]);
  const results = [aboutRes, homeRes];
  const intro = selectPublicIntro(aboutRes, "TEAM");
  const people: PublicTeamPerson[] = [];
  for (const result of results) {
    if (result.state === "PUBLISHED") {
      for (const section of result.page.sections) {
        if (section.kind === "TEAM" && Array.isArray(section.fields.members)) {
          for (const p of section.fields.members) {
            if (
              !p ||
              p.consentConfirmed !== true ||
              typeof p.name !== "string" ||
              typeof p.designation !== "string" ||
              !p.name.trim() ||
              !p.designation.trim()
            ) {
              continue;
            }
            const person: PublicTeamPerson = {
              name: p.name.trim(),
              designation: p.designation.trim(),
            };
            if (!people.some((x) => x.name === person.name && x.designation === person.designation)) {
              people.push(person);
            }
          }
        }
      }
    }
  }

  const incomplete = results.some((r) => r.state === "UNAVAILABLE");
  const aboutAssets = aboutRes.state === "PUBLISHED" ? aboutRes.page.assets ?? [] : [];
  const heroAsset =
    aboutAssets.find((a) => a.role === "HERO" && a.order === 1) ||
    aboutAssets.find((a) => a.role === "ABOUT" && a.order === 71) ||
    aboutAssets.find((a) => a.role === "TEAM") ||
    aboutAssets.find((a) => a.role === "ABOUT") ||
    aboutAssets.find((a) => a.role === "HERO");
  const aboutCta =
    aboutRes.state === "PUBLISHED"
      ? aboutRes.page.sections.find((s) => s.kind === "CTA")
      : undefined;

  return (
    <HealthcarePublicChrome>
      <main id="main-content">
        <TeamDirectoryClient
          people={people}
          heroSrc={heroAsset?.src}
          heroAlt={heroAsset?.altText}
          subtitle={intro?.eyebrow ? `${intro.eyebrow} — Find your team by location and designation` : undefined}
          togetherBody={intro?.body || undefined}
          incomplete={incomplete}
        />
        <AboutCtaBanner cta={aboutCta} navigation={navigation} />
      </main>
    </HealthcarePublicChrome>
  );
}
