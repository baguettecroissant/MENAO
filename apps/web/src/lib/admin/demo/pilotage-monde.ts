import type { TeamRole } from "../guard";
import { demoId } from "./world";

/**
 * Équipe MENAO du mode démonstration (ADR 0423), commune aux écrans du groupe « pilotage » :
 * réglages (onglet Équipe), lancement (comptes reliés), journal d'audit (auteurs). Personnes
 * inventées, adresses en example.test ; rien ne vient de la base.
 */

export type DemoStaff = {
  n: number;
  id: string;
  prenom: string;
  /** Initiale du nom (« V. »). */
  nom: string;
  /** « Antoine V. » */
  fullName: string;
  email: string;
  role: TeamRole;
  doubleAuth: boolean;
  /** Dernière connexion, en minutes avant maintenant ; null : invitation jamais ouverte. */
  lastSeenMinutes: number | null;
  /** Invitation envoyée, en jours avant maintenant. */
  invitedDays: number;
};

const staff = (
  n: number,
  prenom: string,
  initial: string,
  role: TeamRole,
  doubleAuth: boolean,
  lastSeenMinutes: number | null,
  invitedDays: number,
): DemoStaff => ({
  n,
  id: demoId("94", n),
  prenom,
  nom: `${initial}.`,
  fullName: `${prenom} ${initial}.`,
  email: `equipe${n}@example.test`,
  role,
  doubleAuth,
  lastSeenMinutes,
  invitedDays,
});

/**
 * Les six membres fictifs : deux admins (le premier tient la démonstration : « Vous »), deux
 * personnes au support (dont une sans double authentification) et deux à la vérification (dont une
 * invitation pas encore ouverte).
 */
export function demoStaff(): DemoStaff[] {
  return [
    staff(1, "Antoine", "V", "admin", true, 4, 120),
    staff(2, "Margaux", "S", "admin", true, 95, 118),
    staff(3, "Jeanne", "H", "support", true, 38, 74),
    staff(4, "Florian", "C", "support", false, 60 * 26, 41),
    staff(5, "Lucie", "F", "verification", true, 60 * 3, 33),
    staff(6, "Samuel", "K", "verification", false, null, 2),
  ];
}

/** Nom d'un membre de l'équipe par son numéro (« Antoine V. »). */
export const demoStaffName = (n: number) =>
  demoStaff().find((member) => member.n === n)?.fullName ?? "Équipe MENAO";

/** Le texte cherché figure dans l'un des champs (sans tenir compte de la casse), comme `ilike`. */
export function demoMatches(query: string | null, fields: readonly (string | null)[]): boolean {
  if (!query) return true;
  const needle = query.toLocaleLowerCase("fr");
  return fields.some((field) => field?.toLocaleLowerCase("fr").includes(needle));
}
