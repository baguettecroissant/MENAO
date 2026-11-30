"use client";

import type { agendaLoadRange } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { AgendaAbsence, AgendaItem } from "@/lib/artisan/agenda-data";
import { AGENDA_KEY, agendaAbsencesKey, agendaItemsKey } from "@/lib/artisan/agenda-queries";
import { AGENDA_FRAME_KEY } from "@/lib/artisan/menu-queries";
import type { AgendaFrame } from "@/lib/artisan/menu-views";

type AgendaLoadRange = ReturnType<typeof agendaLoadRange>;

/** Ce que le serveur a lu pour l'adresse demandée, avec la période lue. */
export type AgendaServed = {
  frame: AgendaFrame;
  range: AgendaLoadRange;
  items: AgendaItem[];
  absences: AgendaAbsence[];
  upcoming: AgendaItem[] | null;
};

/**
 * Agenda lu par le serveur (premier chargement, puis après chaque enregistrement), rangé dans le
 * cache du navigateur (ADR 0405, 0414) : le cadre et les éléments de la période demandée. Les
 * autres périodes déjà lues seront relues à la prochaine visite.
 */
export function AgendaSeed({
  artisanId,
  seed,
}: {
  artisanId: string;
  seed: Promise<AgendaServed>;
}) {
  const queryClient = useQueryClient();
  useEffect(() => {
    let live = true;
    seed.then(
      ({ frame, range, items, absences, upcoming }) => {
        if (!live) return;
        void queryClient.invalidateQueries({ queryKey: AGENDA_KEY, refetchType: "none" });
        queryClient.setQueryData(AGENDA_FRAME_KEY, frame);
        queryClient.setQueryData(agendaItemsKey(artisanId, range.first, range.last), items);
        queryClient.setQueryData(
          agendaAbsencesKey(artisanId, range.first, range.absencesTo),
          absences,
        );
        if (upcoming && range.upcoming) {
          queryClient.setQueryData(
            agendaItemsKey(artisanId, range.upcoming.first, range.upcoming.last),
            upcoming,
          );
        }
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [seed, artisanId, queryClient]);
  return null;
}
