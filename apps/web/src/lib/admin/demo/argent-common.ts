import { PAGE_SIZE } from "../page-size";
import type { AdminSearch } from "../views/types";

/**
 * Outils communs aux vues de démonstration du groupe « argent » (ADR 0423) : formules, dates,
 * recherche et pagination, comme les lectures de `views/argent.ts`. Les instants suivent ceux des
 * autres groupes : jamais dans l'avenir, relatifs à maintenant.
 */

/** Formules des artisans fictifs : nom, prix mensuel HT (centimes) et demandes par mois. */
export const DEMO_PLANS = {
  base: { nom: "Base", prixCents: 15_000, demandesMois: 10 },
  premium: { nom: "Premium", prixCents: 35_000, demandesMois: 25 },
  entreprise: { nom: "Ultimate", prixCents: 95_000, demandesMois: null },
} as const;

/** Recherche de l'adresse, comme les lectures : texte sans espaces autour, sinon rien. */
export const queryOf = (search: AdminSearch) => search.q?.trim() || null;

/** Le texte cherché figure dans l'un des champs (sans tenir compte de la casse). */
export function matchesQuery(query: string | null, fields: readonly string[]): boolean {
  if (!query) return true;
  const needle = query.toLocaleLowerCase("fr");
  return fields.some((field) => field.toLocaleLowerCase("fr").includes(needle));
}

/** Une page de 50 lignes, comme les listes du back-office. */
export const pageOf = <T>(rows: readonly T[], page: number): T[] =>
  rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

const pad = (n: number) => String(n).padStart(2, "0");

/** Instant d'un jour AAAA-MM-JJ (ISO), à l'heure donnée. */
export const stamp = (day: string, hour = 10, minute = 0) =>
  `${day}T${pad(hour)}:${pad(minute)}:00.000Z`;

const DAY_MS = 86_400_000;

/** Instant décalé de `days` jours (négatif : avant). */
export const shiftDays = (iso: string, days: number) =>
  new Date(Date.parse(iso) + days * DAY_MS).toISOString();

/** Nombre de jours écoulés depuis un instant (négatif s'il est à venir). */
export const daysSince = (iso: string) => (Date.now() - Date.parse(iso)) / DAY_MS;
