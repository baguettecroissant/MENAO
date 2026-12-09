/**
 * Jour à montrer au retour dans l'agenda (F-263, point 25) : un rendez-vous ou un créneau
 * enregistré à une autre date, l'agenda y va au lieu de rester sur l'ancien jour. La demande ne
 * vaut que pour un retour immédiat (une minute).
 */
const VALID_MS = 60_000;
let pending: { date: string; at: number } | null = null;

export function requestAgendaDay(date: string, now: number = Date.now()): void {
  pending = { date, at: now };
}

/** Jour demandé, une seule fois, s'il est encore récent. */
export function takeAgendaDay(now: number = Date.now()): string | null {
  const request = pending;
  pending = null;
  return request && now - request.at < VALID_MS ? request.date : null;
}
