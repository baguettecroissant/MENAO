/**
 * Requêtes de l'agenda en mode appli (ADR 0405) : mêmes clés côté serveur (premier affichage) et
 * navigateur (cache TanStack Query), lecture partagée avec `agenda-data`.
 */
import { addDays, parisLocalToDate } from "@menao/core";
import { queryOptions } from "@tanstack/react-query";
import {
  fetchAbsences,
  fetchActivity,
  fetchAgendaItems,
  fetchWorkStarts,
  type AgendaClient,
} from "./agenda-data";

/** Toutes les données de l'espace pro en cache (mode appli) : à relire après un changement. */
export const PRO_KEY = ["pro"] as const;

/** Toutes les données de l'agenda. */
export const AGENDA_KEY = [...PRO_KEY, "agenda"] as const;

export const agendaItemsKey = (artisanId: string, first: string, last: string) =>
  [...AGENDA_KEY, "elements", artisanId, first, last] as const;

export const agendaAbsencesKey = (artisanId: string, first: string, last: string) =>
  [...AGENDA_KEY, "absences", artisanId, first, last] as const;

/** Demandes et chantiers de l'entreprise : partagés par l'agenda, l'accueil et les demandes. */
export const proActivityKey = (artisanId: string) => [...PRO_KEY, "activite", artisanId] as const;

export const agendaActivityQuery = (supabase: AgendaClient, artisanId: string) =>
  queryOptions({
    queryKey: proActivityKey(artisanId),
    queryFn: () => fetchActivity(supabase),
  });

/** Éléments des jours `first` à `last` inclus (heure de Paris). */
export const agendaItemsQuery = (
  supabase: AgendaClient,
  artisanId: string,
  first: string,
  last: string,
) =>
  queryOptions({
    queryKey: agendaItemsKey(artisanId, first, last),
    queryFn: async ({ client }) =>
      fetchAgendaItems(
        supabase,
        artisanId,
        parisLocalToDate(first, "00:00"),
        parisLocalToDate(addDays(last, 1), "00:00"),
        undefined,
        await client.fetchQuery(agendaActivityQuery(supabase, artisanId)),
      ),
  });

/** Premier jour de travaux des chantiers donnés. */
export const agendaWorkStartsQuery = (
  supabase: AgendaClient,
  artisanId: string,
  chantierIds: readonly string[],
) =>
  queryOptions({
    queryKey: [...AGENDA_KEY, "debuts", artisanId, ...chantierIds] as const,
    queryFn: () => fetchWorkStarts(supabase, chantierIds),
  });

export const agendaAbsencesQuery = (
  supabase: AgendaClient,
  artisanId: string,
  first: string,
  last: string,
) =>
  queryOptions({
    queryKey: agendaAbsencesKey(artisanId, first, last),
    queryFn: () => fetchAbsences(supabase, artisanId, first, last),
  });
