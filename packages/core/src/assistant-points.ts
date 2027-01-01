/**
 * Le point du soir et celui du matin (F-510, ADR 0669) : l'assistante l'écrit, ou elle appelle dans
 * MENAO. Heures proposées et réglages, les mêmes sur le site et dans l'application.
 */

/** Heures du point du soir, en minutes depuis minuit : de 17 h à 19 h. */
export const AGENT_EVENING_TIMES = [1020, 1050, 1080, 1110, 1140] as const;
export type AgentEveningTime = (typeof AGENT_EVENING_TIMES)[number];

/** Elle écrit ou elle appelle, et à quelle heure le soir. */
export type AgentPoints = {
  matin_appel: boolean;
  soir_appel: boolean;
  soir_a: AgentEveningTime;
  /** La formule comprend la voix, et cette personne peut être appelée. */
  appels: boolean;
};

/** `undefined` : base pas encore à jour, les appels ne se montrent pas. */
export function parseAgentPoints(raw: unknown): AgentPoints | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const appels = r.appels === true;
  return {
    matin_appel: appels && r.matin_appel === true,
    soir_appel: appels && r.soir_appel === true,
    soir_a: AGENT_EVENING_TIMES.find((t) => t === r.soir_a) ?? 1110,
    appels,
  };
}

/** « 17 h 30 », d'une heure en minutes depuis minuit. */
export const clockSaid = (minutes: number): string =>
  `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, "0")}` : ""}`;
