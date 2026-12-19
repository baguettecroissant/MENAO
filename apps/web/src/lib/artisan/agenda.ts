import "server-only";
import {
  CLIENT_VISIT_PREFIX,
  shortTitle,
  suggestSlots,
  type AgendaItem as CoreAgendaItem,
  type HoursRange,
  type Weekday,
} from "@menao/core";
import { cache } from "react";
import {
  fetchAbsences,
  fetchAgendaItems,
  type AgendaAbsence,
  type AgendaItem,
} from "./agenda-data";
import { artisanActivity, requireProSpace } from "./space";

export type { AgendaItemKind as AgendaKind } from "@menao/core";

export type { AgendaAbsence, AgendaItem, SecretaryAppointment } from "./agenda-data";

/** Horaires de travail de l'artisan (HH:MM), dans l'ordre de la semaine. */
export const artisanHours = cache(async (): Promise<HoursRange[]> => {
  const { supabase, artisanId } = await requireProSpace();
  const { data } = await supabase
    .from("artisan_hours")
    .select("weekday, start_time, end_time")
    .eq("artisan_id", artisanId)
    .order("weekday")
    .order("start_time");
  return (data ?? []).map((h) => ({
    weekday: h.weekday as Weekday,
    start: h.start_time.slice(0, 5),
    end: h.end_time.slice(0, 5),
  }));
});

/** Absences qui touchent la période (dates AAAA-MM-JJ, bornes incluses), passées comprises. */
export async function absencesBetween(from: string, to: string): Promise<AgendaAbsence[]> {
  const { supabase, artisanId } = await requireProSpace();
  return fetchAbsences(supabase, artisanId, from, to);
}

/** Éléments de l'agenda sur la période (lecture partagée avec le navigateur, ADR 0405). */
export async function agendaItems(
  from: Date,
  to: Date,
  excludeChantierId?: string,
): Promise<AgendaItem[]> {
  const { supabase, artisanId } = await requireProSpace();
  return fetchAgendaItems(
    supabase,
    artisanId,
    from,
    to,
    excludeChantierId,
    await artisanActivity(),
  );
}

/** Contexte des formulaires de rendez-vous (F-18) : créneaux libres et avertissements. */
export type AppointmentAgenda = {
  hours: HoursRange[];
  absences: AgendaAbsence[];
  busy: Pick<CoreAgendaItem, "kind" | "start" | "durationMinutes" | "title">[];
  /** Instants ISO proposés (vide pour la date de démarrage). */
  suggestions: string[];
};

export async function appointmentAgenda({
  excludeChantierId,
  withSuggestions = true,
}: { excludeChantierId?: string; withSuggestions?: boolean } = {}): Promise<AppointmentAgenda> {
  const space = await requireProSpace();
  const now = new Date();
  const [hours, items] = await Promise.all([
    artisanHours(),
    agendaItems(
      new Date(now.getTime() - 86_400_000),
      new Date(now.getTime() + 366 * 86_400_000),
      excludeChantierId,
    ),
  ]);
  const busy = items.map(({ kind, start, durationMinutes, title }) => ({
    kind,
    start,
    durationMinutes,
    title,
  }));
  return {
    hours,
    absences: space.absences,
    busy,
    suggestions: withSuggestions
      ? // Jours libres d'abord, dans la semaine qui vient (F-203).
        suggestSlots({ hours, absences: space.absences, busy, now, preferFree: true }).map((d) =>
          d.toISOString(),
        )
      : [],
  };
}

/** Lien d'abonnement .ics de l'artisan, s'il l'a créé. */
export async function calendarFeed() {
  const { supabase, artisanId } = await requireProSpace();
  const { data } = await supabase
    .from("artisan_calendar_feeds")
    .select("token, last_read_at")
    .eq("artisan_id", artisanId)
    .maybeSingle();
  return data;
}

/** Demande qui attend une visite, ou chantier qu'on peut planifier (saisie rapide, F-201). */
export type AgendaChoice = { id: string; label: string; place: string | null };
/** Ce que la fiche d'une visite ou d'un jour de travaux affiche en plus (F-201). */
export type AgendaChantierInfo = {
  client: string | null;
  adresse: string | null;
  status: string;
  requestId: string | null;
};
/** Créneaux proposés à un client qui n'a pas encore choisi (colonne de gauche, F-201). */
export type AgendaPending = { requestId: string; title: string | null; slots: string[] };

const NOT_PLANNABLE = new Set(["annule", "cloture", "devis_refuse"]);

/**
 * Données de l'écran « Agenda » en plus des éléments : demandes qui attendent une visite et
 * chantiers à planifier (saisie rapide), client et adresse de chaque chantier (fiche), créneaux
 * proposés en attente du client.
 */
