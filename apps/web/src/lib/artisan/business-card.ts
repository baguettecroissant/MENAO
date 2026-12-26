import "server-only";
import { artisanPageUrl, cardTrades, tradeTitle, withMainTradeFirst } from "@menao/core";
import type { ArtisanCardData } from "@/components/business-card/artisan-card";
import { cardPictures } from "@/components/business-card/card-pictures";
import { env } from "@/env";
import { documentLogoUrl } from "@/lib/documents/logo";
import { formatPhone } from "@/lib/format";
import type { requireTeamPermission } from "./space";

/**
 * Carte de visite de l'artisan (ADR 0161, 0549) : son nom public, ses métiers, son téléphone, son
 * logo et l'objet de son métier principal. `null` tant que sa fiche n'est pas publique : le QR code
 * n'aurait nulle part où mener.
 */
export async function loadArtisanCard(
  space: Awaited<ReturnType<typeof requireTeamPermission>>,
  /** Logo des documents : URL signée d'une heure, inutile pour une vignette gardée en mémoire. */
  { withLogo }: { withLogo: boolean },
): Promise<{ card: ArtisanCardData; url: string } | null> {
  const { supabase } = space;
  const { data: auth } = await supabase.auth.getClaims();
  const [{ data: artisan }, { data: profile }, { data: rows }] = await Promise.all([
    supabase
      .from("artisans")
      .select(
        "slug, status, nom_commercial, raison_sociale, sirene_partial, logo_path, metier_feminin, metier_principal",
      )
      .eq("id", space.artisanId)
      .single(),
    supabase
      .from("profiles")
      .select("phone")
      .eq("user_id", auth?.claims.sub ?? "")
      .maybeSingle(),
    supabase
      .from("artisan_trades")
      .select("trades(code, label, sort_order)")
      .eq("artisan_id", space.artisanId),
  ]);
  if (artisan?.status !== "valide" || !artisan.slug) return null;

  const person = [space.firstName, space.lastName].filter(Boolean).join(" ").trim();
  // Nom public : jamais la raison sociale en diffusion partielle à l'INSEE (ADR 0144).
  const company =
    artisan.nom_commercial?.trim() ||
    (artisan.sirene_partial ? null : artisan.raison_sociale?.trim()) ||
    null;
  // Tous les métiers, dans l'ordre de la fiche (point 131 du test de A à Z) : le métier principal en
  // tête, au féminin si l'artisan l'a choisi (F-270).
  const trades = withMainTradeFirst(
    (rows ?? [])
      .map((row) => row.trades)
      .filter((trade): trade is NonNullable<typeof trade> => Boolean(trade))
      .sort((a, b) => a.sort_order - b.sort_order),
    artisan.metier_principal,
  );
  return {
    url: artisanPageUrl(env.NEXT_PUBLIC_SITE_URL, artisan.slug),
    card: {
      name: company ?? person,
      person: company ? person || null : null,
      trade: cardTrades(trades.map((trade) => tradeTitle(trade, artisan.metier_feminin))),
      phone: profile?.phone ? formatPhone(profile.phone) : null,
      logoUrl: withLogo ? await documentLogoUrl(supabase, artisan.logo_path) : null,
      pictures: cardPictures(trades[0]?.code),
    },
  };
}
