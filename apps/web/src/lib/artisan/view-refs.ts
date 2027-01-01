import { isSigningOut } from "@/lib/auth/signing-out";
import type { FicheRef, LoadedFiches, MenuViewName, MenuViews } from "./read-views";

export type { FicheRef, LoadedFiches, MenuViewName, MenuViews } from "./read-views";

/** Adresse de lecture des vues (`app/pro/(espace)/vues/route.ts`). */
export const PRO_VIEWS_PATH = "/pro/vues";

/** Ce que l'écran demande : vues du menu et fiches à identifiant. */
export type ProRefs = { views?: readonly MenuViewName[]; fiches?: readonly FicheRef[] };
export type LoadedProViews = { views: MenuViews; fiches: LoadedFiches };

/**
 * Lecture de vues par une simple requête (F-506, ADR 0665), comme dans les espaces client et
 * commercial. Par une action serveur, elles passaient l'une après l'autre dans la file de Next :
 * « Mon entreprise », ouverte juste après la connexion, attendait la lecture d'avance de tout le menu.
 */
export async function fetchProViews(refs: ProRefs): Promise<LoadedProViews> {
  const response = await fetch(PRO_VIEWS_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(refs),
    cache: "no-store",
  });
  // Session expirée, compte suspendu, charte à signer : la page rechargée mène où il faut. Pas
  // pendant une déconnexion (F-326).
  if (response.redirected) {
    if (!isSigningOut()) window.location.reload();
    throw new Error("Session expirée");
  }
  if (!response.ok) throw new Error(`Lecture impossible (${response.status})`);
  return (await response.json()) as LoadedProViews;
}

/** Lecture d'une vue du menu, partagée par son écran et la lecture d'avance. */
export const readView = async <Name extends MenuViewName>(name: Name) => {
  const { views } = await fetchProViews({ views: [name] });
  const view = views[name];
  // Droit retiré à cette place dans l'équipe depuis l'ouverture de l'espace.
  if (view === undefined) throw new Error("Vue réservée");
  return view as NonNullable<MenuViews[Name]>;
};
