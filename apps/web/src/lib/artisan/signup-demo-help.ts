import { parisMidnight, parisToday } from "@menao/core";
import { DEMO_COMPANY } from "./signup-demo-company";

const HOUR_MS = 3_600_000;
const HOURS = [9, 10.5, 14, 16.5];
const OPENS = 9;
const CLOSES = 18;

/** Jours ouvrés à partir d'aujourd'hui (heure de Paris), AAAA-MM-JJ. */
function workingDays(today: string, count: number): string[] {
  const days: string[] = [];
  const cursor = new Date(`${today}T12:00:00Z`);
  while (days.length < count) {
    const weekday = cursor.getUTCDay();
    if (weekday !== 0 && weekday !== 6) days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

/**
 * « Besoin d'aide ? » dans l'inscription de démonstration (ADR 0522) : des créneaux d'exemple, de la
 * même forme que la réponse de `my_help`. Aucune demande n'est envoyée à l'équipe.
 */
export function demoHelpState(now: Date) {
  const today = parisToday(now);
  const at = (day: string, hour: number) =>
    new Date(parisMidnight(day).getTime() + hour * HOUR_MS).toISOString();
  const days = workingDays(today, 4);
  const openToday = days[0] === today && new Date(at(today, CLOSES)) > now;
  const upcoming = days.filter((day) => day > today || openToday).slice(0, 3);
  const slots = upcoming
    .flatMap((day) => HOURS.map((hour) => at(day, hour)))
    .filter((slot) => new Date(slot) > now);
  const next = days.find((day) => day > today);
  return {
    aujourdhui_jusqua: openToday ? at(today, CLOSES) : null,
    prochaine_ouverture: next ? at(next, OPENS) : null,
    creneaux: slots,
    creneaux_visio: slots,
    visio: true,
    telephone: DEMO_COMPANY.phone,
    demande: null,
  };
}
