"use client";

import { agendaLoadRange, agendaViewFrom, shiftAgendaDate, type HoursRange } from "@menao/core";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type ComponentProps } from "react";
import type { AgendaAbsence, AgendaItem } from "@/lib/artisan/agenda-data";
import { FREE_DAYS_HORIZON, monthStatsOf } from "@/lib/artisan/agenda-month-stats";
import {
  AGENDA_KEY,
  agendaAbsencesKey,
  agendaAbsencesQuery,
  agendaItemsKey,
  agendaItemsQuery,
} from "@/lib/artisan/agenda-queries";
import { createClient } from "@/lib/supabase/client";
import { AgendaBoard } from "./agenda-board";
import { AgendaNavigateContext } from "./nav";

/** Tables dont les changements relisent l'agenda (visites, jours de travaux, créneaux). */
const LIVE_TABLES = ["appointments", "chantier_work_slots", "artisan_blocked_slots"] as const;

type BoardProps = ComponentProps<typeof AgendaBoard>;
type AgendaLoadRange = ReturnType<typeof agendaLoadRange>;

/**
 * Agenda en mode appli (F-206, ADR 0405) : le serveur donne le premier affichage, puis tout se
 * passe dans le navigateur. Changer de vue ou de période est instantané (adresse mise à jour sans
 * recharger, période voisine déjà lue), les déplacements s'affichent tout de suite et les
 * changements faits ailleurs (téléphone, équipe, client) arrivent en direct.
 */
export function AgendaApp({
  artisanId,
  today,
  hours,
  initial,
  ...board
}: Omit<BoardProps, "view" | "date" | "days" | "items" | "absences" | "monthStats" | "busy"> & {
  artisanId: string;
  today: string;
  hours: HoursRange[];
  /** Données lues par le serveur pour l'adresse demandée, avec la période lue. */
  initial: {
    range: AgendaLoadRange;
    items: AgendaItem[];
    absences: AgendaAbsence[];
    upcoming: AgendaItem[] | null;
  };
}) {
  const [supabase] = useState(createClient);
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const { view, date } = agendaViewFrom(
    {
      vue: params.get("vue"),
      date: params.get("date"),
      semaine: params.get("semaine"),
      jour: params.get("jour"),
    },
    today,
  );
  const range = agendaLoadRange(view, date, today, FREE_DAYS_HORIZON);

  // Ce que le serveur a lu (premier affichage, puis après chaque enregistrement) va au cache.
  const served = initial.range;
  const same = (a: { first: string; last: string } | null, first: string, last: string) =>
    a !== null && a.first === first && a.last === last;
  useEffect(() => {
    // Le reste (périodes voisines déjà lues) sera relu à la prochaine visite.
    void queryClient.invalidateQueries({ queryKey: AGENDA_KEY, refetchType: "none" });
    queryClient.setQueryData(
      agendaItemsKey(artisanId, initial.range.first, initial.range.last),
      initial.items,
    );
    queryClient.setQueryData(
      agendaAbsencesKey(artisanId, initial.range.first, initial.range.absencesTo),
      initial.absences,
    );
    if (initial.upcoming && initial.range.upcoming) {
      queryClient.setQueryData(
        agendaItemsKey(artisanId, initial.range.upcoming.first, initial.range.upcoming.last),
        initial.upcoming,
      );
    }
  }, [initial, artisanId, queryClient]);

  const items = useQuery({
    ...agendaItemsQuery(supabase, artisanId, range.first, range.last),
    initialData: same(served, range.first, range.last) ? initial.items : undefined,
    placeholderData: keepPreviousData,
  });
  const absences = useQuery({
    ...agendaAbsencesQuery(supabase, artisanId, range.first, range.absencesTo),
    initialData:
      served.first === range.first && served.absencesTo === range.absencesTo
        ? initial.absences
        : undefined,
    placeholderData: keepPreviousData,
  });
  const upcomingFirst = range.upcoming?.first ?? today;
  const upcomingLast = range.upcoming?.last ?? today;
  const upcoming = useQuery({
    ...agendaItemsQuery(supabase, artisanId, upcomingFirst, upcomingLast),
    initialData:
      initial.upcoming && same(served.upcoming, upcomingFirst, upcomingLast)
        ? initial.upcoming
        : undefined,
    enabled: range.upcoming !== null,
  });

  // Périodes voisines lues d'avance : précédent et suivant s'affichent sans attendre.
  useEffect(() => {
    for (const step of [-1, 1] as const) {
      const next = agendaLoadRange(
        view,
        shiftAgendaDate(view, date, step),
        today,
        FREE_DAYS_HORIZON,
      );
      void queryClient.prefetchQuery(agendaItemsQuery(supabase, artisanId, next.first, next.last));
      void queryClient.prefetchQuery(
        agendaAbsencesQuery(supabase, artisanId, next.first, next.absencesTo),
      );
    }
  }, [view, date, today, artisanId, supabase, queryClient]);

  // En direct : un changement de visite, de jour de travaux ou de créneau relit l'agenda (les
  // règles d'accès filtrent ce que chacun reçoit).
  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => void queryClient.invalidateQueries({ queryKey: AGENDA_KEY }),
        300,
      );
    };
    const channel = supabase.channel(`agenda:${artisanId}`);
    for (const table of LIVE_TABLES) {
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          ...(table === "appointments" ? {} : { filter: `artisan_id=eq.${artisanId}` }),
        },
        refresh,
      );
    }
    channel.subscribe();
    return () => {
      window.clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, artisanId, queryClient]);

  const navigate = useCallback((href: string) => {
    window.history.pushState(null, "", href);
  }, []);

  const shownItems = items.data ?? [];
  const shownAbsences = absences.data ?? [];
  const monthStats =
    view === "mois" && upcoming.data
      ? monthStatsOf({
          month: date.slice(0, 7),
          weeks: range.days,
          items: shownItems,
          hours,
          absences: shownAbsences,
          upcoming: upcoming.data,
          today,
        })
      : null;

  return (
    <AgendaNavigateContext.Provider value={navigate}>
      <AgendaBoard
        {...board}
        view={view}
        date={date}
        today={today}
        days={range.days}
        hours={hours}
        items={shownItems}
        absences={shownAbsences}
        monthStats={monthStats}
        busy={items.isPlaceholderData || absences.isPlaceholderData}
      />
    </AgendaNavigateContext.Provider>
  );
}
