import { seoDescription } from "@menao/core";
import { ArrowRight, Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArtisanDoor } from "@/components/artisan-profile/artisan-door";
import {
  formatProfileDay,
  profileTrade,
  profileTradeCode,
  profileTrades,
} from "@/components/artisan-profile/format";
import { ProfileBody, ProfileHeader } from "@/components/artisan-profile/profile-view";
import type { PublicReview } from "@/components/review/review-list";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { seoCatalog } from "@/lib/site/catalog";
import { getArtisanPage, getArtisanPageReviews } from "@/lib/site/artisans";
import { shareImage } from "@/lib/site/images";
import { absoluteUrl } from "@/lib/site/seo";
import { frenchSpacing } from "@/lib/site/typography";
import { createPublicClient } from "@/lib/supabase/public";

const t = fr.seo.artisan;
const publishedFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeZone: "Europe/Paris",
});

// Générée à la première visite puis gardée en cache une heure (spec §4.4) ; le choix de l'artisan
// pour Google vide le cache de sa fiche aussitôt.
export const revalidate = 3600;

export async function generateStaticParams() {
  return [];
}

/** Commune affichée : commune de base, sinon la seule commune de la zone. */
function mainCity(zone: { city: string | null; communes: string[] }) {
  return zone.city ?? (zone.communes.length === 1 ? (zone.communes[0] ?? null) : null);
}

export async function generateMetadata({
  params,
}: PageProps<"/artisans/[slug]">): Promise<Metadata> {
  const page = await getArtisanPage((await params).slug);
  if (!page) return {};
  const { profile } = page;
  const { name } = page;
  const trade = profileTrade(profile);
  const city = mainCity(profile.zone);
  const title = t.metaTitle(name, trade, city);
  const description = seoDescription(
    profile.presentation ? `${t.descriptionLead(name, trade, city)} ${profile.presentation}` : null,
    t.descriptionFallback(name),
  );
  const path = `/artisans/${page.slug}`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    // Choix de l'artisan (ADR 0144) : fiche retirée de Google, liens toujours suivis.
    ...(page.indexable ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title,
      description,
      url: path,
      type: "profile",
      images: [shareImage(profile.trades[0]?.code)],
    },
  };
}

/**
 * Fiche publique d'un artisan (SEO phase D, F-61, ADR 0144) : la fiche de la recherche, à une
 * adresse stable, avec ses données structurées. Jamais de téléphone, d'e-mail ni d'adresse.
 */
