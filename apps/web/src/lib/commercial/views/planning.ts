import "server-only";
import { addDays, mondayOf, parisToday, partnerLinks } from "@menao/core";
import { env } from "@/env";
import { parseAgenda, parseTodo, type AgendaEntry } from "@/lib/commercial/agenda-data";
import { getTour, type Tour } from "@/lib/commercial/tour";
import type { CommercialLoader, CommercialSpace } from "./types";

/** Vues de la semaine et de la tournée du jour (F-514, ADR 0673). */

/** Agenda entre deux jours compris (62 jours au plus). */
export async function readAgenda(space: CommercialSpace, from: string, to: string) {
  const { data } = await space.supabase.rpc("commercial_agenda", { p_from: from, p_to: to });
  return parseAgenda(data);
}

export async function readTodo(space: CommercialSpace) {
  const { data } = await space.supabase.rpc("commercial_todo");
  return parseTodo(data);
}

/** « Ma semaine » : la semaine d'avant et les sept suivantes, pour changer de semaine sans attendre. */
async function loadPlanning(space: CommercialSpace) {
  const today = parisToday();
  const from = addDays(mondayOf(today), -7);
  const to = addDays(from, 62);
  const [entries, todo] = space.active
    ? await Promise.all([readAgenda(space, from, to), readTodo(space)])
    : [[], []];
  return {
    commercial: space.commercial !== null,
    active: space.active,
    now: new Date().toISOString(),
    today,
    from,
    to,
    entries,
    todo,
  };
}

/** Une visite du jour : un rendez-vous sur place, ou un arrêt de la tournée. */
export type Visit = {
  key: string;
  source: "agenda" | "manon" | "arret";
  /** Rendez-vous, ou prospect pour un arrêt. */
  id: string;
  tourId: string | null;
  at: string | null;
  name: string;
  contact: string | null;
  trade: string | null;
  apeCode: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  note: string | null;
  lat: number | null;
  lng: number | null;
  outcome: AgendaEntry["outcome"];
  nextAt: string | null;
  prospectId: string | null;
  artisanId: string | null;
  created: string | null;
  staff: string | null;
};

const ofEntry = (e: AgendaEntry): Visit => ({
  key: `${e.source}:${e.id}`,
  source: e.source === "manon" ? "manon" : "agenda",
  id: e.id,
  tourId: null,
  at: e.starts_at,
  name: e.name ?? "—",
  contact: e.contact,
  trade: e.trade,
  apeCode: e.ape_code,
  city: e.city,
  address: e.address,
  phone: e.phone,
  note: e.note,
  lat: e.lat,
  lng: e.lng,
  outcome: e.outcome,
  nextAt: null,
  prospectId: e.prospect_id,
  artisanId: e.artisan_id,
  created: null,
  staff: null,
});

const ofStop = (tour: Tour, s: Tour["stops"][number]): Visit => ({
  key: `arret:${s.prospect_id}`,
  source: "arret",
  id: s.prospect_id,
  tourId: tour.id,
  at: null,
  name: s.nom,
  contact: null,
  trade: null,
  apeCode: s.ape_code,
  city: s.commune,
  address: s.adresse,
  phone: s.phone,
  note: s.accroche,
  lat: s.lat,
  lng: s.lng,
  outcome: s.outcome,
  nextAt: s.next_action_at,
  prospectId: s.prospect_id,
  artisanId: null,
  created: s.date_creation?.slice(0, 4) ?? null,
  staff: s.tranche_effectif,
});

/**
 * « En tournée » : les rendez-vous sur place d'aujourd'hui et les arrêts de la tournée en cours ou
 * prévue aujourd'hui, à leur place dans la journée. Un artisan déjà en rendez-vous n'y est qu'une
 * fois.
 */
async function loadRide(space: CommercialSpace) {
  const now = new Date().toISOString();
  const today = parisToday();
  const entries = space.active ? await readAgenda(space, today, today) : [];
  const running = entries.find((e) => e.source === "tournee" && e.status === "en_cours");
  const planned = running ?? entries.find((e) => e.source === "tournee" && e.status === "prevu");
  // Une tournée commencée la veille et jamais finie se reprend aussi.
  const { data: late } =
    space.active && !running
      ? await space.supabase
          .from("commercial_tours")
          .select("id")
          .eq("status", "en_cours")
          .maybeSingle()
      : { data: null };
  const tourId = late?.id ?? planned?.id ?? null;
  const tour = tourId ? await getTour(space.supabase, tourId) : null;
  const own = entries.filter((e) => e.kind === "rdv").map(ofEntry);
  const met = new Set(own.map((v) => v.prospectId).filter(Boolean));
  const stops = (tour?.stops ?? [])
    .filter((s) => !met.has(s.prospect_id))
    .map((s) => ofStop(tour as Tour, s));
  const startsAt = (late ? null : planned?.starts_at) ?? "";
  const before = own.filter((v) => (v.at ?? "") < startsAt);
  const after = own.filter((v) => (v.at ?? "") >= startsAt);
  return {
    commercial: space.commercial !== null,
    active: space.active,
    now,
    today,
    visits: [...before, ...stops, ...after],
    tour: tour ? { id: tour.id, planned: tour.status === "prevue" } : null,
    link: space.commercial
      ? partnerLinks(env.NEXT_PUBLIC_SITE_URL, space.commercial.code).pros
      : null,
  };
}

/** Villes de départ d'une tournée, les plus fournies en artisans libres d'abord. */
async function loadStarts(space: CommercialSpace) {
  const { data } = space.active
    ? await space.supabase.rpc("commercial_tour_starts")
    : { data: null };
  return (data ?? [])
    .filter((s) => typeof s.lat === "number" && typeof s.lng === "number")
    .map((s) => ({ commune: s.commune, lat: s.lat, lng: s.lng, prospects: s.prospects }))
    .sort((a, b) => b.prospects - a.prospects || a.commune.localeCompare(b.commune, "fr"));
}

export const planningLoaders = {
  departs: loadStarts,
  planning: loadPlanning,
  "en-tournee": loadRide,
} satisfies Record<string, CommercialLoader>;
