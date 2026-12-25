import { ArrowRight } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { Relief } from "@/components/home-decors/relief/relief";
import { CitySign } from "@/components/site-decors/cities/city-sign";
import { PageClosing } from "@/components/site-decors/page-closing";
import { NIGHT_STREET } from "@/components/site-decors/shots";
import { fr } from "@/i18n/fr";
import { cityArtisans, seoCatalog } from "@/lib/site/catalog";
import { sharedAs } from "@/lib/site/images";

const t = fr.home;
const about = fr.pages.about;

export const revalidate = 3600;

export const metadata: Metadata = {
  title: `${t.citiesPage.title} — MENAO`,
  description: about.area,
  alternates: { canonical: "/villes" },
  ...sharedAs("villes", "/villes"),
};

/**
 * Page carrefour des communes (ADR 0264) : chaque commune pilote et ses métiers. Seules les pages
 * métier × commune qui présentent un artisan (celles du plan du site) sont liées. En haut, la Côte
 * d'Azur vue du ciel s'allume ville après ville (F-03).
 */
export default async function CitiesPage() {
  const { trades, communes } = await seoCatalog();
  const covered = await Promise.all(
    communes.map(async (commune) => ({
      commune,
      trades: (
        await Promise.all(
          trades.map(async (trade) =>
            (await cityArtisans(trade.code, commune.code_insee)).length > 0 ? trade : null,
          ),
        )
      ).filter((trade): trade is (typeof trades)[number] => trade !== null),
    })),
  );
  return (
    <main className="sd-main">
      <Relief
        id="villes-title"
        communes={communes}
        breadcrumbs={[{ label: fr.site.home, href: "/" }, { label: t.citiesPage.breadcrumb }]}
      />

      <section aria-label={t.zone.communesLabel} className="overflow-x-clip py-20 lg:py-36">
        <ul className="sd-wrap grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-12 lg:gap-y-20">
          {covered.map(({ commune, trades: list }) => (
            <li
              key={commune.slug}
              id={commune.slug}
              className="cs-place flex scroll-mt-28 flex-col items-start gap-4 lg:scroll-mt-40 lg:gap-5"
            >
              <CitySign name={commune.nom} />
              {list.length > 0 ? (
                <ul aria-label={t.citiesPage.tradesIn(commune.nom)} className="w-full">
                  {list.map((trade) => (
                    <li key={trade.code} className="border-b border-foreground/14">
                      <Link
                        href={`/${trade.code}/${commune.slug}` as Route}
                        className="group flex min-h-12 items-center gap-3 py-2 font-semibold hover:text-primary-strong focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none lg:text-lg"
                      >
                        {fr.seo.cityTitle(trade.label, commune.nom)}
                        <ArrowRight
                          aria-hidden="true"
                          className="ml-auto size-4 shrink-0 text-primary-strong transition-transform group-hover:translate-x-0.5"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Link
                  href="/recherche"
                  aria-label={`${fr.site.cta.action}, ${commune.nom}`}
                  className="group inline-flex items-center gap-2 rounded-sm font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none lg:text-lg"
                >
                  {fr.site.cta.action}
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>

      <PageClosing id="villes-cta" shot={NIGHT_STREET.shot} ground={NIGHT_STREET.ground} />
    </main>
  );
}
