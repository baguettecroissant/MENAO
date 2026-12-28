import {
  EXAMPLE_HOURS,
  addDays,
  agendaLoadRange,
  agendaViewFrom,
  availabilityStatus,
  exampleAgendaItems,
  exampleChantierRows,
  freeDays,
  parisLocalToDate,
  parisToday,
} from "@menao/core";
import type { Metadata } from "next";
import { AgendaBoard } from "@/components/agenda/board/agenda-board";
import { fr } from "@/i18n/fr";
import { FREE_DAYS_HORIZON } from "@/lib/artisan/agenda-free-days";
import { EXAMPLES_BASE, requireExampleViewer } from "@/lib/artisan/examples";

export const metadata: Metadata = { title: `${fr.pro.agenda.title} — MENAO` };

/** Semaines de la liste d'exemple, sur téléphone. */
const WEEKS = 6;

/** Agenda d'exemple (ADR 0184, F-201) : mêmes vues que l'agenda, rien ne s'enregistre. */
export default async function ExampleAgendaPage({
  searchParams,
}: PageProps<"/pro/decouvrir/agenda">) {
  await requireExampleViewer();
  const now = new Date();
  const today = parisToday(now);
  const { view, date } = agendaViewFrom(await searchParams, today);
  const { days, first } = agendaLoadRange(view, date, today, FREE_DAYS_HORIZON);
  const between = (from: string, to: string) =>
    exampleAgendaItems(
      parisLocalToDate(from, "00:00"),
      parisLocalToDate(addDays(to, 1), "00:00"),
      now,
    );
  const feedDays = Array.from({ length: 7 * WEEKS }, (_, i) => addDays(first, i));
  const last = (view === "mois" ? days : feedDays).at(-1) ?? date;
  const items = between(first, last);
  const ahead = between(today, addDays(today, FREE_DAYS_HORIZON - 1));
  const hours = [...EXAMPLE_HOURS];
  return (
    <AgendaBoard
      view={view}
      date={date}
      today={today}
      now={now}
      days={days}
      feed={{ days: feedDays, from: date, onMore: null, onEarlier: null }}
      hours={hours}
      absences={[]}
      items={items}
      searchItems={ahead}
      requests={[]}
      chantiers={[]}
      chantierInfo={{}}
      works={exampleChantierRows(now)}
      nextFree={
        view === "mois"
          ? (freeDays({
              from: today,
              days: FREE_DAYS_HORIZON,
              hours,
              absences: [],
              items: ahead,
            })[0] ?? null)
          : null
      }
      availability={availabilityStatus({ paused: false, availableFrom: null, absences: [], today })}
      canEdit
      example
      base={EXAMPLES_BASE}
    />
  );
}
