import { availability, parisToday, specialtiesPreview, tradeTitle } from "@menao/core";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import plan from "@/components/home-decors/assets/plan.webp";
import { Zone } from "@/components/site-decors/zone/zone";
import { Headline } from "@/components/pro-landing/headline";
import { ArtisanResultCard } from "@/components/project/artisan-result-card";
import { CheckList } from "@/components/site-decors/check-list";
import { FaqSection } from "@/components/site-decors/faq-section";
import { PageClosing } from "@/components/site-decors/page-closing";
import { NIGHT_STREET } from "@/components/site-decors/shots";
import { TapeSteps } from "@/components/site-decors/tape-steps";
import { TradeBench } from "@/components/site-decors/trades/trade-bench";
import { TradeHead, TradeWorks } from "@/components/site-decors/trades/trade-parts";
import { ButtonLink, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { artisanPages } from "@/lib/site/artisans";
import { cityArtisans, seoCatalog } from "@/lib/site/catalog";
import { nearestCommunes } from "@/lib/site/commune-coords";
import { absoluteUrl, CITY_INDEX_MIN_ARTISANS } from "@/lib/site/seo";
import { ORGANIZATION_ID } from "@/lib/site/structured-data";
import { createPublicClient } from "@/lib/supabase/public";
import { shareImage } from "@/lib/site/images";
import { SiteAssistantBubble } from "@/components/site/site-assistant-bubble";

const t = fr.seo;

// Pré-générées au build pour les métiers × communes pilotes, régénérées toutes les heures.
export const revalidate = 3600;
// Seules les pages générées au build existent : une adresse inconnue répond 404 tout de suite,
// sans fonction ni requête à la base (robots, coût d'hébergement, spec §4.4).
export const dynamicParams = false;

export async function generateStaticParams() {
  const { trades, communes } = await seoCatalog();
  return trades.flatMap((tr) => communes.map((c) => ({ metier: tr.code, ville: c.slug })));
}

async function load(metier: string, ville: string) {
  const { trades, communes } = await seoCatalog();
  const trade = trades.find((tr) => tr.code === metier);
  const commune = communes.find((c) => c.slug === ville);
  return trade && commune ? { trade, commune, trades, communes } : null;
}

/** Nombre d'artisans visibles par commune ou par métier (requêtes en cache, ADR 0268). */
async function counts(pairs: readonly { trade: string; codeInsee: string }[]) {
  return Promise.all(pairs.map(async (p) => (await cityArtisans(p.trade, p.codeInsee)).length));
}

export async function generateMetadata({
  params,
}: PageProps<"/[metier]/[ville]">): Promise<Metadata> {
  const { metier, ville } = await params;
  const data = await load(metier, ville);
  if (!data) return {};
  const title = t.cityMetaTitle(data.trade.label, data.commune.nom, data.commune.departement);
  const description = t.cityDescription(data.trade.label, data.commune.nom);
  const path = `/${data.trade.code}/${data.commune.slug}`;
  // Garde-fou (ADR 0134) : sans artisan, la page reste utile au visiteur mais n'est pas indexée
  // (contenu trop proche des autres communes) ; ses liens restent suivis.
  const artisans = await cityArtisans(data.trade.code, data.commune.code_insee);
  return {
    title,
    description,
    alternates: { canonical: path },
    ...(artisans.length < CITY_INDEX_MIN_ARTISANS
      ? { robots: { index: false, follow: true } }
      : {}),
    openGraph: {
      title,
      description,
      url: path,
      type: "website",
      locale: "fr_FR",
      siteName: "MENAO",
      // Image du métier (le partage des pages d'un métier montre ce métier).
      images: [shareImage(data.trade.code)],
    },
    twitter: { card: "summary_large_image", images: [shareImage(data.trade.code).url] },
  };
}

/** Page SEO métier × ville (F-02) : artisans vérifiés de la commune, sans coordonnées. */
export default async function TradeCityPage({ params }: PageProps<"/[metier]/[ville]">) {
  const { metier, ville } = await params;
  const data = await load(metier, ville);
  if (!data) notFound();
  const { trade, commune, trades, communes } = data;
  const { workTypes } = await seoCatalog();
  const works = workTypes.filter((w) => w.trade_code === trade.code);
  // Communes voisines et autres métiers, avec le vrai nombre d'artisans (ADR 0268).
  const neighbours = nearestCommunes(commune.code_insee, communes, 6);
  const otherTrades = trades.filter((tr) => tr.code !== trade.code);
  const [neighbourCounts, tradeCounts] = await Promise.all([
    counts(neighbours.map((c) => ({ trade: trade.code, codeInsee: c.code_insee }))),
    counts(otherTrades.map((tr) => ({ trade: tr.code, codeInsee: commune.code_insee }))),
  ]);
  const tradesWithArtisans = otherTrades.filter((_, i) => (tradeCounts[i] ?? 0) > 0);

  const supabase = createPublicClient();
  const [rows, pages] = await Promise.all([
    cityArtisans(trade.code, commune.code_insee),
    artisanPages(),
  ]);
  // Fiche publique de chaque artisan (ADR 0144) : lien de la carte et des données structurées.
  const slugs = new Map(pages.map((p) => [p.artisan_id, p.slug]));
  const artisans = rows.map((r) => ({
    ...r,
    pagePath: slugs.has(r.artisan_id) ? `/artisans/${slugs.get(r.artisan_id)}` : null,
    avatarUrl: r.avatar_path
      ? supabase.storage.from("avatars").getPublicUrl(r.avatar_path).data.publicUrl
      : null,
    specialties: Array.isArray(r.specialties)
      ? (r.specialties as { code: string; label: string }[])
      : [],
  }));
  const today = parisToday();
  const title = t.cityTitle(trade.label, commune.nom);
  const path = `/${trade.code}/${commune.slug}`;

  // Données structurées (schema.org) : service, artisans (sans adresse ni contact), fil d'Ariane.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        name: title,
        serviceType: trade.label,
        areaServed: { "@type": "City", name: commune.nom },
        provider: {
          "@type": "Organization",
          "@id": ORGANIZATION_ID,
          name: "MENAO",
          url: absoluteUrl("/"),
        },
        url: absoluteUrl(path),
      },
      ...(artisans.length
        ? [
            {
              "@type": "ItemList",
              name: title,
              itemListElement: artisans.map((a, i) => ({
                "@type": "ListItem",
                position: i + 1,
                item: {
                  "@type": "LocalBusiness",
                  name: a.display_name,
                  ...(a.pagePath ? { url: absoluteUrl(a.pagePath) } : {}),
                  areaServed: { "@type": "City", name: commune.nom },
                  ...(a.avatarUrl ? { image: a.avatarUrl } : {}),
                },
              })),
            },
          ]
        : []),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: t.breadcrumbHome, item: absoluteUrl("/") },
          {
            "@type": "ListItem",
            position: 2,
            name: trade.label,
            item: absoluteUrl(`/${trade.code}`),
          },
          { "@type": "ListItem", position: 3, name: commune.nom, item: absoluteUrl(path) },
        ],
      },
    ],
  };

  const dayFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });

  const searchHref = `/recherche?metier=${trade.code}`;
  const steps = fr.site.clientSteps;

  return (
    <main className="sd-main">
      <script
        type="application/ld+json"
        // JSON sérialisé côté serveur à partir de données contrôlées ; « < » échappé.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <TradeHead
        id="city-title"
        code={trade.code}
        label={trade.label}
        title={title}
        intro={t.cityIntro(trade.label, commune.nom)}
        breadcrumbs={[
          { label: t.breadcrumbHome, href: "/" },
          { label: trade.label, href: `/${trade.code}` },
          { label: commune.nom },
        ]}
        cta={{ href: searchHref, label: t.cta }}
        hint={t.ctaHint}
        chips={t.cityChips(artisans.length)}
      />

      <div className="sd-sheet">
        <section aria-labelledby="city-artisans" className="pt-20 lg:pt-32">
          <div className="sd-wrap flex flex-col gap-9 lg:gap-14">
            <Headline
              id="city-artisans"
              title={t.artisansTitle(trade.label, commune.nom)}
              subtitle={artisans.length > 0 ? t.found(artisans.length) : undefined}
            />
            {artisans.length > 0 ? (
              <>
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {artisans.map((a) => {
                    const avail = availability(
                      { paused: false, availableFrom: a.available_from },
                      today,
                    );
                    const specs = specialtiesPreview(a.specialties, []);
                    return (
                      <ArtisanResultCard
                        key={a.artisan_id}
                        artisanId={a.artisan_id}
                        href={a.pagePath}
                        verified={a.verified}
                        name={a.display_name}
                        photoUrl={a.avatarUrl}
                        tradeLabel={tradeTitle(trade, a.feminine)}
                        experienceYears={a.experience_years}
                        zone={
                          a.zone_mode === "rayon" && a.zone_radius_km
                            ? fr.search.results.zoneRadius(a.zone_radius_km, a.zone_city)
                            : fr.search.results.zoneCommunes(a.zone_communes)
                        }
                        distanceKm={null}
                        availableFrom={
                          avail.kind === "from"
                            ? dayFormat.format(new Date(`${avail.date}T00:00:00Z`))
                            : null
                        }
                        specialties={specs.shown}
                        moreSpecialties={specs.more}
                        selection="none"
                        headingLevel={3}
                        requestHref={`/recherche?${new URLSearchParams({
                          metier: trade.code,
                          fiche: a.artisan_id,
                          nom: a.display_name,
                        }).toString()}`}
                      />
                    );
                  })}
                </ul>
                <p className="text-sm text-muted-foreground">{t.noContact}</p>
              </>
            ) : (
              <div className="flex flex-col items-start gap-5 border-t border-foreground/14 pt-7 lg:gap-6 lg:pt-10">
                <h3 className="max-w-3xl text-2xl font-bold tracking-tight text-balance lg:text-4xl">
                  {t.noneTitle(trade.label, commune.nom)}
                </h3>
                <p className="max-w-2xl text-lg leading-relaxed text-pretty text-label lg:text-xl lg:leading-relaxed">
                  {t.none(trade.label, commune.nom)}
                </p>
                <ButtonLink href={searchHref as Route} size="lg">
                  {t.cta}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </ButtonLink>
              </div>
            )}
          </div>
        </section>

        {/* Travaux du métier, chez l'artisan au travail, et contrôles (ADR 0268) */}
        <TradeBench
          id="city-works"
          code={trade.code}
          title={t.worksCityTitle(fr.tradeDomains[trade.code]?.label ?? trade.label, commune.nom)}
          subtitle={t.workSubtitle}
        >
          <TradeWorks works={works} />
        </TradeBench>
        <div className="sd-wrap pt-20 lg:pt-28">
          <CheckList
            title={fr.home.controlsTitle.replace(/ :$/, "")}
            items={fr.pages.guarantees.checks.map((check) => check.title)}
          />
          <TextLink href="/garanties#guarantees-checks" className="mt-5 inline-flex">
            {t.controlsLink}
          </TextLink>
        </div>

        <section aria-labelledby="city-steps" className="pt-24 lg:pt-36">
          <div className="sd-wrap flex flex-col gap-10 lg:gap-16">
            <Headline id="city-steps" title={steps.title} subtitle={steps.subtitle} />
            <TapeSteps items={steps.items} />
          </div>
        </section>

        {/* Autour de la ville : carte et vrais compteurs des communes voisines (ADR 0268) */}
        <Zone
          id="city-nearby"
          title={t.nearbyTitle(trade.label, commune.nom)}
          text={t.nearbySubtitle}
          action={null}
          communes={communes}
          sheet={plan}
          highlight={commune.slug}
          href={(c) => `/${trade.code}/${c.slug}`}
          name={(c) => t.cityTitle(trade.label, c.nom)}
        />
        <nav aria-label={t.otherCities(trade.label)} className="sd-wrap pt-8 lg:pt-10">
          <ul className="grid lg:grid-cols-2 lg:gap-x-16">
            {neighbours.map((c, i) => {
              const n = neighbourCounts[i] ?? 0;
              return (
                <li key={c.slug} className="border-b border-foreground/14">
                  <Link
                    href={`/${trade.code}/${c.slug}` as Route}
                    className="group flex min-h-16 items-center justify-between gap-4 rounded-sm py-3 text-lg font-semibold hover:text-primary-strong focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none lg:min-h-20 lg:text-xl"
                  >
                    {t.cityTitle(trade.label, c.nom)}
                    <span
                      className={`shrink-0 text-base font-semibold ${n > 0 ? "text-success" : "text-muted-foreground"}`}
                    >
                      {n > 0 ? t.nearbyCount(n) : t.nearbySoon}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <FaqSection
          id="city-faq"
          title={t.faqTitle}
          items={[
            t.localFaq(trade.label, commune.nom, artisans.length),
            ...t.tradeFaq(trade.label),
          ]}
          structured={false}
        />

        {tradesWithArtisans.length > 0 && (
          <nav aria-labelledby="city-other-trades" className="sd-wrap pb-24 lg:pb-36">
            <h2
              id="city-other-trades"
              className="text-[1.75rem] leading-tight font-bold tracking-tight lg:text-4xl"
            >
              {t.otherTrades(commune.nom)}
            </h2>
            <ul className="mt-6 flex flex-wrap gap-2 lg:mt-8 lg:gap-2.5">
              {tradesWithArtisans.map((tr) => (
                <li key={tr.code}>
                  <Link
                    href={`/${tr.code}/${commune.slug}` as Route}
                    className="inline-flex min-h-11 items-center rounded-pill bg-surface px-5 font-semibold transition-colors hover:text-primary-strong focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none"
                  >
                    {t.cityTitle(tr.label, commune.nom)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>

      <PageClosing
        id="city-cta"
        shot={NIGHT_STREET.shot}
        ground={NIGHT_STREET.ground}
        action={{ href: searchHref, label: fr.site.cta.action }}
      />
      <SiteAssistantBubble />
    </main>
  );
}