export async function agendaBoardData(): Promise<{
  requests: AgendaChoice[];
  chantiers: AgendaChoice[];
  chantierInfo: Record<string, AgendaChantierInfo>;
  pending: AgendaPending[];
}> {
  const { supabase, artisanId } = await requireProSpace();
  const now = new Date();
  const [{ inbox, chantiers }, { data: proposals }] = await Promise.all([
    artisanActivity(),
    supabase
      .from("appointment_proposals")
      .select("request_id, slots")
      .eq("artisan_id", artisanId)
      .eq("status", "proposee"),
  ]);
  const withChantier = new Set(chantiers.map((c) => c.request_id));
  const place = (cp: string | null, ville: string | null) =>
    [cp, ville].filter(Boolean).join(" ") || null;
  const requestTitle = (r: (typeof inbox)[number]) =>
    [r.client_first_name, r.summary ? shortTitle(r.summary) : r.trade_label]
      .filter(Boolean)
      .join(" · ");
  const byRequest = new Map(inbox.map((r) => [r.request_id, r]));
  return {
    requests: inbox
      .filter(
        (r) =>
          !withChantier.has(r.request_id) &&
          ((r.status === "envoyee" && new Date(r.expires_at) > now) || r.status === "acceptee"),
      )
      .map((r) => ({
        id: r.request_id,
        label: requestTitle(r),
        place: place(r.code_postal, r.ville_nom),
      }))
      // Chantiers « Mes clients » sans visite : la visite se fixe aussi d'ici (F-323).
      .concat(
        chantiers
          .filter((c) => c.origin === "client" && c.status === "rdv_planifie" && !c.appointment_at)
          .map((c) => ({
            id: `${CLIENT_VISIT_PREFIX}${c.chantier_id}`,
            label: [c.client_first_name || c.client_last_name, c.title].filter(Boolean).join(" · "),
            place: place(c.code_postal, c.ville_nom),
          })),
      ),
    chantiers: chantiers
      .filter((c) => !NOT_PLANNABLE.has(c.status))
      .map((c) => ({
        id: c.chantier_id,
        label: [c.title, c.client_last_name || c.client_first_name].filter(Boolean).join(" · "),
        place: place(c.code_postal, c.ville_nom),
      })),
    chantierInfo: Object.fromEntries(
      chantiers.map((c) => [
        c.chantier_id,
        {
          client: [c.client_first_name, c.client_last_name].filter(Boolean).join(" ") || null,
          adresse: c.adresse || null,
          status: c.status,
          requestId: c.request_id,
        },
      ]),
    ),
    pending: (proposals ?? [])
      .filter((p) => p.slots.some((s) => new Date(s) > now))
      .map((p) => {
        const r = byRequest.get(p.request_id);
        return { requestId: p.request_id, title: r ? requestTitle(r) : null, slots: p.slots };
      }),
  };
}

/** Point (latitude, longitude) pour estimer les temps de route (F-203). */
export type AgendaPoint = { lat: number; lng: number };
/** Vue « Équipe » (F-203) : membres et chantiers attribués à chacun. */
export type AgendaTeam = {
  patron: { userId: string; name: string };
  members: { userId: string; name: string; role: string }[];
  /** Chantier → membres attribués. */
  assignments: Record<string, string[]>;
};

const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN);
const point = (v: unknown): AgendaPoint | null => {
  if (!v || typeof v !== "object") return null;
  const { lat, lng } = v as { lat?: unknown; lng?: unknown };
  const p = { lat: num(lat), lng: num(lng) };
  return Number.isFinite(p.lat) && Number.isFinite(p.lng) ? p : null;
};

/**
 * Contexte de l'agenda (F-203) : point de départ de l'artisan, lieu de chaque chantier (temps de
 * route estimés) et, pour le patron ou le chef d'équipe, les membres et leurs chantiers.
 */
export async function agendaContext(): Promise<{
  home: AgendaPoint | null;
  points: Record<string, AgendaPoint>;
  team: AgendaTeam | null;
}> {
  const { supabase } = await requireProSpace();
  const { data } = await supabase.rpc("artisan_agenda_context");
  const ctx = (data ?? {}) as {
    depart?: unknown;
    lieux?: { chantier_id: string; lat: unknown; lng: unknown }[];
    equipe?: {
      patron?: { user_id: string; prenom: string | null } | null;
      membres?: { user_id: string; prenom: string | null; role: string }[];
      attributions?: { chantier_id: string; user_id: string }[];
    } | null;
  };
  const points: Record<string, AgendaPoint> = {};
  for (const l of ctx.lieux ?? []) {
    const p = point(l);
    if (p) points[l.chantier_id] = p;
  }
  const e = ctx.equipe;
  const assignments: Record<string, string[]> = {};
  for (const a of e?.attributions ?? []) {
    assignments[a.chantier_id] = [...(assignments[a.chantier_id] ?? []), a.user_id];
  }
  return {
    home: point(ctx.depart),
    points,
    team:
      e?.patron && (e.membres ?? []).length > 0
        ? {
            patron: { userId: e.patron.user_id, name: e.patron.prenom ?? "" },
            members: (e.membres ?? []).map((m) => ({
              userId: m.user_id,
              name: m.prenom ?? "",
              role: m.role,
            })),
            assignments,
          }
        : null,
  };
}
