import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { ArrowRight, ExternalLink, Plus } from "lucide-react";
import { SHOTS } from "@/components/decors/page/shots";
import { Headline } from "@/components/pro-landing/headline";
import { InView } from "@/components/pro-landing/in-view";
import { FaqJsonLd, FaqList } from "@/components/site/faq-list";
import { GuideBody } from "@/components/site/guide-body";
import { JsonLd } from "@/components/site/json-ld";
import { RichText } from "@/components/site/rich-text";
import { SiteAssistantBubble } from "@/components/site/site-assistant-bubble";
import { Book } from "@/components/site-decors/guides/book";
import { GuideToc } from "@/components/site-decors/guides/guide-toc";
import { Library } from "@/components/site-decors/guides/library";
import { PageClosing } from "@/components/site-decors/page-closing";
import { NIGHT_TERRACE } from "@/components/site-decors/terrace";
import { SunnyWall } from "@/components/site-decors/wall/sunny-wall";
import { WallHero } from "@/components/site-decors/wall/wall-hero";
import { StatusBadge } from "@/components/ui";
import type { Guide } from "@/content/guides";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { findGuide, readingMinutes, tableOfContents, visibleGuides } from "@/lib/site/guides";
import { guideShareImage, shareImage } from "@/lib/site/images";
import { absoluteUrl } from "@/lib/site/seo";
import { ORGANIZATION_ID, breadcrumbJsonLd } from "@/lib/site/structured-data";
import { frenchSpacing } from "@/lib/site/typography";
import "@/components/site-decors/guides/guide-article.css";

const t = fr.guides;

// Seuls les guides connus au build existent (brouillons compris hors production).
export const dynamicParams = false;

export function generateStaticParams() {
  return visibleGuides().map((g) => ({ slug: g.slug }));
}

const dayFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
const formatDay = (iso: string) => dayFormat.format(new Date(`${iso}T00:00:00Z`));

/** Place du guide dans la bibliothèque : sa reliure garde la même toile d'une page à l'autre. */
const rankOf = (guide: Guide) =>
  [...visibleGuides()]
    .sort((a, b) => Number(a.audience === "artisans") - Number(b.audience === "artisans"))
    .indexOf(guide);

/** Image de partage : recadrée dans la couverture du guide, sinon celle de MENAO. */
const guideImage = (guide: Guide) =>
  guide.cover ? guideShareImage(guide.slug, guide.cover.alt) : shareImage();

export async function generateMetadata({ params }: PageProps<"/guides/[slug]">): Promise<Metadata> {
  const guide = findGuide((await params).slug);
  if (!guide) return {};
  const title = `${guide.metaTitle} — MENAO`;
  const path = `/guides/${guide.slug}`;
  return {
    title,
    description: guide.description,
    alternates: { canonical: path },
    // Brouillon : jamais indexé, même sur un déploiement de prévisualisation.
    ...(guide.draft ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      title,
      description: guide.description,
      url: path,
      type: "article",
      locale: "fr_FR",
      siteName: "MENAO",
      publishedTime: guide.publishedAt,
      modifiedTime: guide.updatedAt,
      images: [guideImage(guide)],
    },
    twitter: { card: "summary_large_image", images: [guideImage(guide).url] },
  };
}

function articleJsonLd(guide: Guide) {
  const url = absoluteUrl(`/guides/${guide.slug}`);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        headline: guide.title,
        description: guide.description,
        url,
        mainEntityOfPage: url,
        image: absoluteUrl(guideImage(guide).url),
        datePublished: guide.publishedAt,
        dateModified: guide.updatedAt,
        inLanguage: "fr-FR",
        isAccessibleForFree: true,
        author: {
          "@type": "Organization",
          "@id": ORGANIZATION_ID,
          name: fr.meta.name,
          url: absoluteUrl("/"),
        },
        publisher: { "@id": ORGANIZATION_ID },
        citation: guide.sources.map((s) => ({
          "@type": "CreativeWork",
          name: s.label,
          url: s.url,
        })),
      },
      breadcrumbJsonLd([
        { name: fr.seo.breadcrumbHome, path: "/" },
        { name: t.breadcrumb, path: "/guides" },
        { name: guide.title, path: `/guides/${guide.slug}` },
      ]),
    ],
  };
}

/** Coche de « L'essentiel », tracée à l'arrivée à l'écran. */
function Tick({ rank }: { rank: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="mt-0.5 size-5 shrink-0 stroke-primary lg:size-6"
    >
      <path
        d="M4 12.5l5.2 5.2L20 6.8"
        pathLength={1}
        className="pl-draw"
        style={{ "--d": 180 + rank * 170, "--t": "0.45s" } as CSSProperties}
      />
    </svg>
  );
}

/**
 * Guide (ADR 0135) : l'essentiel en tête, sommaire, corps, questions fréquentes et sources
 * officielles. Données structurées Article, FAQPage et fil d'Ariane, sauf pour un brouillon.
 */
