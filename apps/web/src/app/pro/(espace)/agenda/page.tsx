import { addDays, agendaLoadRange, agendaViewFrom, parisLocalToDate } from "@menao/core";
import type { Metadata } from "next";
import { AgendaSeed, type AgendaServed } from "@/components/agenda/board/agenda-seed";
import { fr } from "@/i18n/fr";
import { absencesBetween, agendaItems } from "@/lib/artisan/agenda";
import { FREE_DAYS_HORIZON } from "@/lib/artisan/agenda-month-stats";
import { loadAgendaFrame } from "@/lib/artisan/menu-views";
import { requireProSpace } from "@/lib/artisan/space";

export const metadata: Metadata = { title: `${fr.pro.agenda.title} — MENAO` };

const dayStart = (d: string) => parisLocalToDate(d, "00:00");

/**
 * Agenda de l'artisan (F-44, F-201) : vues Jour, Semaine, Mois et Liste (?vue=…&date=AAAA-MM-JJ ;
 * les anciens liens ?semaine=…&jour=… restent valables). L'écran est affiché par le navigateur
 * (ADR 0405, 0414) ; le serveur envoie au cache le cadre et la période demandée.
 */
export default async function AgendaPage({ searchParams }: PageProps<"/pro/agenda">) {
  const space = await requireProSpace();
  const { view, date } = agendaViewFrom(await searchParams, space.today);
  const range = agendaLoadRange(view, date, space.today, FREE_DAYS_HORIZON);
  const served: Promise<AgendaServed> = Promise.all([
    loadAgendaFrame(),
    agendaItems(dayStart(range.first), dayStart(addDays(range.last, 1))),
    absencesBetween(range.first, range.absencesTo),
    range.upcoming
      ? agendaItems(dayStart(range.upcoming.first), dayStart(addDays(range.upcoming.last, 1)))
      : Promise.resolve(null),
  ]).then(([frame, items, absences, upcoming]) => ({ frame, range, items, absences, upcoming }));
  return <AgendaSeed artisanId={space.artisanId} seed={served} />;
}
