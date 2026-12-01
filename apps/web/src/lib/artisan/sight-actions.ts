"use server";

import { refreshFiches, type FicheRef } from "./fiche-views-actions";
import { refreshMenuViews, type MenuViewName } from "./menu-views-actions";

/**
 * Ce dont le lien est à l'écran, lu d'avance en un seul aller-retour (ADR 0415, 0416) : fiches à
 * identifiant et vues des écrans moins visités (équipe, comptable…). Les actions du serveur
 * passent l'une après l'autre : une seule évite d'attendre derrière une autre.
 */
export async function refreshOnSight(fiches: readonly FicheRef[], views: readonly MenuViewName[]) {
  const [loadedFiches, loadedViews] = await Promise.all([
    fiches.length > 0 ? refreshFiches(fiches) : Promise.resolve({}),
    views.length > 0 ? refreshMenuViews(views) : Promise.resolve({}),
  ]);
  return { fiches: loadedFiches, views: loadedViews };
}
