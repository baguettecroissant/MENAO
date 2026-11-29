import { freeDays, parisDateTime, weekFill, type HoursRange } from "@menao/core";
import type { MonthStats } from "@/components/agenda/board/agenda-board";
import type { AgendaAbsence, AgendaItem } from "./agenda";

/** Jours libres cherchés pour la vue Mois (« Prochain jour libre »). */
export const FREE_DAYS_HORIZON = 60;

/**
 * Chiffres de la vue Mois (F-201) : visites, chantiers, jours de chantier, remplissage de chaque
 * semaine, jours libres à venir du mois et prochain jour libre (60 jours).
 */
export function monthStatsOf({
  month,
  weeks,
  items,
  hours,
  absences,
  upcoming,
  today,
}: {
  /** AAAA-MM. */
  month: string;
  /** Jours affichés, du lundi de la première semaine au dimanche de la dernière. */
  weeks: readonly string[];
  items: readonly AgendaItem[];
  hours: readonly HoursRange[];
  absences: readonly AgendaAbsence[];
  /** Éléments des 60 prochains jours. */
  upcoming: readonly AgendaItem[];
  today: string;
}): MonthStats {
  const inMonth = items.filter((i) => parisDateTime(new Date(i.start)).date.startsWith(month));
  const work = inMonth.filter((i) => i.kind === "chantier");
  const next = freeDays({ from: today, days: FREE_DAYS_HORIZON, hours, absences, items: upcoming });
  const monthFree = freeDays({
    from: weeks[0] ?? today,
    days: weeks.length,
    hours,
    absences,
    items,
  }).filter((d) => d >= today);
  return {
    visits: inMonth.filter((i) => i.kind === "visite").length,
    chantiers: new Set(work.map((i) => i.chantierId)).size,
    workDays: new Set(work.map((i) => parisDateTime(new Date(i.start)).date)).size,
    freeDays: monthFree,
    fills: weeks
      .filter((_, i) => i % 7 === 0)
      .map((monday) => ({ monday, percent: weekFill({ monday, hours, absences, items }).percent })),
    nextFree: next[0] ?? null,
  };
}
