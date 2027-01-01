import "server-only";
import { artisansLoaders, artisansParams } from "./artisans";
import { demarrerLoaders, demarrerParams } from "./demarrer";
import { equipeLoaders } from "./equipe";
import { journeeLoaders, journeeParams } from "./journee";
import { livreLoaders } from "./livre";
import { outilsLoaders } from "./outils";
import { planningLoaders } from "./planning";
import { presentationLoaders } from "./presentation";
import { resultatsLoaders, resultatsParams } from "./resultats";
import { terrainLoaders, terrainParams } from "./terrain";
import type { CommercialParam, CommercialSpace } from "./types";

/** Toutes les vues de l'espace commercial, par nom (ADR 0418). */
export const COMMERCIAL_LOADERS = {
  ...terrainLoaders,
  ...resultatsLoaders,
  ...outilsLoaders,
  ...journeeLoaders,
  ...planningLoaders,
  ...livreLoaders,
  ...presentationLoaders,
  ...equipeLoaders,
  ...demarrerLoaders,
  ...artisansLoaders,
};

export type CommercialViewKind = keyof typeof COMMERCIAL_LOADERS;

export type CommercialViews = {
  [K in CommercialViewKind]: Awaited<ReturnType<(typeof COMMERCIAL_LOADERS)[K]>>;
};

/** Paramètre d'adresse de chaque fiche ; les autres vues n'en prennent pas. */
export const COMMERCIAL_PARAMS: Partial<Record<CommercialViewKind, CommercialParam>> = {
  ...terrainParams,
  ...resultatsParams,
  ...journeeParams,
  ...demarrerParams,
  ...artisansParams,
};

export function isCommercialViewKind(kind: string): kind is CommercialViewKind {
  return Object.hasOwn(COMMERCIAL_LOADERS, kind);
}

export function loadCommercialView<K extends CommercialViewKind>(
  space: CommercialSpace,
  kind: K,
  param?: string,
): Promise<CommercialViews[K]> {
  const load = COMMERCIAL_LOADERS[kind] as (
    space: CommercialSpace,
    param: string | undefined,
  ) => Promise<CommercialViews[K]>;
  return load(space, param);
}