export default async function GuidePage({ params }: PageProps<"/guides/[slug]">) {
  const guide = findGuide((await params).slug);
  if (!guide) notFound();
  const toc = tableOfContents(guide);
  const others = visibleGuides()
    .filter((g) => g.slug !== guide.slug)
    .sort((a, b) => Number(b.audience === guide.audience) - Number(a.audience === guide.audience))
    .slice(0, 3);
  const pro = guide.audience === "artisans";
  // Liens du guide, sans ceux déjà sur l'étagère.
  const links = guide.related.filter(
    ({ href }) => !others.some((g) => href === `/guides/${g.slug}`),
  );

  return (
    <main className="sd-main">
      {!guide.draft && <JsonLd data={articleJsonLd(guide)} />}

      <WallHero
        id="guide-title"
        eyebrow={t.audienceTag[guide.audience]}
        title={guide.title}
        subtitle={guide.description}
        breadcrumbs={[
          { label: fr.seo.breadcrumbHome, href: "/" },
          { label: t.breadcrumb, href: "/guides" },
          { label: guide.title },
        ]}
        aside={
          <span aria-hidden="true" className="ga-book bk-open">
            <Book guide={guide} rank={rankOf(guide)} heading="span" priority />
          </span>
        }
      >
        <p className="ga-byline">
          <span>{t.byline}</span>
          <span aria-hidden="true" className="max-sm:hidden">
            ·
          </span>
          <span className="whitespace-nowrap">
            <time dateTime={guide.updatedAt}>{t.updated(formatDay(guide.updatedAt))}</time>
            <span aria-hidden="true"> · </span>
            <span>{t.minutes(readingMinutes(guide))}</span>
          </span>
        </p>
        {guide.draft && <StatusBadge tone="warning">{t.draft}</StatusBadge>}
      </WallHero>

      <div className="sd-sheet">
        <div className="sd-wrap ga-grid">
          <aside className="ga-side">
            <nav aria-label={t.toc} className="ga-nav">
              <span aria-hidden="true" className="ga-ribbon" />
              <p className="mb-3 text-lg font-bold tracking-tight">{t.toc}</p>
              <GuideToc items={toc} />
            </nav>
          </aside>

          <article className="ga-article">
            <InView amount={0.3}>
              <section aria-labelledby="guide-essentials" className="ga-card">
                <h2 id="guide-essentials" className="ga-title">
                  {t.essentials}
                </h2>
                <ul className="mt-5 lg:mt-7">
                  {guide.essentials.map((item, i) => (
                    <li
                      key={item}
                      className="flex gap-4 border-t border-foreground/14 py-4 leading-snug font-medium lg:text-lg"
                    >
                      <Tick rank={i} />
                      <span className="text-pretty">
                        <RichText text={item} />
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </InView>

            <details className="group border-y border-foreground/14 lg:hidden">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-lg font-bold tracking-tight [&::-webkit-details-marker]:hidden">
                {t.toc}
                <Plus
                  aria-hidden="true"
                  className="size-5 shrink-0 text-primary transition-transform group-open:rotate-45"
                />
              </summary>
              <nav aria-label={t.toc} className="pb-4">
                <GuideToc items={toc} />
              </nav>
            </details>

            <GuideBody blocks={guide.body} look="site" />

            <section aria-labelledby="guide-faq" className="flex flex-col gap-6">
              <h2 id="guide-faq" className="ga-title">
                {t.faqTitle}
              </h2>
              <FaqList items={guide.faq} />
              {!guide.draft && <FaqJsonLd items={guide.faq} />}
            </section>

            <section aria-labelledby="guide-sources" className="flex flex-col gap-5">
              <h2 id="guide-sources" className="ga-title">
                {t.sourcesTitle}
              </h2>
              <ul className="ga-links">
                {guide.sources.map((source) => (
                  <li key={source.url} className="flex gap-3 py-3.5">
                    <ExternalLink
                      aria-hidden="true"
                      className="mt-1 size-4 shrink-0 text-subtle-foreground"
                    />
                    <span>
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener"
                        className="font-semibold text-primary-strong underline-offset-2 hover:underline"
                      >
                        {source.label}
                        <span className="sr-only"> {t.newTab}</span>
                      </a>{" "}
                      <span className="text-label">— {source.publisher}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-sm leading-relaxed text-label">{t.sourcesNote}</p>
            </section>
          </article>
        </div>

        {(others.length > 0 || links.length > 0) && (
          <section aria-labelledby="guide-related">
            <SunnyWall className="pt-20 pb-24 lg:pt-32 lg:pb-40">
              <div className="sd-wrap flex flex-col gap-10 lg:gap-16">
                <Headline id="guide-related" title={t.relatedTitle} />
                <Library guides={others} ranks={others.map(rankOf)} />
                {links.length > 0 && (
                  <ul className="ga-links lg:max-w-3xl">
                    {links.map((link) => (
                      <li key={link.href}>
                        <Link
                          href={link.href as AnyRoute}
                          className="group flex min-h-14 items-center justify-between gap-4 py-3 text-lg font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          {frenchSpacing(link.label)}
                          <ArrowRight
                            aria-hidden="true"
                            className="size-5 shrink-0 text-primary-strong transition-transform group-hover:translate-x-1"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </SunnyWall>
          </section>
        )}
      </div>

      {pro ? (
        <PageClosing
          id="guide-cta"
          shot={SHOTS.roomEvening}
          ground="35 43 54"
          title={t.proCta.title}
          text={t.proCta.text}
          action={{ href: "/pro/inscription", label: t.proCta.action }}
          secondary={{ href: "/pro", label: fr.nav.pro }}
          reassurance={fr.pro.landing.finalReassurance}
        />
      ) : (
        <PageClosing id="guide-cta" {...NIGHT_TERRACE} />
      )}
      <SiteAssistantBubble />
    </main>
  );
}
