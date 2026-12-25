import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Headline } from "@/components/pro-landing/headline";
import { JsonLd } from "@/components/site/json-ld";
import { SiteAssistantBubble } from "@/components/site/site-assistant-bubble";
import { Library } from "@/components/site-decors/guides/library";
import { DESK } from "@/components/site-decors/guides/shots";
import { PageClosing } from "@/components/site-decors/page-closing";
import { SceneHero } from "@/components/site-decors/scene-hero";
import { NIGHT_TERRACE } from "@/components/site-decors/terrace";
import { SunnyWall } from "@/components/site-decors/wall/sunny-wall";
import { fr } from "@/i18n/fr";
import { publishedGuides, visibleGuides } from "@/lib/site/guides";
import { sharedAs } from "@/lib/site/images";
import { absoluteUrl } from "@/lib/site/seo";
import { ORGANIZATION_ID, breadcrumbJsonLd } from "@/lib/site/structured-data";

const t = fr.guides;
const AUDIENCES = ["particuliers", "artisans"] as const;

export const metadata: Metadata = {
  title: `${t.metaTitle} — MENAO`,
  description: t.metaDescription,
  alternates: { canonical: "/guides" },
  ...sharedAs("guides", "/guides"),
  // Tant qu'aucun guide n'est publié, la rubrique (brouillons) ne doit pas être indexée.
  ...(publishedGuides().length === 0 ? { robots: { index: false, follow: false } } : {}),
};

/**
 * Rubrique Guides (ADR 0135) : articles relus, sourcés, regroupés par public. Les brouillons ne
 * sont visibles qu'en local et en prévisualisation, pour la relecture.
 */
export default function GuidesPage() {
  const guides = visibleGuides();
  if (guides.length === 0) notFound();
  const published = publishedGuides();
  const shelves = AUDIENCES.map((audience, i) => ({
    audience,
    list: guides.filter((g) => g.audience === audience),
    from: i === 0 ? 0 : guides.filter((g) => g.audience === AUDIENCES[0]).length,
  })).filter(({ list }) => list.length > 0);

  return (
    <main className="sd-main">
      {published.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "CollectionPage",
                name: t.metaTitle,
                description: t.metaDescription,
                url: absoluteUrl("/guides"),
                inLanguage: "fr-FR",
                publisher: { "@id": ORGANIZATION_ID },
                mainEntity: {
                  "@type": "ItemList",
                  itemListElement: published.map((g, i) => ({
                    "@type": "ListItem",
                    position: i + 1,
                    url: absoluteUrl(`/guides/${g.slug}`),
                    name: g.title,
                  })),
                },
              },
              breadcrumbJsonLd([
                { name: fr.seo.breadcrumbHome, path: "/" },
                { name: t.breadcrumb, path: "/guides" },
              ]),
            ],
          }}
        />
      )}
      <SceneHero
        id="guides-title"
        title={t.title}
        accent={t.accent}
        subtitle={t.subtitle}
        breadcrumbs={[{ label: fr.seo.breadcrumbHome, href: "/" }, { label: t.breadcrumb }]}
        shot={DESK}
        wall="227 200 170"
        size="short"
        height="min(45.8vw, 84svh)"
        room="min(104vw, 34rem)"
        wideAt="100% 62%"
        tallAt="50% 100%"
        textWidth="46%"
        lift="min(14vw, 24svh)"
        stack
      />

      <div className="sd-sheet">
        <SunnyWall className="pt-20 pb-24 lg:pt-32 lg:pb-44">
          <div className="sd-wrap flex flex-col gap-24 lg:gap-40">
            {shelves.map(({ audience, list, from }) => (
              <section
                key={audience}
                aria-labelledby={`guides-${audience}`}
                className={`flex flex-col gap-10 lg:gap-16 ${list.length === 1 ? "lg:grid lg:grid-cols-2 lg:items-center" : ""}`}
              >
                <Headline id={`guides-${audience}`} title={t.audiences[audience]} />
                <Library guides={list} from={from} eager={from === 0 ? 1 : 0} />
              </section>
            ))}
          </div>
        </SunnyWall>
      </div>

      <PageClosing
        id="guides-cta"
        {...NIGHT_TERRACE}
        secondary={{ href: "/pro", label: fr.nav.pro }}
      />
      <SiteAssistantBubble />
    </main>
  );
}