export default async function ArtisanPublicPage({ params }: PageProps<"/artisans/[slug]">) {
  const page = await getArtisanPage((await params).slug);
  if (!page) notFound();
  const { profile } = page;
  const [reviewRows, { communes }] = await Promise.all([
    getArtisanPageReviews(profile.id),
    seoCatalog(),
  ]);
  const supabase = createPublicClient();
  const url = (bucket: "avatars" | "portfolio", path: string) =>
    supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  const avatar = profile.avatar_path ? url("avatars", profile.avatar_path) : null;
  const photos = profile.photos.map((p) => url("portfolio", p));
  const reviews: PublicReview[] = reviewRows.map((row) => ({
    id: row.review_id,
    author: row.author_name,
    publishedOn: publishedFormat.format(new Date(row.created_at)),
    receivedOn: formatProfileDay(row.experience_on),
    score: row.score,
    comment: row.comment,
    reply: row.reply,
  }));
  const { name } = page;
  const trade = profile.trades[0] ?? null;
  const tradeLabel = profileTrade(profile);
  const path = `/artisans/${page.slug}`;
  const zoneNames = new Set([profile.zone.city, ...profile.zone.communes].filter(Boolean));
  // Maillage : pages métier × commune pilote de sa zone (les autres n'existent pas).
  const nearby = trade ? communes.filter((c) => zoneNames.has(c.nom)).slice(0, 8) : [];
  // Recherche lancée depuis la fiche (ADR 0173, 0198) : la demande ne part qu'à cet artisan.
  const searchHref = `/recherche?${new URLSearchParams({
    ...(trade ? { metier: trade.code } : {}),
    fiche: profile.id,
    nom: profile.display_name,
  })}`;

  // Données structurées (schema.org) : entreprise du bâtiment, sans adresse ni contact.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "HomeAndConstructionBusiness",
        "@id": absoluteUrl(`${path}#entreprise`),
        name,
        url: absoluteUrl(path),
        ...(avatar ? { image: avatar } : {}),
        ...(profile.presentation ? { description: profile.presentation } : {}),
        ...(zoneNames.size > 0
          ? { areaServed: [...zoneNames].map((city) => ({ "@type": "City", name: city })) }
          : {}),
        ...(profile.trades.length > 0
          ? {
              knowsAbout: [...profileTrades(profile), ...profile.work_types.map((w) => w.label)],
            }
          : {}),
        // Avis vérifiés recueillis par MENAO (plateforme tierce), score sur 100.
        ...(profile.score && profile.score.review_count > 0
          ? {
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: profile.score.global,
                bestRating: 100,
                worstRating: 0,
                reviewCount: profile.score.review_count,
              },
            }
          : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: fr.seo.breadcrumbHome,
            item: absoluteUrl("/"),
          },
          ...(trade
            ? [
                {
                  "@type": "ListItem",
                  position: 2,
                  name: trade.label,
                  item: absoluteUrl(`/${trade.code}`),
                },
              ]
            : []),
          { "@type": "ListItem", position: trade ? 3 : 2, name, item: absoluteUrl(path) },
        ],
      },
    ],
  };

  const requestButton = (
    <>
      {fr.seo.requestQuote}
      <ArrowRight aria-hidden="true" className="size-4" />
    </>
  );

  return (
    <main className="front-page fp-page bg-background">
      <script
        type="application/ld+json"
        // JSON sérialisé côté serveur à partir de données contrôlées ; « < » échappé.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <ProfileHeader
        profile={profile}
        avatar={avatar}
        photos={photos}
        name={name}
        trade={tradeLabel}
        tradeCode={profileTradeCode(profile)}
        top={
          <Breadcrumbs
            items={[
              { label: fr.seo.breadcrumbHome, href: "/" },
              ...(trade ? [{ label: trade.label, href: `/${trade.code}` }] : []),
              { label: name },
            ]}
          />
        }
      />
      <ProfileBody
        profile={profile}
        photos={photos}
        reviews={reviews}
        canReport={false}
        verifiedOn={page.verifiedOn}
        aside={
          // Sa porte (ADR 0269, 0539) : la demande ne part qu'à cet artisan.
          <ArtisanDoor name={profile.display_name}>
            <h2 className="font-display text-xl leading-tight font-bold tracking-tight">
              {t.cardTitle(profile.display_name)}
            </h2>
            <p className="text-[0.9375rem] leading-relaxed text-label">
              {frenchSpacing(t.requestHint(profile.display_name))}
            </p>
            <ButtonLink href={searchHref as AnyRoute} size="lg" className="door-card-cta">
              {requestButton}
            </ButtonLink>
            <ul className="grid gap-2 border-t border-border pt-4">
              {t.cardPoints.map((point) => (
                <li key={point} className="flex items-center gap-2 text-[0.9375rem] font-semibold">
                  <Check
                    aria-hidden="true"
                    className="size-4 shrink-0 text-success"
                    strokeWidth={2.8}
                  />
                  {point}
                </li>
              ))}
            </ul>
          </ArtisanDoor>
        }
        bar={
          <>
            <ButtonLink href={searchHref as AnyRoute} size="lg" block>
              {requestButton}
            </ButtonLink>
            <p className="text-center text-sm text-muted-foreground">
              {t.mobileHint(profile.display_name)}
            </p>
          </>
        }
      >
        <p className="text-muted-foreground">{fr.seo.noContact}</p>
        {trade && (
          <nav aria-label={t.nearbyTitle(trade.label)} className="grid gap-4">
            <h2 className="font-display text-2xl leading-tight font-bold tracking-tight">
              {t.nearbyTitle(trade.label)}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {nearby.map((c) => (
                <li key={c.code_insee}>
                  <Link href={`/${trade.code}/${c.slug}` as AnyRoute} className="fp-link">
                    {t.nearbyCity(trade.label, c.nom)}
                  </Link>
                </li>
              ))}
              <li>
                <Link href={`/${trade.code}` as AnyRoute} className="fp-link">
                  {t.allTrade(trade.label)}
                </Link>
              </li>
            </ul>
          </nav>
        )}
      </ProfileBody>
    </main>
  );
}
