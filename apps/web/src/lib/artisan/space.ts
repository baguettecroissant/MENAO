import "server-only";
import {
  SECRETARY_TODO_OUTCOMES,
  CHARTER_VERSION,
  ENGAGEMENT_VERSION,
  artisanVisibility,
  availabilityStatus,
  clientsAwaitingQuote,
  documentsToRenew as toRenew,
  homePathForRole,
  parisToday,
  parseTeamContext,
  requestsAwaitingAnswer,
  roleFromAppMetadata,
  sessionRoleOutdated,
  spaceExamplesShown,
  subscriptionGrantsAccess,
  teamCan,
  type ChantierStatus,
  type SecretaryVoiceKey,
  type SubscriptionStatus,
  type TeamContext,
  type TeamPermission,
} from "@menao/core";
import { redirect } from "next/navigation";
import { cache } from "react";
import { fr } from "@/i18n/fr";
import { paymentsOpen } from "@/lib/launch";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";
import type { DashboardSpace } from "./dashboard-data";
import { mustRead } from "@/lib/supabase/must-read";

/**
 * Place de l'utilisateur dans une entreprise (F-89, ADR 0240) : patron (titulaire de la fiche) ou
 * membre de son équipe, accès suspendu compris. Null : pas de fiche artisan. Mis en cache pour la
 * durée de la requête.
 */
export const teamContext = cache(async (): Promise<TeamContext | null> => {
  const supabase = await createClient();
  return parseTeamContext(await mustRead(() => supabase.rpc("my_team_context")));
});

/** Compte vu par les écrans du navigateur : l'accueil, plus l'entreprise et la date du jour. */
export type ProSpaceInfo = DashboardSpace & {
  /** Logiciel seul (F-515) ; null pour un artisan qui reçoit des demandes. */
  software: SoftwareSpace | null;
  /** À qui appartient la mémoire des écrans gardée sur l'appareil (F-506). */
  owner: string;
  company: string | null;
  today: string;
  /** L'assistant choisi (F-459) ; null : aucun choix, Manon. */
  assistant: SecretaryVoiceKey | null;
};

export type SoftwareSpace = { options: string[]; active: boolean; unpaid: boolean };

/** Réponse de `pro_space_context` (ADR 0405). */
type ProSpaceContext = {
  equipe: unknown;
  artisan: {
    id: string;
    status: string;
    suspension_reason: string | null;
    radiation_reason: string | null;
    connect_charges_enabled: boolean;
    paused: boolean;
    available_from: string | null;
    examples_hidden_at: string | null;
    /** Fiche retirée du site public par l'équipe (ADR 0387) ; absente avant l'ADR 0465. */
    masque_public?: boolean;
    /** Logiciel seul (F-515) ; absent avant l'ADR 0674. */
    logiciel?: { options: string[]; actif: boolean; impaye: boolean } | null;
  } | null;
  charte: boolean;
  profil: {
    first_name: string | null;
    last_name: string | null;
    avatar_path: string | null;
  } | null;
  abonnement: { status: string; past_due_since: string | null } | null;
  documents: { type: string; status: string; date_fin: string | null }[];
  absences: { id: string; starts_on: string; ends_on: string; label: string | null }[];
};

/**
 * Espace pro (tableau de bord, demandes, chantiers) : artisans validés (ou suspendus et radiés, qui
 * gardent l'accès à leurs chantiers). Les autres artisans finissent leur inscription. Charte qualité en
 * vigueur signée d'abord (ADR 0109). Mis en cache pour la durée de la requête, partagé entre le
 * layout et les pages.
 */
