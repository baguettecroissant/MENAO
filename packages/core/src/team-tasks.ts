/**
 * « À traiter » (ADR 0640) : une seule file pour toute l'équipe. Chaque chose à faire arrive dans sa
 * famille (un onglet) et n'est montrée qu'à ceux dont les droits couvrent sa rubrique. La base
 * (`team_tasks`) rend les éléments ; ici, les règles d'affichage : famille, ordre, urgence.
 */
import type { TeamRightKey } from "./team-rights";

export const TASK_FAMILIES = [
  "messages",
  "appels",
  "dossiers",
  "demandes",
  "litiges",
  "argent",
  "candidats",
  "technique",
] as const;
export type TaskFamily = (typeof TASK_FAMILIES)[number];

/** Droit d'agir qui ouvre la famille. */
export const TASK_FAMILY_RIGHT: Record<TaskFamily, TeamRightKey> = {
  messages: "clients",
  appels: "artisans",
  dossiers: "dossiers",
  demandes: "clients",
  litiges: "clients",
  argent: "argent",
  candidats: "commerciaux",
  technique: "reglages",
};

export const TASK_KINDS = [
  "ticket",
  "aide",
  "dossier",
  "document",
  "assurance",
  "controle",
  "demande",
  "abonnement",
  "paiement",
  "commission",
  "candidat",
  "notification",
] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

export type TaskRank = { dueAt: string | null; receivedAt: string };

const time = (iso: string | null) => (iso ? Date.parse(iso) : Number.POSITIVE_INFINITY);

/** Les plus pressés d'abord ; sans délai, les plus anciens d'abord, à la fin. */
export function byUrgency(a: TaskRank, b: TaskRank): number {
  const due = time(a.dueAt) - time(b.dueAt);
  return (Number.isNaN(due) ? 0 : due) || time(a.receivedAt) - time(b.receivedAt);
}

const HOUR = 3_600_000;
/** Il reste moins que cela : l'échéance passe en orange. */
export const TASK_SOON_HOURS = 6;

export type TaskUrgency = "retard" | "bientot" | "normal";

export function taskUrgency(dueAt: string | null, now: Date): TaskUrgency {
  if (!dueAt) return "normal";
  const left = Date.parse(dueAt) - now.getTime();
  if (left < 0) return "retard";
  return left <= TASK_SOON_HOURS * HOUR ? "bientot" : "normal";
}

/** Nombre d'éléments par famille, familles vides comprises. */
export function countByFamily(
  tasks: readonly { family: TaskFamily }[],
): Record<TaskFamily, number> {
  const counts = Object.fromEntries(TASK_FAMILIES.map((f) => [f, 0])) as Record<TaskFamily, number>;
  for (const { family } of tasks) counts[family] += 1;
  return counts;
}
