import {
  artisanVisibility,
  availabilityStatus,
  CHARTER_VERSION,
  clientsAwaitingQuote,
  documentsToRenew,
  ENGAGEMENT_VERSION,
  parisToday,
  parseTeamContext,
  subscriptionGrantsAccess,
  teamCan,
  type AvailabilityStatus,
  type SubscriptionStatus,
  type TeamPosition,
  type VisibilityCondition,
} from "@menao/core";
import { EXAMPLE_BADGES, examplesActive } from "./examples";
import { loadArtisanChantiers } from "./pro-chantiers";
import { countReviewsToAnswer } from "./pro-reviews";
import { loadProfileHub } from "./profile-hub";
import { loadSecretaryTodo } from "./secretary";
import { supabase } from "./supabase";

export type ProMenuBadge = "quotes" | "reviews" | "secretary" | "company";

export type ProMenu = {
  /** Nom sur la plaque. */
  company: string | null;
  position: TeamPosition;
  /** Ce que la plaque dit de la fiche publique : l'affaire du patron (ADR 0241). */
  visibility: {
    missing: VisibilityCondition[];
    availability: AvailabilityStatus;
    /** Fiche retirée du site public par l'équipe (`masque_public`, ADR 0387). */
    publicHidden: boolean;
  } | null;
  example: boolean;
  badges: Record<ProMenuBadge, number>;
};

/** Partie lue ici de la réponse de `pro_space_context` (ADR 0405). */
type Context = {
  equipe: unknown;
  artisan: {
    status: Parameters<typeof artisanVisibility>[0]["status"];
    connect_charges_enabled: boolean;
    paused: boolean;
    available_from: string | null;
    masque_public?: boolean;
  } | null;
  abonnement: { status: string; past_due_since: string | null } | null;
  documents: Parameters<typeof documentsToRenew>[0];
  absences: { starts_on: string; ends_on: string }[] | null;
};

/**
 * Menu ☰ de l'artisan (F-455), comme celui du site (ADR 0614) : le nom de l'entreprise, l'état de sa
 * fiche et ce qui attend dans chaque rubrique. Les demandes et les messages ont déjà leur compteur
 * (`useUnread`). Null : lecture impossible.
 */
export async function loadProMenu(): Promise<ProMenu | null> {
  if (examplesActive()) {
    const [hub, secretary] = await Promise.all([loadProfileHub(), loadSecretaryTodo()]);
    if (!hub) return null;
    return {
      company: hub.business.name,
      position: "patron",
      visibility: null,
      example: true,
      badges: {
        quotes: EXAMPLE_BADGES.quotes,
        reviews: EXAMPLE_BADGES.reviews,
        secretary: secretary?.count ?? 0,
        company: 0,
      },
    };
  }
  const { data } = await supabase.rpc("pro_space_context", {
    p_charter_version: CHARTER_VERSION,
    p_engagement_version: ENGAGEMENT_VERSION,
  });
  const context = data as Context | null;
  const team = parseTeamContext(context?.equipe ?? null);
  const artisan = context?.artisan;
  if (!context || !team || !artisan) return null;
  const { position } = team;
  const [chantiers, reviews, secretary] = await Promise.all([
    teamCan(position, "money") ? loadArtisanChantiers() : [],
    teamCan(position, "storefront") ? countReviewsToAnswer() : 0,
    teamCan(position, "secretary") ? loadSecretaryTodo() : null,
  ]);
  const subscription = context.abonnement;
  return {
    company: team.company,
    position,
    visibility:
      position === "patron"
        ? {
            missing: artisanVisibility({
              status: artisan.status,
              subscriptionActive: subscriptionGrantsAccess(
                (subscription?.status as SubscriptionStatus | undefined) ?? null,
                subscription?.past_due_since ?? null,
              ),
              connectChargesEnabled: artisan.connect_charges_enabled,
            }).missing,
            availability: availabilityStatus({
              paused: artisan.paused,
              availableFrom: artisan.available_from,
              absences: (context.absences ?? []).map((a) => ({
                startsOn: a.starts_on,
                endsOn: a.ends_on,
              })),
              today: parisToday(),
            }),
            publicHidden: artisan.masque_public === true,
          }
        : null,
    example: false,
    badges: {
      quotes: clientsAwaitingQuote(
        (chantiers ?? []).map((c) => ({ status: c.status, particulierId: c.particulier_id })),
      ),
      reviews,
      secretary: secretary?.count ?? 0,
      company: teamCan(position, "dossier") ? documentsToRenew(context.documents ?? []).length : 0,
    },
  };
}