export const requireProSpace = cache(async () => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth || auth.claims.is_anonymous) redirect("/connexion?next=/pro/tableau-de-bord");
  const role = roleFromAppMetadata(auth.claims.app_metadata);
  if (role === "artisan_en_attente") {
    // Dossier validé depuis l'ouverture de la session (ADR 0371) : le jeton a gardé l'ancien rôle,
    // on le renouvelle au lieu de renvoyer l'artisan vers son inscription.
    const own = await mustRead(() =>
      supabase.from("artisans").select("status").eq("user_id", auth.claims.sub).maybeSingle(),
    );
    redirect(
      sessionRoleOutdated(role, own?.status ?? null)
        ? "/auth/rafraichir?next=/pro/tableau-de-bord"
        : "/pro/onboarding",
    );
  }
  if (role !== "artisan") redirect(homePathForRole(role) as AnyRoute);

  // Tout le compte en un seul aller-retour (ADR 0405) : place dans l'équipe (F-89, ADR 0240),
  // fiche, charte en vigueur (ADR 0117), profil, abonnement, documents, absences à venir.
  const today = parisToday();
  // Une panne passagère ne renvoie jamais un artisan validé vers son inscription (F-406).
  const raw = await mustRead(() =>
    supabase.rpc("pro_space_context", {
      p_charter_version: CHARTER_VERSION,
      p_engagement_version: ENGAGEMENT_VERSION,
    }),
  );
  const ctx = (raw ?? null) as ProSpaceContext | null;
  const team = parseTeamContext(ctx?.equipe ?? null);
  if (team?.suspended) redirect("/pro/acces-suspendu");
  const artisan = ctx?.artisan ?? null;
  // Un artisan radié garde, comme un suspendu, l'accès à ses chantiers et factures (ADR 0114).
  if (
    !team ||
    !artisan ||
    (artisan.status !== "valide" && artisan.status !== "suspendu" && artisan.status !== "radie")
  ) {
    // Un membre n'a pas d'inscription à finir : seul le patron la reprend.
    redirect(team && team.position !== "patron" ? "/pro/acces-suspendu" : "/pro/onboarding");
  }
  // Charte ou engagement en vigueur pas encore signés par le patron : signature d'abord.
  if (!ctx?.charte) redirect("/pro/charte");
  const profile = ctx.profil;
  const subscription = ctx.abonnement;
  const documents = ctx.documents;
  const absences = ctx.absences;
  const upcomingAbsences = (absences ?? []).map((a) => ({
    id: a.id,
    startsOn: a.starts_on,
    endsOn: a.ends_on,
    label: a.label,
  }));
  // F-51 : documents surveillés arrivant à échéance (ou expirés) sans renouvellement déposé.
  // Logiciel seul (F-515) : ni demandes, ni fiche publique ; seule la décennale sert, aux devis.
  const software: SoftwareSpace | null = artisan.logiciel
    ? {
        options: artisan.logiciel.options,
        active: artisan.logiciel.actif,
        unpaid: artisan.logiciel.impaye,
      }
    : null;
  const documentsToRenew = toRenew(documents ?? []).filter(
    (type) => !software || type === "decennale",
  );
  // Attestation URSSAF demandée depuis le 17 octobre 2026 (ADR 0115) : un artisan validé avant
  // n'est pas suspendu, il est invité à l'ajouter.
  const urssafMissing = !software && !documents?.some((d) => d.type === "urssaf");

  return {
    supabase,
    userId: auth.claims.sub,
    artisanId: artisan.id,
    /** Place dans l'entreprise : patron, chef d'équipe ou ouvrier (ADR 0240). */
    teamPosition: team.position,
    company: team.company,
    assistant: team.assistant,
    software,
    status: artisan.status,
    suspensionReason: artisan.suspension_reason,
    radiationReason: artisan.radiation_reason,
    documentsToRenew,
    urssafMissing,
    firstName: profile?.first_name ?? null,
    lastName: profile?.last_name ?? null,
    avatarUrl: profile?.avatar_path
      ? supabase.storage.from("avatars").getPublicUrl(profile.avatar_path).data.publicUrl
      : null,
    visibility: artisanVisibility({
      status: artisan.status,
      subscriptionActive: subscriptionGrantsAccess(
        (subscription?.status as SubscriptionStatus | undefined) ?? null,
        subscription?.past_due_since ?? null,
      ),
      connectChargesEnabled: artisan.connect_charges_enabled,
    }),
    today,
    // Logiciel seul : pas d'exemples, ils montrent des demandes qu'il ne reçoit pas.
    examplesHiddenAt: artisan.examples_hidden_at ?? (software ? today : null),
    /**
     * Fiche retirée du site public par l'équipe (`masque_public`, ADR 0387) : son adresse mène à
     * une page introuvable, même visible par ailleurs (point 130 du test de A à Z).
     */
    publicHidden: artisan.masque_public === true,
    paused: artisan.paused,
    availableFrom: artisan.available_from,
    absences: upcomingAbsences,
    availability: availabilityStatus({
      paused: artisan.paused,
      availableFrom: artisan.available_from,
      absences: upcomingAbsences,
      today,
    }),
  };
});

