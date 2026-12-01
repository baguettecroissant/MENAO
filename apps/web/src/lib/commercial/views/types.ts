import type { getCommercialSpace } from "../space";

/** Espace du commercial connecté (ou de la démo), tel que le lisent les pages. */
export type CommercialSpace = Awaited<ReturnType<typeof getCommercialSpace>>;

/**
 * Lecture d'un écran de l'espace commercial (navigation sans serveur, ADR 0418) : mêmes requêtes
 * que la page du serveur. `param` vaut le `[id]` ou le `[slug]` de l'adresse, pour une fiche.
 * La vue doit passer en JSON : ni `Date`, ni `Map`, ni `Set`, ni `undefined` utile.
 */
export type CommercialLoader = (
  space: CommercialSpace,
  param: string | undefined,
) => Promise<unknown>;

/** Paramètre attendu par une vue : aucun, un identifiant ou un nom court. */
export type CommercialParam = "id" | "slug";
