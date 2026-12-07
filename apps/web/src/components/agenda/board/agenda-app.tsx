"use client";

import {
  agendaLoadRange,
  agendaViewFrom,
  artisanStage,
  shiftAgendaDate,
  type HoursRange,
} from "@menao/core";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ComponentProps } from "react";
import { PageLoading } from "@/components/page-loading";
import { FREE_DAYS_HORIZON, monthStatsOf } from "@/lib/artisan/agenda-month-stats";
import {
  PRO_KEY,
  agendaAbsencesQuery,
  agendaActivityQuery,
  agendaItemsQuery,
} from "@/lib/artisan/agenda-queries";
import {
  chantierCardsKey,
  fetchChantierCards,
  type ChantierCardsData,
} from "@/lib/artisan/chantier-cards-data";
import { useLiveRefresh, type LiveTable } from "@/lib/query/use-live-refresh";
import { createClient } from "@/lib/supabase/client";
import { AgendaBoard } from "./agenda-board";
import type { AgendaChantierLook } from "./look";
import { AgendaNavigateContext } from "./nav";

/** Tables dont les changements relisent l'agenda (visites, jours de travaux, créneaux). */
const LIVE_TABLES: readonly LiveTable[] = [
  { table: "appointments" },
  { table: "chantier_work_slots", byArtisan: true },
  { table: "artisan_blocked_slots", byArtisan: true },
];

type BoardProps = ComponentProps<typeof AgendaBoard>;

/**
 * Agenda en mode appli (F-206, ADR 0405) : tout se passe dans le navigateur ; ce que le serveur
 * a lu arrive par le cache (`AgendaSeed`, ADR 0413). Changer de vue ou de période est instantané (adresse mise à jour sans
 * recharger, période voisine déjà lue), les déplacements s'affichent tout de suite et les
 * changements faits ailleurs (téléphone, équipe, client) arrivent en direct.
 */
export function AgendaApp({
  artisanId,
  today,
  hours,
  ...board
}: Omit<BoardProps, "view" | "date" | "days" | "items" | "absences" | "monthStats" | "busy"> & {
  artisanId: string;
  today: string;
  hours: HoursRange[];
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

  const items = useQuery({
    ...agendaItemsQuery(supabase, artisanId, range.first, range.last),
    placeholderData: keepPreviousData,
  });
  const absences = useQuery({
    ...agendaAbsencesQuery(supabase, artisanId, range.first, range.absencesTo),
    placeholderData: keepPreviousData,
  });
  const upcomingFirst = range.upcoming?.first ?? today;
  const upcomingLast = range.upcoming?.last ?? today;
  const upcoming = useQuery({
    ...agendaItemsQuery(supabase, artisanId, upcomingFirst, upcomingLast),
    enabled: range.upcoming !== null,
  });

  // Couleur de l'étape, métier et photo de chaque chantier (lot 103) : la liste des chantiers
  // est partagée avec l'accueil ; les photos (URL signées) arrivent après, comme sur la liste.
  const { data: activity } = useQuery(agendaActivityQuery(supabase, artisanId));
  const { data: cards } = useQuery({
    queryKey: chantierCardsKey(artisanId, false),
    queryFn: async (): Promise<ChantierCardsData> =>
      activity ? fetchChantierCards(supabase, activity, false) : { photos: {}, money: {} },
    enabled: Boolean(activity),
  });
  const chantierLooks = useMemo(
    () =>
      Object.fromEntries(
        (activity?.chantiers ?? []).map((c): [string, AgendaChantierLook] => [
          c.chantier_id,
          {
            stage: artisanStage(c.status),
            trade: c.trade_code,
            photo: cards?.photos[c.chantier_id] ?? null,
          },
        ]),
      ),
    [activity, cards],
  );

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

  // En direct : un changement de visite, de jour de travaux ou de créneau relit l'agenda.
  useLiveRefresh("agenda", artisanId, LIVE_TABLES, PRO_KEY);

  const navigate = useCallback((href: string) => {
    window.history.pushState(null, "", href);
  }, []);

  // Première lecture de la période : rien à montrer encore (ensuite, la période précédente reste
  // affichée le temps de lire la suivante).
  if (items.data === undefined || absences.data === undefined) return <PageLoading />;
  const shownItems = items.data;
  const shownAbsences = absences.data;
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
        chantierLooks={chantierLooks}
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