/**
 * Ce que les écrans du navigateur savent du compte (navigation sans serveur, ADR 0413) : lu une
 * fois par la coque de l'espace, valable pour tous les écrans.
 */
export const proSpaceInfo = cache(async (): Promise<ProSpaceInfo> => {
  const space = await requireProSpace();
  const onboarding = fr.pro.onboarding;
  return {
    owner: `pro:${space.userId}:${space.artisanId}:${space.teamPosition}`,
    artisanId: space.artisanId,
    teamPosition: space.teamPosition,
    examplesHiddenAt: space.examplesHiddenAt,
    firstName: space.firstName,
    company: space.company,
    today: space.today,
    assistant: space.assistant,
    // Carte « Une photo rassure… » : elle mène à la fiche publique, réservée au patron (F-267).
    missingPhoto: !space.software && teamCan(space.teamPosition, "storefront") && !space.avatarUrl,
    visible: space.software !== null || space.visibility.visible,
    software: space.software,
    paymentsMissing: space.visibility.missing.includes("paiements"),
    status: space.status,
    documentsToRenew: space.documentsToRenew,
    urssafMissing: space.urssafMissing,
    // Alertes du dossier (suspension, radiation), déjà rédigées.
    notices: [
      ...(space.status === "radie" ? [onboarding.status.radie(space.radiationReason)] : []),
      ...(space.status === "suspendu"
        ? [
            space.suspensionReason === "documents_expires"
              ? onboarding.status.suspenduDocuments
              : onboarding.status.suspendu,
          ]
        : []),
    ],
    paymentsOpen,
  };
});

/**
 * Page réservée à certaines places de l'équipe (ADR 0241) : demandes, argent, vitrine, export
 * comptable… Les autres reviennent à l'accueil (la base refuse de toute façon leurs données).
 */
export async function requireTeamPermission(permission: TeamPermission) {
  const space = await requireProSpace();
  if (!teamCan(space.teamPosition, permission)) redirect("/pro/tableau-de-bord");
  return space;
}

/** Page sans objet avec le logiciel seul (F-515) : demandes de particuliers, fiche publique. */
export async function requireJobsSpace(permission: TeamPermission) {
  const space = await requireTeamPermission(permission);
  if (space.software) redirect("/pro/tableau-de-bord");
  return space;
}

/** Demandes reçues et chantiers de l'artisan, partagés entre la coque et le tableau de bord. */
export const artisanActivity = cache(async () => {
  const { supabase } = await requireProSpace();
  // Une panne passagère ne doit jamais s'afficher « 0 demande » (F-406).
  const [inbox, chantiers] = await Promise.all([
    mustRead(() => supabase.rpc("artisan_inbox")),
    mustRead(() => supabase.rpc("artisan_chantiers")),
  ]);
  return { inbox: inbox ?? [], chantiers: chantiers ?? [] };
});

