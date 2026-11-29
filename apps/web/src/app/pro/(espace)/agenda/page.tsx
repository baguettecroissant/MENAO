import { addDays, agendaLoadRange, agendaViewFrom, parisLocalToDate, teamCan } from "@menao/core";
import type { Metadata } from "next";
import { AgendaApp } from "@/components/agenda/board/agenda-app";
import { fr } from "@/i18n/fr";
import {
  absencesBetween,
  agendaBoardData,
  agendaContext,
  agendaItems,
  artisanHours,
} from "@/lib/artisan/agenda";
import { FREE_DAYS_HORIZON } from "@/lib/artisan/agenda-month-stats";
import { requireProSpace } from "@/lib/artisan/space";

export const metadata: Metadata = { title: `${fr.pro.agenda.title} — MENAO` };

const dayStart = (d: string) => parisLocalToDate(d, "00:00");

/**
 * Agenda de l'artisan (F-44, F-201) : vues Jour, Semaine, Mois et Liste (?vue=…&date=AAAA-MM-JJ ;
 * les anciens liens ?semaine=…&jour=… restent valables). Le serveur prépare le premier affichage,
 * la suite se passe dans le navigateur (mode appli, ADR 0405).
 */
export default async function AgendaPage({ searchParams }: PageProps<"/pro/agenda">) {
  const space = await requireProSpace();
  const { view, date } = agendaViewFrom(await searchParams, space.today);
  const range = agendaLoadRange(view, date, space.today, FREE_DAYS_HORIZON);
  const [hours, items, absences, board, upcoming, context] = await Promise.all([
    artisanHours(),
    agendaItems(dayStart(range.first), dayStart(addDays(range.last, 1))),
    absencesBetween(range.first, range.absencesTo),
    agendaBoardData(),
    range.upcoming
      ? agendaItems(dayStart(range.upcoming.first), dayStart(addDays(range.upcoming.last, 1)))
      : Promise.resolve(null),
    // Lieux des chantiers et équipe : trajets et vue « Équipe » (F-203).
    agendaContext(),
  ]);
  return (
    <AgendaApp
      artisanId={space.artisanId}
      today={space.today}
      now={new Date()}
      hours={hours}
      initial={{ range, items, absences, upcoming }}
      pending={board.pending}
      requests={board.requests}
      chantiers={board.chantiers}
      chantierInfo={board.chantierInfo}
      availability={space.availability}
      canEdit={teamCan(space.teamPosition, "agenda")}
      travel={{ home: context.home, points: context.points }}
      team={context.team}
    />
  );
}
