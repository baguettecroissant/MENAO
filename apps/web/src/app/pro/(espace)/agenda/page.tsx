import { addDays, agendaRange, agendaViewFrom, parisLocalToDate, teamCan } from "@menao/core";
import type { Metadata } from "next";
import { AgendaBoard } from "@/components/agenda/board/agenda-board";
import { fr } from "@/i18n/fr";
import {
  absencesBetween,
  agendaBoardData,
  agendaContext,
  agendaItems,
  artisanHours,
} from "@/lib/artisan/agenda";
import { FREE_DAYS_HORIZON, monthStatsOf } from "@/lib/artisan/agenda-month-stats";
import { requireProSpace } from "@/lib/artisan/space";

export const metadata: Metadata = { title: `${fr.pro.agenda.title} — MENAO` };

/**
 * Agenda de l'artisan (F-44, F-201) : vues Jour, Semaine, Mois et Liste (?vue=…&date=AAAA-MM-JJ ;
 * les anciens liens ?semaine=…&jour=… restent valables).
 */
export default async function AgendaPage({ searchParams }: PageProps<"/pro/agenda">) {
  const space = await requireProSpace();
  const { view, date } = agendaViewFrom(await searchParams, space.today);
  const { days } = agendaRange(view, date);
  // Vue Jour : la semaine entière est lue (bande des jours sur téléphone, F-204).
  const loaded = view === "jour" ? agendaRange("semaine", date).days : days;
  const first = loaded[0] ?? date;
  const last = loaded[loaded.length - 1] ?? date;
  const horizon = addDays(space.today, FREE_DAYS_HORIZON);
  const month = view === "mois";
  const [hours, items, absences, board, upcoming, context] = await Promise.all([
    artisanHours(),
    agendaItems(parisLocalToDate(first, "00:00"), parisLocalToDate(addDays(last, 1), "00:00")),
    // Vue Mois : les absences des 60 prochains jours servent aussi au « prochain jour libre ».
    absencesBetween(first, month && horizon > last ? horizon : last),
    agendaBoardData(),
    month
      ? agendaItems(parisLocalToDate(space.today, "00:00"), parisLocalToDate(horizon, "00:00"))
      : Promise.resolve([]),
    // Lieux des chantiers et équipe : trajets et vue « Équipe » (F-203).
    agendaContext(),
  ]);
  return (
    <AgendaBoard
      view={view}
      date={date}
      today={space.today}
      now={new Date()}
      days={days}
      hours={hours}
      absences={absences}
      items={items}
      pending={board.pending}
      requests={board.requests}
      chantiers={board.chantiers}
      chantierInfo={board.chantierInfo}
      monthStats={
        month
          ? monthStatsOf({
              month: date.slice(0, 7),
              weeks: days,
              items,
              hours,
              absences,
              upcoming,
              today: space.today,
            })
          : null
      }
      availability={space.availability}
      canEdit={teamCan(space.teamPosition, "agenda")}
      travel={{ home: context.home, points: context.points }}
      team={context.team}
    />
  );
}
