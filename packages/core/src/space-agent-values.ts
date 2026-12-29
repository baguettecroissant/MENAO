/**
 * Valeurs dites à l'assistante (F-422, ADR 0590) : dates et heures en français, textes, téléphones,
 * et refus rendu au modèle quand l'une d'elles ne va pas. Commun aux gestes de tout l'espace.
 */
import { minutesToTime, parisDateTime } from "./agenda";
import type { AgentInput } from "./space-agent-tools";

// ---------------------------------------------------------------------------
// Dates et heures dites en français
// ---------------------------------------------------------------------------

const DAY = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** « mardi 29 décembre » ; l'année suit quand ce n'est pas celle d'aujourd'hui. */
export function agentDay(date: string, today?: string): string {
  const said = DAY.format(new Date(`${date}T12:00:00Z`)).replace(/\b1 /, "1er ");
  // L'année ne se dit que loin d'aujourd'hui : fin décembre, « lundi 4 janvier » suffit.
  const far = today && Math.abs(Date.parse(date) - Date.parse(today)) > 300 * 86_400_000;
  return far ? `${said} ${date.slice(0, 4)}` : said;
}

/** « 9 h », « 9 h 30 ». */
export function agentTime(time: string): string {
  const [h, m] = time.split(":");
  return `${Number(h)} h${m && m !== "00" ? ` ${m}` : ""}`;
}

/** Instant ISO dit à l'heure de Paris : « mardi 29 décembre à 9 h 30 ». */
export function agentInstant(iso: string, today?: string): string {
  const { date, minutes } = parisDateTime(new Date(iso));
  return `${agentDay(date, today)} à ${agentTime(minutesToTime(minutes))}`;
}

export const minutesSaid = (minutes: number) =>
  minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, "0")}` : ""}`;

// ---------------------------------------------------------------------------
// Lecture des valeurs
// ---------------------------------------------------------------------------

/** Valeur qu'un geste ne peut pas prendre : elle revient au modèle, dite simplement. */
export class AgentRefusal extends Error {}
export function refuse(message: string): never {
  throw new AgentRefusal(message);
}

export const text = (input: AgentInput, key: string, max: number): string | null => {
  const value = input[key];
  if (typeof value !== "string" || !value.trim()) return null;
  const clean = value.trim();
  return clean.length > max ? refuse(`${key} : ${max} caractères au plus`) : clean;
};
export const needText = (input: AgentInput, key: string, max: number): string =>
  text(input, key, max) ?? refuse(`${key} : texte attendu`);

/** AAAA-MM-JJ d'un jour qui existe. */
export function agentDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return null;
  const date = value.trim();
  const parsed = new Date(`${date}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
    ? date
    : null;
}

/** « 9:00 », « 09:00:00 », « 9h30 » ou « 9 h » : HH:MM. */
export function agentClock(value: unknown): string | null {
  const m =
    typeof value === "string"
      ? /^(\d{1,2})\s*(?:[:hH]\s*(\d{2})?)(?::\d{2})?$/.exec(value.trim())
      : null;
  const h = Number(m?.[1]);
  const min = Number(m?.[2] ?? 0);
  return m && h < 24 && min < 60 ? minutesToTime(h * 60 + min) : null;
}

export const needDate = (input: AgentInput, key: string) =>
  agentDate(input[key]) ?? refuse(`${key} : jour attendu, AAAA-MM-JJ`);
export const needTime = (input: AgentInput, key: string) =>
  agentClock(input[key]) ?? refuse(`${key} : heure attendue, HH:MM`);

export function duration(input: AgentInput, fallback: number): number {
  const value = input.duree_min;
  if (value === undefined || value === null) return fallback;
  return typeof value === "number" && Number.isInteger(value) && value >= 15 && value <= 480
    ? value
    : refuse("duree_min : de 15 minutes à 8 heures");
}

export const PHONE = /^\+?\d[\d .()-]{7,18}$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
