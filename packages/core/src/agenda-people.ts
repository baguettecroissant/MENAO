/**
 * Agenda d'une entreprise à plusieurs (F-203, F-493, ADR 0654) : « Toute l'entreprise », « Mes
 * rendez-vous » ou une personne de l'équipe. Les écrans du site et de l'application s'en servent.
 */
import type { AgendaItem } from "./agenda";
import { isTeamRole, type TeamPosition, type TeamRole } from "./team";

export type AgendaTeam = {
  patron: { userId: string; name: string };
  members: { userId: string; name: string; role: TeamRole }[];
  /** Chantier → membres attribués. */
  assignments: Record<string, string[]>;
  /** Compte connecté : « Mes rendez-vous ». */
  selfId: string | null;
};

export type AgendaPerson = {
  key: string;
  /** Prénom ; vide : la place dans l'équipe sert de nom. */
  name: string;
  role: TeamPosition;
  self: boolean;
  has: (item: Pick<AgendaItem, "kind" | "chantierId">) => boolean;
};

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown) => (typeof v === "string" ? v : "");

/** Équipe lue dans `artisan_agenda_context()` ; null pour un ouvrier ou un patron seul. */
export function parseAgendaTeam(context: unknown, selfId: string | null): AgendaTeam | null {
  const equipe = obj(obj(context).equipe);
  const patron = obj(equipe.patron);
  if (!text(patron.user_id)) return null;
  const members = list(equipe.membres).flatMap((row) => {
    const m = obj(row);
    return text(m.user_id) && isTeamRole(m.role)
      ? [{ userId: text(m.user_id), name: text(m.prenom), role: m.role }]
      : [];
  });
  if (members.length === 0) return null;
  const assignments: Record<string, string[]> = {};
  for (const row of list(equipe.attributions)) {
    const a = obj(row);
    const chantier = text(a.chantier_id);
    if (!chantier || !text(a.user_id)) continue;
    (assignments[chantier] ??= []).push(text(a.user_id));
  }
  return {
    patron: { userId: text(patron.user_id), name: text(patron.prenom) },
    members,
    assignments,
    selfId,
  };
}

/** Visite, démarrage ou jour de travaux : ce qui s'attribue à une personne de l'équipe. */
const isWork = (item: Pick<AgendaItem, "kind">) =>
  item.kind === "chantier" || item.kind === "demarrage" || item.kind === "visite";

/**
 * Le patron d'abord (ses créneaux, et tout ce qui n'est attribué à personne), puis chaque membre
 * (les chantiers qui lui sont attribués).
 */
export function agendaPeople(team: AgendaTeam): AgendaPerson[] {
  const assigned = (chantierId: string | null) =>
    (chantierId && team.assignments[chantierId]) || [];
  return [
    {
      key: team.patron.userId,
      name: team.patron.name,
      role: "patron",
      self: team.patron.userId === team.selfId,
      has: (item) => !isWork(item) || assigned(item.chantierId).length === 0,
    },
    ...team.members.map((m): AgendaPerson => ({
      key: m.userId,
      name: m.name,
      role: m.role,
      self: m.userId === team.selfId,
      has: (item) => isWork(item) && assigned(item.chantierId).includes(m.userId),
    })),
  ];
}

/** Choix gardé sur l'appareil : « moi », une personne de l'équipe, ou vide pour toute l'entreprise. */
export const AGENDA_MINE = "moi";

/** Personne choisie ; null : toute l'entreprise (choix vide, ou personne partie de l'équipe). */
export function agendaPersonFor(
  people: readonly AgendaPerson[] | null,
  choice: string | null | undefined,
): AgendaPerson | null {
  if (!people || !choice) return null;
  return people.find((p) => (choice === AGENDA_MINE ? p.self : p.key === choice)) ?? null;
}
