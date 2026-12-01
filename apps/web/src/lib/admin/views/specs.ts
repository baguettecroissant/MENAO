import type { AdminViewSpec } from "./access";
import { argentSpecs } from "./specs-argent";
import { artisansSpecs } from "./specs-artisans";
import { equipeSpecs } from "./specs-equipe";
import { pilotageSpecs } from "./specs-pilotage";
import { suiviSpecs } from "./specs-suivi";

/**
 * Toutes les vues de l'administration (navigation sans serveur, ADR 0419), connues du navigateur
 * et du serveur : accès, fiche et paramètres d'adresse de chacune.
 */
export const ADMIN_VIEW_SPECS = {
  ...suiviSpecs,
  ...artisansSpecs,
  ...argentSpecs,
  ...equipeSpecs,
  ...pilotageSpecs,
} as const satisfies Record<string, AdminViewSpec>;

export type AdminViewKind = keyof typeof ADMIN_VIEW_SPECS;

export function isAdminViewKind(kind: string): kind is AdminViewKind {
  return Object.hasOwn(ADMIN_VIEW_SPECS, kind);
}

export const adminViewSpec = (kind: AdminViewKind): AdminViewSpec => ADMIN_VIEW_SPECS[kind];

/** Paramètres d'adresse, côté serveur (`searchParams`) ou navigateur (`URLSearchParams`). */
type SearchSource =
  Pick<URLSearchParams, "getAll"> | Readonly<Record<string, string | string[] | undefined>>;

function valuesOf(source: SearchSource, name: string): string[] {
  if (typeof (source as URLSearchParams).getAll === "function") {
    return (source as URLSearchParams).getAll(name);
  }
  const value = (source as Record<string, string | string[] | undefined>)[name];
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

/**
 * Paramètres d'adresse dont dépend une vue, sous une forme unique (`file=x&q=y`, dans l'ordre de
 * la vue) : même clé de cache pour la page du serveur et l'écran du navigateur. Comme
 * `searchParams` côté serveur, un paramètre répété ou vide n'est pas retenu.
 */
export function pickSearch(names: readonly string[] | undefined, source: SearchSource): string {
  const kept = new URLSearchParams();
  for (const name of names ?? []) {
    const values = valuesOf(source, name);
    if (values.length === 1 && values[0] !== "") kept.set(name, values[0] ?? "");
  }
  return kept.toString();
}

/** Paramètres retenus, tels que les reçoit la vue. */
export function parseSearch(search: string): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(search));
}
