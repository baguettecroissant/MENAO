import { ArrowRight, Star } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import plan from "@/components/home-decors/assets/plan.webp";
import { Zone } from "@/components/site-decors/zone/zone";
import { Headline } from "@/components/pro-landing/headline";
import { InView } from "@/components/pro-landing/in-view";
import { Rolling } from "@/components/pro-landing/rolling";
import { SUNNY_BENCH } from "@/components/site-decors/about/shots";
import { FounderWord } from "@/components/site-decors/founder/founder-word";
import { PageClosing } from "@/components/site-decors/page-closing";
import { SceneHero } from "@/components/site-decors/scene-hero";
import { NIGHT_TERRACE } from "@/components/site-decors/terrace";
import { JsonLd } from "@/components/site/json-ld";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { seoCatalog } from "@/lib/site/catalog";
import { sharedAs } from "@/lib/site/images";
import { absoluteUrl } from "@/lib/site/seo";
import { ORGANIZATION_ID, WEBSITE_ID, organizationJsonLd } from "@/lib/site/structured-data";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.pages.about;
// Les trois chiffres de l'accueil, au-dessus des engagements correspondants (le quatrième : avis).
const FIGURES: readonly ({ value: string } | undefined)[] = fr.trust.stats;

export const revalidate = 3600;

export const metadata: Metadata = {
  title: `${t.title} — MENAO`,
  description: t.metaDescription,
  alternates: { canonical: "/a-propos" },
  ...sharedAs("a-propos", "/a-propos"),
};

/**
 * « À propos » (ADR 0134, refonte ADR 0276, F-03) : mission, mot du fondateur, engagements et zone de MENAO, avec son
 * identité en données structurées, pour les visiteurs, Google et les assistants IA. Uniquement
 * des faits déjà affichés sur le site.
 */
export default async function AboutPage() {
  const { communes } = await seoCatalog();
  return (
    <main className="sd-main">
      <JsonLd data={organizationJsonLd()} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "AboutPage",
          name: t.title,
          url: absoluteUrl("/a-propos"),
          description: t.metaDescription,
          about: { "@id": ORGANIZATION_ID },
          isPartOf: { "@id": WEBSITE_ID },
          inLanguage: "fr-FR",
        }}
      />
      <SceneHero
        id="about-title"
        title={t.heroTitle}
        accent={t.heroAccent}
        subtitle={t.intro}
        breadcrumbs={[{ label: fr.site.home, href: "/" }, { label: t.title }]}
        actions={
          <ButtonLink href="/recherche" size="lg">
            {t.cta}
            <ArrowRight aria-hidden="true" className="size-4" />
          </ButtonLink>
        }
        shot={SUNNY_BENCH}
        wall="214 186 152"
        size="short"
        height="min(66vw, 100svh)"
        room="min(92vw, 36rem)"
        wideAt="100% 70%"
        tallAt="50% 100%"
        stack
      />

      <div className="sd-sheet">
        <section
          aria-labelledby="about-mission"
          className="sd-wrap grid gap-8 pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-20 lg:pt-44"
        >
          <Headline id="about-mission" title={t.missionTitle} />
          <div className="flex flex-col gap-6 lg:gap-10">
            {t.mission.map((paragraph, i) => (
              <p
                key={paragraph}
                className={
                  i === 0
                    ? "pl-rise font-display text-[1.5rem] leading-[1.22] font-semibold tracking-[-0.02em] text-pretty lg:text-[clamp(1.875rem,2.6vw,2.75rem)]"
                    : "text-[1.0625rem] leading-relaxed text-pretty text-label lg:text-xl lg:leading-relaxed"
                }
              >
                {frenchSpacing(paragraph)}
              </p>
            ))}
          </div>
        </section>

        <FounderWord audience="about" className="pt-24 lg:pt-44" />

        {/* Engagements : les trois chiffres de l'accueil, puis les avis. */}
        <section aria-labelledby="about-commitments" className="sd-wrap pt-24 lg:pt-44">
          <Headline id="about-commitments" title={t.commitmentsTitle} />
          <ul className="mt-8 lg:mt-16">
            {t.commitments.map((item, i) => (
              <li key={item.title} className="border-t border-foreground/14">
                <InView
                  amount={0.5}
                  className="grid gap-3 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-center lg:gap-20 lg:py-12"
                >
                  {FIGURES[i] ? (
                    <span aria-hidden="true">
                      <Rolling
                        value={FIGURES[i].value}
                        proportional
                        className="font-display text-[clamp(4rem,19vw,6rem)] leading-none font-bold tracking-[-0.055em] lg:text-[clamp(5.5rem,8.6vw,9.5rem)]"
                      />
                    </span>
                  ) : (
                    <span aria-hidden="true" className="flex gap-1.5 py-2 lg:gap-2.5">
                      {Array.from({ length: 5 }, (_, n) => (
                        <Star
                          key={n}
                          className="pl-pop size-10 fill-[#f5b301] text-[#f5b301] lg:size-[clamp(2.75rem,3.9vw,4.25rem)]"
                          style={{ "--d": 150 + n * 130 } as React.CSSProperties}
                        />
                      ))}
                    </span>
                  )}
                  <div className="flex flex-col gap-2 lg:gap-3">
                    <h3 className="text-[1.5rem] leading-tight font-bold tracking-[-0.025em] text-balance lg:text-[clamp(1.75rem,2.2vw,2.5rem)]">
                      {frenchSpacing(item.title)}
                    </h3>
                    <p className="text-[1.0625rem] leading-relaxed text-pretty text-label lg:text-xl lg:leading-relaxed">
                      {frenchSpacing(item.text)}
                    </p>
                  </div>
                </InView>
              </li>
            ))}
          </ul>
        </section>

        <Zone
          id="about-area"
          title={t.areaTitle}
          text={t.area}
          action={
            <ButtonLink
              href={"/#metiers" as AnyRoute}
              size="lg"
              block={false}
              className="mt-2 self-start"
            >
              {t.tradesLink}
              <ArrowRight aria-hidden="true" className="size-4" />
            </ButtonLink>
          }
          communes={communes}
          sheet={plan}
          className="pt-20 lg:pt-36"
        />

        <nav aria-labelledby="about-more" className="sd-wrap py-24 lg:py-40">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-20">
            <Headline id="about-more" title={t.moreTitle} />
            <ul className="border-b border-foreground/14">
              {t.more.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href as AnyRoute}
                    className="group flex items-center gap-6 border-t border-foreground/14 py-4 font-display text-xl leading-snug font-bold tracking-[-0.02em] transition-colors hover:text-primary-strong focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none lg:py-6 lg:text-[clamp(1.5rem,2vw,2.125rem)]"
                  >
                    {link.label}
                    <ArrowRight
                      aria-hidden="true"
                      className="ml-auto size-5 shrink-0 text-primary-strong transition-transform group-hover:translate-x-1 lg:size-7"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>

      <PageClosing
        id="about-cta"
        {...NIGHT_TERRACE}
        secondary={{ href: "/pro", label: fr.nav.pro }}
      />
    </main>
  );
}
