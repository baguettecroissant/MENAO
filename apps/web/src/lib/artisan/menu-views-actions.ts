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
import { loadProfileHubView } from "./profile-hub-view";
import { requireProSpace } from "./space";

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

/** Vues lues d'avance en une fois, par nom, avec le droit que chacune demande. */
const VIEW_PERMISSIONS = {
  agenda: null,
  secretaire: "secretary",
  fiche: "storefront",
  avis: "storefront",
  grade: "storefront",
  bibliotheque: "money",
  profil: null,
} as const satisfies Record<string, TeamPermission | null>;

export type MenuViewName = keyof typeof VIEW_PERMISSIONS;

/**
 * Toutes les vues du menu en un seul aller-retour (ADR 0414) : le navigateur les range dans son
 * cache une fois l'espace affiché, pour que chaque écran s'ouvre sans attente. Les vues refusées
 * à la place dans l'équipe ne sont pas lues.
 */
export async function refreshMenuViews(names: readonly MenuViewName[]) {
  const { supabase, artisanId, teamPosition } = await requireProSpace();
  const wanted = new Set(
    names.filter((name) => {
      if (!Object.hasOwn(VIEW_PERMISSIONS, name)) return false;
      const permission = VIEW_PERMISSIONS[name];
      return permission === null || teamCan(teamPosition, permission);
    }),
  );
  const load = <T>(name: MenuViewName, loader: () => Promise<T>) =>
    wanted.has(name) ? loader() : Promise.resolve(undefined);
  const [agenda, secretaire, fiche, avis, grade, bibliotheque, profil] = await Promise.all([
    load("agenda", loadAgendaFrame),
    load("secretaire", loadSecretaryView),
    load("fiche", loadStorefrontProfileView),
    load("avis", loadReviewsView),
    load("grade", loadGradeView),
    load("bibliotheque", () => loadLibraryPageView(supabase, artisanId)),
    load("profil", loadProfileHubView),
  ]);
  return { agenda, secretaire, fiche, avis, grade, bibliotheque, profil };
}
