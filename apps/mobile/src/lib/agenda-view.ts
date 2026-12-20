import { addDays, parisDateTime } from "@menao/core";

/**
 * Logique pure de l'agenda de l'appli (lot 6, F-333) : pastilles de confirmation des visites et
 * agenda des 14 prochains jours gardé sur le téléphone pour l'afficher hors connexion.
 */

/** Réponse du client au rappel de la visite (`appointments.client_confirmation`). */
export type ClientConfirmation = "confirme" | "a_decaler";

/** Visite planifiée : rendez-vous en base et réponse du client. */
export type VisitConfirmation = {
  appointmentId: string;
  confirmation: ClientConfirmation | null;
  confirmedAt: string | null;
  /** Rappel envoyé au client (la veille), sans quoi « En attente » n'a pas de sens. */
  reminderSentAt: string | null;
};

/** Pastille affichée sur le bloc et dans la fiche d'une visite. */
export type ConfirmationBadge = "confirme" | "a_decaler" | "en_attente" | "pas_confirme";

const DAY_MS = 86_400_000;

/** Valeur lue en base, ramenée aux deux réponses connues (toute autre valeur : pas de réponse). */
export function toClientConfirmation(value: unknown): ClientConfirmation | null {
  return value === "confirme" || value === "a_decaler" ? value : null;
}

/**
 * Pastille d'une visite à venir : réponse du client d'abord ; sinon « En attente » quand le rappel
 * est parti, ou « Pas encore confirmé » à moins de 24 h. Rien pour une visite passée.
 */
export function confirmationBadge(
  visit: VisitConfirmation | null | undefined,
  start: string,
  now: Date,
): ConfirmationBadge | null {
  if (!visit) return null;
  const at = new Date(start).getTime();
  if (!Number.isFinite(at) || at <= now.getTime()) return null;
  if (visit.confirmation) return visit.confirmation;
  if (visit.reminderSentAt) return "en_attente";
  return at - now.getTime() <= DAY_MS ? "pas_confirme" : null;
}

/** Nombre de jours gardés sur le téléphone, aujourd'hui compris. */
export const OFFLINE_DAYS = 14;

export type DayWindow = { first: string; last: string };

/** Les 14 jours gardés : d'aujourd'hui au 13e jour suivant (dates de Paris, bornes incluses). */
export function offlineWindow(today: string): DayWindow {
  return { first: today, last: addDays(today, OFFLINE_DAYS - 1) };
}

/** Jour (AAAA-MM-JJ) compris dans la fenêtre. */
export const inWindow = (day: string, window: DayWindow) =>
  day >= window.first && day <= window.last;

/** Éléments qui commencent dans la fenêtre (jour de Paris). */
export function itemsInWindow<T extends { start: string }>(
  items: readonly T[],
  window: DayWindow,
): T[] {
  return items.filter((i) => inWindow(parisDateTime(new Date(i.start)).date, window));
}

/** Absences qui touchent la fenêtre. */
export function absencesInWindow<T extends { startsOn: string; endsOn: string }>(
  absences: readonly T[],
  window: DayWindow,
): T[] {
  return absences.filter((a) => a.endsOn >= window.first && a.startsOn <= window.last);
}

/** Agenda gardé sur le téléphone : ce que l'agenda affiche déjà, rien de plus. */
export type AgendaSnapshot<T> = {
  v: 1;
  /** Dernière mise à jour (instant ISO), affichée dans le bandeau hors connexion. */
  savedAt: string;
  first: string;
  last: string;
  data: T;
};

type SnapshotData<I, A> = { items: readonly I[]; absences: readonly A[] };

/** Agenda des 14 jours à garder, à partir d'une période chargée qui les couvre. */
export function snapshotOf<
  I extends { start: string },
  A extends { startsOn: string; endsOn: string },
  T extends SnapshotData<I, A>,
>(data: T, window: DayWindow, now: Date): AgendaSnapshot<T> {
  return {
    v: 1,
    savedAt: now.toISOString(),
    first: window.first,
    last: window.last,
    data: {
      ...data,
      items: itemsInWindow(data.items, window),
      absences: absencesInWindow(data.absences, window),
    },
  };
}

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Agenda gardé relu du téléphone ; null s'il est absent, d'une autre version ou abîmé. */
export function parseAgendaSnapshot<T>(value: unknown): AgendaSnapshot<T> | null {
  if (!value || typeof value !== "object") return null;
  const s = value as Partial<Record<keyof AgendaSnapshot<T>, unknown>>;
  if (s.v !== 1 || typeof s.savedAt !== "string" || !isDay(s.first) || !isDay(s.last)) return null;
  if (!Number.isFinite(new Date(s.savedAt).getTime())) return null;
  const data = s.data as { items?: unknown; absences?: unknown; hours?: unknown } | undefined;
  if (!data || !Array.isArray(data.items) || !Array.isArray(data.absences)) return null;
  if (!Array.isArray(data.hours)) return null;
  return value as AgendaSnapshot<T>;
}
