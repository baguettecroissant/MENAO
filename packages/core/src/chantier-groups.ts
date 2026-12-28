/**
 * Liste des chantiers de l'artisan rangée par « qui doit agir » (F-454, ADR 0616) : à lui de jouer
 * (avec le geste à faire), en cours et à venir, on attend le client, terminés. Même règle sur le
 * site et dans l'application.
 */
import { isChantierFinished } from "./chantier-progress";
import type { ChantierStatus } from "./chantier-state";
import { worksUnderway } from "./list-figures";

export const CHANTIER_GROUPS = ["a_vous", "en_cours", "attente_client", "termines"] as const;
export type ChantierGroup = (typeof CHANTIER_GROUPS)[number];

/** Le geste attendu de l'artisan. */
export type ChantierTask =
  | "faire_devis"
  | "revoir_devis"
  | "fixer_date"
  | "declarer_fin"
  | "lever_reserves"
  | "noter_reception";

export type GroupableChantier = {
  status: ChantierStatus;
  appointment_at: string | null;
  start_at: string | null;
  works_end_at?: string | null;
  /** « client » : client du carnet, sans compte MENAO : l'artisan note lui-même la réception. */
  origin?: string | null;
};

/** Ce que l'artisan doit faire maintenant sur ce chantier ; null s'il n'a rien à faire. */
export function chantierTask(c: GroupableChantier, now: Date = new Date()): ChantierTask | null {
  switch (c.status) {
    case "rdv_planifie":
      // Visite passée, ou client du carnet sans visite : le devis reste à faire.
      return c.appointment_at === null
        ? c.origin === "client"
          ? "faire_devis"
          : null
        : Date.parse(c.appointment_at) < now.getTime()
          ? "faire_devis"
          : null;
    case "devis_en_revision":
      return "revoir_devis";
    case "acompte_paye":
      return "fixer_date";
    case "planifie":
      return c.start_at === null ? "fixer_date" : null;
    case "en_cours":
      // Dernier jour posé arrivé ; sans jours posés, le chantier est simplement en cours.
      return c.works_end_at && !worksUnderway(c.works_end_at, now) ? "declarer_fin" : null;
    case "reserves_a_lever":
      return "lever_reserves";
    case "travaux_termines":
      return c.origin === "client" ? "noter_reception" : null;
    default:
      return null;
  }
}

const WAITING_CLIENT: readonly ChantierStatus[] = [
  "devis_envoye",
  "devis_signe",
  "travaux_termines",
  "receptionne",
];

/** `can` : gestes permis par la place dans l'équipe (tous par défaut). */
export function chantierGroup(
  c: GroupableChantier,
  now: Date = new Date(),
  can: (task: ChantierTask) => boolean = () => true,
): ChantierGroup {
  if (isChantierFinished(c.status)) return "termines";
  const task = chantierTask(c, now);
  if (task && can(task)) return "a_vous";
  return WAITING_CLIENT.includes(c.status) ? "attente_client" : "en_cours";
}

/** Chantiers de chaque groupe, dans l'ordre reçu ; en cours : la prochaine date d'abord. */
export function groupChantiers<T extends GroupableChantier>(
  rows: readonly T[],
  now: Date = new Date(),
  can?: (task: ChantierTask) => boolean,
): Record<ChantierGroup, T[]> {
  const groups: Record<ChantierGroup, T[]> = {
    a_vous: [],
    en_cours: [],
    attente_client: [],
    termines: [],
  };
  for (const row of rows) groups[chantierGroup(row, now, can)].push(row);
  // Travaux commencés en tête, puis par date de visite ou de démarrage ; sans date, à la fin.
  const at = (c: T) =>
    c.status === "en_cours" || c.status === "en_litige"
      ? 0
      : Date.parse((c.status === "rdv_planifie" ? c.appointment_at : c.start_at) ?? "") ||
        Number.MAX_SAFE_INTEGER;
  groups.en_cours.sort((a, b) => at(a) - at(b));
  return groups;
}
