/**
 * Droits de l'équipe MENAO dans l'administration (ADR 0640) : par rôle, un niveau pour chaque
 * rubrique (rien, voir, agir) et cinq gestes graves réglés à part. Ces valeurs sont celles de
 * départ ; la base garde les valeurs en vigueur (`team_rights`), que la direction change d'un clic.
 */
import type { MenaoRole } from "./roles";

export const TEAM_SECTIONS = [
  "artisans",
  "clients",
  "croissance",
  "commerciaux",
  "argent",
  "reglages",
] as const;
export type TeamSection = (typeof TEAM_SECTIONS)[number];

/** Gestes graves : valider un dossier, trancher un litige, retirer un artisan, bloquer ou effacer
 * un compte, voir les coordonnées bancaires. Permis ou non, sans niveau « voir ». */
export const TEAM_GESTURES = ["dossiers", "litiges", "retrait", "comptes", "banque"] as const;
export type TeamGesture = (typeof TEAM_GESTURES)[number];

export type TeamRightKey = TeamSection | TeamGesture;
export const TEAM_RIGHT_KEYS: readonly TeamRightKey[] = [...TEAM_SECTIONS, ...TEAM_GESTURES];

/** 0 : rien ; 1 : voir ; 2 : agir. */
export type TeamLevel = 0 | 1 | 2;
export type TeamRights = Record<TeamRightKey, TeamLevel>;

/** Rôles proposés quand on invite quelqu'un, dans l'ordre du tableau. */
export const TEAM_JOBS = [
  "admin",
  "support",
  "responsable_commercial",
  "marketing",
  "comptabilite",
] as const satisfies readonly MenaoRole[];
export type TeamJob = (typeof TEAM_JOBS)[number];

const NONE: TeamRights = {
  artisans: 0,
  clients: 0,
  croissance: 0,
  commerciaux: 0,
  argent: 0,
  reglages: 0,
  dossiers: 0,
  litiges: 0,
  retrait: 0,
  comptes: 0,
  banque: 0,
};

/** La direction peut tout, toujours. */
export const ALL_TEAM_RIGHTS: TeamRights = {
  artisans: 2,
  clients: 2,
  croissance: 2,
  commerciaux: 2,
  argent: 2,
  reglages: 2,
  dossiers: 2,
  litiges: 2,
  retrait: 2,
  comptes: 2,
  banque: 2,
};

export const DEFAULT_TEAM_RIGHTS: Record<MenaoRole, TeamRights> = {
  admin: ALL_TEAM_RIGHTS,
  support: { ...NONE, artisans: 2, clients: 2, dossiers: 2, litiges: 2 },
  responsable_commercial: { ...NONE, artisans: 1, croissance: 1, commerciaux: 2 },
  marketing: { ...NONE, croissance: 2 },
  comptabilite: { ...NONE, commerciaux: 1, argent: 2, banque: 2 },
  verification: { ...NONE, artisans: 2, dossiers: 2 },
};

export const isTeamRightKey = (value: unknown): value is TeamRightKey =>
  typeof value === "string" && (TEAM_RIGHT_KEYS as readonly string[]).includes(value);

export const isTeamGesture = (key: TeamRightKey): key is TeamGesture =>
  (TEAM_GESTURES as readonly string[]).includes(key);

/** Droits d'un membre d'après les lignes de la base ; une clé absente ne donne rien. */
export function teamRightsFrom(
  role: MenaoRole,
  rows: readonly { key: string; level: number }[],
): TeamRights {
  if (role === "admin") return ALL_TEAM_RIGHTS;
  const rights = { ...NONE };
  for (const { key, level } of rows) {
    if (isTeamRightKey(key) && (level === 1 || level === 2)) rights[key] = level;
  }
  return rights;
}

/** Un membre de l'équipe : son rôle et ses droits en vigueur. */
export type TeamAccess = { role: MenaoRole; rights: TeamRights };

/**
 * Condition d'accès d'un écran ou d'une action : `true` pour toute l'équipe, `"direction"` pour la
 * direction seule, sinon un droit au moins parmi ceux donnés, au niveau demandé (« voir » par défaut).
 */
export type TeamNeed = true | "direction" | readonly TeamRightKey[];

export function teamAllows(
  { role, rights }: TeamAccess,
  need: TeamNeed,
  level: 1 | 2 = 1,
): boolean {
  if (need === true || role === "admin") return true;
  if (need === "direction") return false;
  return need.some((key) => rights[key] >= level);
}

/** Niveau suivant d'un droit quand on clique dessus : rien, voir, agir ; un geste : non, oui. */
export function nextTeamLevel(key: TeamRightKey, level: TeamLevel): TeamLevel {
  if (isTeamGesture(key)) return level === 0 ? 2 : 0;
  return ((level + 1) % 3) as TeamLevel;
}
