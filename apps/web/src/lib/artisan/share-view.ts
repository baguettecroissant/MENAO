import "server-only";
import { artisanPageUrl, partnerLinks } from "@menao/core";
import { parseArtisanProfile, parseReferral, parseReferralRows } from "@menao/validation";
import type { ComponentProps } from "react";
import type { ArtisanCardData } from "@/components/business-card/artisan-card";
import type { ShareCard } from "@/components/pro/share-card";
import type { WebPresence } from "@/components/pro/web-presence";
import { env } from "@/env";
import { publicUrl } from "@/lib/project/artisans";
import { qrSvg } from "@/lib/qr";
import { loadArtisanCard } from "./business-card";
import { requireTeamPermission } from "./space";

type ShareProps = ComponentProps<typeof ShareCard>;

/**
 * Ma vitrine › « Partager » (lot 104, ADR 0447) : la carte de visite (QR de la fiche), le
 * parrainage d'un confrère (F-60) et la fiche sur internet (Google, badge, ADR 0144), réunis.
 * Réservé au patron, comme toute la vitrine (ADR 0241). `unavailable` : fiche illisible.
 */
export type ShareView =
  | { kind: "unavailable" }
  | {
      kind: "share";
      /**
       * Fiche retirée du site public par l'équipe (`masque_public`, ADR 0387) : le QR code et le
       * lien mènent à une page introuvable, l'écran le dit (point 130 du test de A à Z).
       */
      publicHidden: boolean;
      card: ShareProps["card"];
      /** Vignettes des cartes à imprimer (F-379), sans le logo. */
      printedCard: ArtisanCardData | null;
      referral: ShareProps["referral"];
      webPresence: ComponentProps<typeof WebPresence> | null;
    };

export async function loadShareView(): Promise<ShareView> {
  const space = await requireTeamPermission("storefront");
  const { supabase } = space;
  const [
    { data: pageData },
    { data: artisan },
    { data: referralData },
    { data: referralRows },
    printed,
  ] = await Promise.all([
    supabase.rpc("my_public_profile"),
    supabase
      .from("artisans")
      .select("slug, status, indexable, nom_commercial, raison_sociale, sirene_partial")
      .eq("id", space.artisanId)
      .single(),
    // Parrainage (F-60) : code créé à la première visite d'un artisan validé.
    supabase.rpc("my_referral"),
    // Suivi de chaque filleul (ADR 0161).
    supabase.rpc("my_referrals"),
    loadArtisanCard(space, { withLogo: false }),
  ]);
  const profile = parseArtisanProfile(pageData);
  if (!profile || !artisan) return { kind: "unavailable" };

  const name =
    [space.firstName, space.lastName].filter(Boolean).join(" ").trim() || profile.display_name;
  // Carte de visite (ADR 0191) : même règle que les cartes à imprimer, artisan validé.
  const pageUrl =
    artisan.status === "valide" && artisan.slug
      ? artisanPageUrl(env.NEXT_PUBLIC_SITE_URL, artisan.slug)
      : null;
  const referral = parseReferral(referralData);
  const referralLink = referral ? partnerLinks(env.NEXT_PUBLIC_SITE_URL, referral.code).pros : null;
  return {
    kind: "share",
    publicHidden: space.publicHidden,
    card: pageUrl
      ? {
          url: pageUrl,
          qr: qrSvg(pageUrl),
          name,
          company: profile.company_name,
          city: profile.zone.city,
          avatarUrl: profile.avatar_path
            ? publicUrl(supabase, "avatars", profile.avatar_path)
            : null,
          verified: profile.verified,
          score: profile.score
            ? { percent: Math.round(profile.score.global), count: profile.score.review_count }
            : null,
        }
      : null,
    printedCard: printed?.card ?? null,
    referral:
      referral && referralLink
        ? {
            link: referralLink,
            code: referral.code,
            joined: referral.joined,
            rewarded: referral.rewarded,
            monthsThisYear: referral.months_this_year,
            qr: qrSvg(referralLink),
            referrals: parseReferralRows(referralRows),
          }
        : null,
    webPresence: {
      siteUrl: env.NEXT_PUBLIC_SITE_URL,
      slug: artisan.slug,
      // Même règle que la fiche publique : jamais la raison sociale en diffusion partielle.
      name:
        artisan.nom_commercial ||
        (!artisan.sirene_partial && artisan.raison_sociale) ||
        profile.display_name,
      // En ligne seulement si l'équipe ne l'a pas retirée du site public.
      visible: space.visibility.visible && !space.publicHidden,
      indexable: artisan.indexable,
      verified: profile.verified,
    },
  };
}
