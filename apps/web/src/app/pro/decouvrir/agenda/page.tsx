import {
  EXAMPLE_HOURS,
  addDays,
  agendaRange,
  agendaViewFrom,
  availabilityStatus,
  exampleAgendaItems,
  parisLocalToDate,
  parisToday,
} from "@menao/core";
import type { Metadata } from "next";
import { AgendaBoard } from "@/components/agenda/board/agenda-board";
import { fr } from "@/i18n/fr";
import { monthStatsOf } from "@/lib/artisan/agenda-month-stats";
import { EXAMPLES_BASE, requireExampleViewer } from "@/lib/artisan/examples";

export const metadata: Metadata = { title: `${fr.pro.agenda.title} — MENAO` };

/** Agenda d'exemple (ADR 0184, F-201) : mêmes vues que l'agenda, rien ne s'enregistre. */
export default async function ExampleAgendaPage({
  searchParams,
}: PageProps<"/pro/decouvrir/agenda">) {
  await requireExampleViewer();
  const now = new Date();
  const today = parisToday(now);
  const { view, date } = agendaViewFrom(await searchParams, today);
  const { days } = agendaRange(view, date);
  // Vue Jour : la semaine entière (bande des jours sur téléphone, F-204).
  const loaded = view === "jour" ? agendaRange("semaine", date).days : days;
  const first = loaded[0] ?? date;
  const last = loaded[loaded.length - 1] ?? date;
  const items = exampleAgendaItems(
    parisLocalToDate(first, "00:00"),
    parisLocalToDate(addDays(last, 1), "00:00"),
    now,
  );
  const hours = [...EXAMPLE_HOURS];
  return (
    <AgendaBoard
      view={view}
      date={date}
      today={today}
      now={now}
      days={days}
      hours={hours}
      absences={[]}
      items={items}
      pending={[]}
      requests={[]}
      chantiers={[]}
      chantierInfo={{}}
      monthStats={
        view === "mois"
          ? monthStatsOf({
              month: date.slice(0, 7),
              weeks: days,
              items,
              hours,
              absences: [],
              upcoming: items,
              today,
            })
          : null
      }
      availability={availabilityStatus({ paused: false, availableFrom: null, absences: [], today })}
      canEdit
      example
      base={EXAMPLES_BASE}
    />
  );
}