/**
 * Exemples dans l'espace (ADR 0184) : tant que l'artisan n'a reçu aucune demande ni aucun chantier
 * et ne les a pas masqués.
 */
export const spaceExamples = cache(async () => {
  const [space, { inbox, chantiers }] = await Promise.all([requireProSpace(), artisanActivity()]);
  // Exemples pour le patron seulement : un ouvrier sans chantier attribué n'est pas un nouvel inscrit.
  if (space.teamPosition !== "patron" || space.software) return false;
  return spaceExamplesShown({
    requests: inbox.length,
    chantiers: chantiers.length,
    hiddenAt: space.examplesHiddenAt,
  });
});

/**
 * Coque de l'espace pro (ADR 0035) : compte et visibilité de l'artisan (statut de disponibilité,
 * F-44). Rapide : lu avec le reste du compte, sans attendre les compteurs (ADR 0404).
 */
export const proShellFrame = cache(async () => {
  const space = await requireProSpace();
  return {
    account: {
      firstName: space.firstName,
      lastName: space.lastName,
      avatarUrl: space.avatarUrl,
      role: "artisan" as const,
      // Rubriques du menu selon la place dans l'entreprise (ADR 0241).
      teamPosition: space.teamPosition,
      software: space.software,
    },
    // Visibilité de la fiche (abonnement, paiements en ligne) : l'affaire du patron (ADR 0241).
    visibility:
      space.teamPosition === "patron" && !space.software
        ? {
            ...space.visibility,
            availability: space.availability,
            publicHidden: space.publicHidden,
          }
        : null,
  };
});

/**
 * Compteurs du menu de l'espace pro (demandes à traiter, clients en attente de devis, messages
 * non lus, avis sans réponse, appels de la secrétaire). Envoyés après la page : elle s'affiche
 * sans les attendre, les pastilles arrivent un instant plus tard (ADR 0404).
 */
export const proShellBadges = cache(async () => {
  const space = await requireProSpace();
  const [
    { inbox, chantiers },
    { data: unread },
    { count: reviewsToAnswer },
    { count: secretaryToHandle },
  ] = await Promise.all([
    // Lecture impossible : pas de pastille, la page dit elle-même l'erreur.
    artisanActivity().catch(() => ({ inbox: [], chantiers: [] })),
    space.supabase.rpc("my_unread_messages"),
    // Avis publiés sans réponse de l'artisan (F-28).
    space.supabase
      .from("reviews")
      .select("id", { count: "exact", head: true })
      .eq("artisan_id", space.artisanId)
      .eq("status", "publie")
      .is("reply", null),
    // Appels pris par la secrétaire, pas encore traités (ADR 0244, fiche d'appel F-276).
    teamCan(space.teamPosition, "secretary")
      ? space.supabase
          .from("secretary_calls")
          .select("id", { count: "exact", head: true })
          .eq("artisan_id", space.artisanId)
          .is("done_at", null)
          .in("outcome", [...SECRETARY_TODO_OUTCOMES])
      : Promise.resolve({ count: 0 }),
  ]);
  return {
    requests: requestsAwaitingAnswer(inbox, new Date()).length,
    quotes: clientsAwaitingQuote(
      chantiers.map((c) => ({
        status: c.status as ChantierStatus,
        particulierId: c.particulier_id,
      })),
    ),
    messages: unread ?? 0,
    reviews: reviewsToAnswer ?? 0,
    secretary: secretaryToHandle ?? 0,
    // « Mon entreprise » (ADR 0447) : documents à renouveler, pour qui gère le dossier.
    company: teamCan(space.teamPosition, "dossier") ? space.documentsToRenew.length : 0,
  };
});

/** Coque complète (compte, compteurs, visibilité), pour qui a besoin de tout à la fois. */
export const getProShell = cache(async () => {
  const [frame, badges] = await Promise.all([proShellFrame(), proShellBadges()]);
  return { ...frame, badges };
});
