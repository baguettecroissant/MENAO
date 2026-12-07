/**
 * Filtres de l'onglet Chantiers de l'artisan (lot 101, F-245, ADR 0443) : « En cours »,
 * « Aujourd'hui », « Attente client », « Travaux » et « Terminés ». Le compteur de chaque pastille
 * est le nombre de chantiers que le filtre affiche (fini le « 0 rendez-vous » d'un chiffre calculé
 * autrement que la liste).
 */
import { parisDateTime } from "./agenda";
import { isChantierFinished } from "./chantier-progress";
import type { ChantierStatus } from "./chantier-state";

export const CHANTIER_FILTERS = [
  "en_cours",
  "aujourdhui",
  "attente_client",
  "travaux",
  "termines",
] as const;
export type ChantierFilter = (typeof CHANTIER_FILTERS)[number];

export type FilterableChantier = {
  status: ChantierStatus;
  appointment_at: string | null;
  start_at: string | null;
};

/** Le client doit agir : signer le devis, payer l'acompte, réceptionner ou payer le solde. */
const WAITING_CLIENT: readonly ChantierStatus[] = [
  "devis_envoye",
  "devis_signe",
  "travaux_termines",
  "receptionne",
];
/** Travaux : de l'acompte payé à la levée des réserves, litige compris. */
const WORKS: readonly ChantierStatus[] = [
  "acompte_paye",
  "planifie",
  "en_cours",
  "reserves_a_lever",
  "en_litige",
];

const sameParisDay = (iso: string | null, today: string) =>
  iso !== null && Number.isFinite(Date.parse(iso)) && parisDateTime(new Date(iso)).date === today;

/**
 * Le chantier entre-t-il dans le filtre ? « Aujourd'hui » : rendez-vous ou démarrage du jour (heure
 * de Paris), ou travaux en cours.
 */
export function chantierMatchesFilter(
  c: FilterableChantier,
  filter: ChantierFilter,
  now: Date = new Date(),
): boolean {
  const finished = isChantierFinished(c.status);
  switch (filter) {
    case "en_cours":
      return !finished;
    case "aujourdhui": {
      if (finished) return false;
      const today = parisDateTime(now).date;
      return (
        c.status === "en_cours" ||
        (c.status === "rdv_planifie" && sameParisDay(c.appointment_at, today)) ||
        ((c.status === "planifie" || c.status === "acompte_paye") &&
          sameParisDay(c.start_at, today))
      );
    }
    case "attente_client":
      return WAITING_CLIENT.includes(c.status);
    case "travaux":
      return WORKS.includes(c.status);
    case "termines":
      return finished;
  }
}

/** Nombre de chantiers de chaque filtre, celui que la liste affiche. */
export function chantierFilterCounts(
  rows: readonly FilterableChantier[],
  now: Date = new Date(),
): Record<ChantierFilter, number> {
  return Object.fromEntries(
    CHANTIER_FILTERS.map((f) => [f, rows.filter((r) => chantierMatchesFilter(r, f, now)).length]),
  ) as Record<ChantierFilter, number>;
}
