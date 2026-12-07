"use server";

import { teamCan, type TeamPermission } from "@menao/core";
import { loadLibraryPageView } from "./library-page-view";
import {
  loadAgendaFrame,
  loadGradeView,
  loadReviewsView,
  loadSecretaryView,
  loadStorefrontProfileView,
} from "./menu-views";
import { loadShareView } from "./share-view";
import { loadCompanyView } from "./company-view";
import { requireProSpace } from "./space";
import {
  loadAccountantView,
  loadAvailabilityView,
  loadTeamView,
  loadTendersView,
} from "./space-views";

/**
 * Lecture des vues du menu pour les écrans du navigateur (navigation sans serveur, ADR 0414).
 * Chaque vue vérifie les droits comme sa page (compte, RLS, place dans l'équipe).
 */
export async function refreshAgendaFrame() {
  return loadAgendaFrame();
}

export async function refreshSecretaryView() {
  return loadSecretaryView();
}

export async function refreshStorefrontProfileView() {
  return loadStorefrontProfileView();
}

export async function refreshReviewsView() {
  return loadReviewsView();
}

export async function refreshGradeView() {
  return loadGradeView();
}

/** Ma vitrine › « Partager » (lot 104, ADR 0447). */
export async function refreshShareView() {
  return loadShareView();
}

/** « Mon entreprise » (lot 104, ADR 0447). */
export async function refreshCompanyView() {
  return loadCompanyView();
}

/** Vues lues d'avance en une fois, par nom, avec le droit que chacune demande. */
const VIEW_PERMISSIONS = {
  agenda: null,
  secretaire: "secretary",
  fiche: "storefront",
  avis: "storefront",
  grade: "storefront",
  partager: "storefront",
  bibliotheque: "money",
  entreprise: null,
  // Lot C (ADR 0416) : lues quand leur lien est à l'écran.
  equipe: "team",
  comptable: "accounting",
  disponibilites: "agenda",
  "appels-offres": "requests",
} as const satisfies Record<string, TeamPermission | null>;

export type MenuViewName = keyof typeof VIEW_PERMISSIONS;

const LOADERS = {
  agenda: loadAgendaFrame,
  secretaire: loadSecretaryView,
  fiche: loadStorefrontProfileView,
  avis: loadReviewsView,
  grade: loadGradeView,
  partager: loadShareView,
  bibliotheque: async () => {
    const { supabase, artisanId } = await requireProSpace();
    return loadLibraryPageView(supabase, artisanId);
  },
  entreprise: loadCompanyView,
  equipe: loadTeamView,
  comptable: loadAccountantView,
  disponibilites: loadAvailabilityView,
  "appels-offres": loadTendersView,
} satisfies Record<MenuViewName, () => Promise<unknown>>;

/** Vues lues, par nom (absentes si refusées à la place dans l'équipe). */
export type MenuViews = Partial<{
  [Name in MenuViewName]: Awaited<ReturnType<(typeof LOADERS)[Name]>>;
}>;

/**
 * Plusieurs vues en un seul aller-retour (ADR 0414) : le navigateur les range dans son cache, pour
 * que chaque écran s'ouvre sans attente. Les vues refusées à la place dans l'équipe ne sont pas
 * lues.
 */
export async function refreshMenuViews(names: readonly MenuViewName[]): Promise<MenuViews> {
  const { teamPosition } = await requireProSpace();
  const wanted = [...new Set(names)].filter((name) => {
    if (!Object.hasOwn(VIEW_PERMISSIONS, name)) return false;
    const permission = VIEW_PERMISSIONS[name];
    return permission === null || teamCan(teamPosition, permission);
  });
  const loaded = await Promise.all(
    wanted.map(async (name) => [name, await LOADERS[name]()] as const),
  );
  return Object.fromEntries(loaded) as MenuViews;
}
