import type { MetadataRoute } from "next";
import { artisanPages } from "@/lib/site/artisans";
import { cityCounts, seoCatalog } from "@/lib/site/catalog";
import { publishedGuides } from "@/lib/site/guides";
import { CITY_INDEX_MIN_ARTISANS, STATIC_PAGES, absoluteUrl } from "@/lib/site/seo";

export const revalidate = 86400;

/**
 * Sitemap XML (F-02, ADR 0134) : pages publiques, métiers (côté particuliers et Espace Pro), et
 * pages métier × commune pilote qui présentent au moins un artisan (les autres ne sont pas indexées),
 * et fiches des artisans visibles qui n'ont pas demandé leur retrait de Google (ADR 0144).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ trades, communes }, artisans, counts] = await Promise.all([
    seoCatalog(),
    artisanPages(),
    cityCounts(),
  ]);
  const guides = publishedGuides();
  const covered = trades
    .flatMap((t) => communes.map((c) => ({ t, c })))
    .filter(({ t, c }) => (counts[`${t.code}/${c.code_insee}`] ?? 0) >= CITY_INDEX_MIN_ARTISANS);
  return [
    ...STATIC_PAGES.map((path) => ({ url: absoluteUrl(path) })),
    ...trades.map((t) => ({ url: absoluteUrl(`/${t.code}`) })),
    ...trades.map((t) => ({ url: absoluteUrl(`/pro/${t.code}`) })),
    // Guides publiés seulement (ADR 0135) : jamais les brouillons.
    ...(guides.length > 0 ? [{ url: absoluteUrl("/guides") }] : []),
    ...guides.map((g) => ({ url: absoluteUrl(`/guides/${g.slug}`), lastModified: g.updatedAt })),
    ...covered.map(({ t, c }) => ({ url: absoluteUrl(`/${t.code}/${c.slug}`) })),
    ...artisans
      .filter((a) => a.indexable)
      .map((a) => ({ url: absoluteUrl(`/artisans/${a.slug}`), lastModified: a.updated_at })),
  ];
}
