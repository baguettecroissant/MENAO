"use client";

import {
  addDays,
  agendaLoadRange,
  agendaViewFrom,
  artisanStage,
  freeDays,
  mondayOf,
  shiftAgendaDate,
  type HoursRange,
} from "@menao/core";
import { keepPreviousData, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ComponentProps } from "react";
import { PageLoading } from "@/components/page-loading";
import {
  FEED_MAX,
  FEED_STEP,
  FREE_DAYS_HORIZON,
  SEARCH_AHEAD_DAYS,
  SEARCH_BACK_DAYS,
} from "@/lib/artisan/agenda-free-days";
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
import { AgendaBoard, useWide } from "./agenda-board";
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
}: Omit<
  BoardProps,
  | "view"
  | "date"
  | "days"
  | "feed"
  | "items"
  | "absences"
  | "nextFree"
  | "works"
  | "searchItems"
  | "onSearch"
  | "busy"
> & {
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

  // Liste du téléphone et de la tablette (F-450) : les semaines suivantes se lisent en descendant.
  const listed = useWide() === false && view === "semaine";
  const monday = mondayOf(date);
  const [read, setRead] = useState({ key: date, ahead: FEED_STEP, back: 0 });
  const { ahead, back } = read.key === date ? read : { ahead: FEED_STEP, back: 0 };
  const feedLast = addDays(monday, 7 * FEED_MAX + 6);
  const feedMondays = listed
    ? [
        ...Array.from({ length: back }, (_, i) => addDays(monday, -7 * (back - i))),
        ...Array.from({ length: ahead }, (_, i) => addDays(monday, 7 * (i + 1))),
      ]
    : [];
  const others = useQueries({
    queries: feedMondays.map((m) => agendaItemsQuery(supabase, artisanId, m, addDays(m, 6))),
    combine: (results) => ({
      data: results.map((q) => q.data),
      pending: results.some((q) => q.isPending),
    }),
  });

  const items = useQuery({
    ...agendaItemsQuery(supabase, artisanId, range.first, range.last),
    placeholderData: keepPreviousData,
  });
  const absences = useQuery({
    ...agendaAbsencesQuery(supabase, artisanId, range.first, range.absencesTo),
    placeholderData: keepPreviousData,
  });
  const feedAbsences = useQuery({
    ...agendaAbsencesQuery(supabase, artisanId, addDays(monday, -7 * back), feedLast),
    enabled: listed,
    placeholderData: keepPreviousData,
  });
  const upcomingFirst = range.upcoming?.first ?? today;
  const upcomingLast = range.upcoming?.last ?? today;
  const upcoming = useQuery({
    ...agendaItemsQuery(supabase, artisanId, upcomingFirst, upcomingLast),
    enabled: range.upcoming !== null,
  });

  // Recherche : lue seulement quand la loupe s'ouvre.
  const [searched, setSearched] = useState(false);
  const search = useQuery({
    ...agendaItemsQuery(
      supabase,
      artisanId,
      addDays(today, -SEARCH_BACK_DAYS),
      addDays(today, SEARCH_AHEAD_DAYS),
    ),
    enabled: searched,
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

  // Semaines lues à la suite, sans trou : celles qui manquent encore attendent leur tour.
  const feed = useMemo(() => {
    const main = items.data ?? [];
    const before = others.data.slice(0, back);
    const after = others.data.slice(back);
    const hole = [...before].reverse().findIndex((d) => !d);
    const from = hole < 0 ? 0 : before.length - hole;
    const gap = after.findIndex((d) => !d);
    const until = gap < 0 ? after.length : gap;
    const all = [...before.slice(from), main, ...after.slice(0, until)].flatMap((d) => d ?? []);
    return {
      weeksBack: before.length - from,
      weeksAhead: until,
      items: [...new Map(all.map((i) => [i.id, i])).values()],
    };
  }, [items.data, others.data, back]);

  // Première lecture de la période : rien à montrer encore (ensuite, la période précédente reste
  // affichée le temps de lire la suivante).
  if (items.data === undefined || absences.data === undefined) return <PageLoading />;
  const firstMonday = addDays(monday, -7 * feed.weeksBack);
  const nextFree =
    view === "mois" && upcoming.data
      ? (freeDays({
          from: today,
          days: FREE_DAYS_HORIZON,
          hours,
          absences: absences.data,
          items: upcoming.data,
        })[0] ?? null)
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
        feed={{
          days: Array.from({ length: 7 * (feed.weeksBack + 1 + feed.weeksAhead) }, (_, i) =>
            addDays(firstMonday, i),
          ),
          from: feed.weeksBack > 0 ? firstMonday : date,
          onMore:
            others.pending || ahead >= FEED_MAX
              ? null
              : () => setRead({ key: date, back, ahead: Math.min(FEED_MAX, ahead + FEED_STEP) }),
          onEarlier:
            others.pending || back >= FEED_MAX
              ? null
              : () => setRead({ key: date, ahead, back: back + FEED_STEP }),
        }}
        hours={hours}
        items={listed ? feed.items : items.data}
        absences={(listed && feedAbsences.data) || absences.data}
        searchItems={search.data ?? null}
        onSearch={() => setSearched(true)}
        nextFree={nextFree}
        works={activity?.chantiers ?? []}
        busy={items.isPlaceholderData || absences.isPlaceholderData}
      />
    </AgendaNavigateContext.Provider>
  );
}
