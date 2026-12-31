import {
  AGENDA_MAX_DAYS_AHEAD,
  absenceError,
  applyDaysOff,
  addDays,
  availabilityStatus,
  hoursErrors,
  isValidDate,
  parisToday,
  type AvailabilityStatus,
  type DaysOffChange,
  type HoursRange,
  type Weekday,
} from "@menao/core";
import { absenceSchema, availableFromSchema, hoursSchema } from "@menao/validation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { env } from "./env";
import type { AgendaAbsence } from "./pro-agenda";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";

const t = fr.proAvailability;

export type Availability = {
  today: string;
  status: AvailabilityStatus;
  paused: boolean;
  availableFrom: string | null;
  hours: HoursRange[];
  /** Absences en cours et à venir. */
  absences: AgendaAbsence[];
  /** Lien d'abonnement .ics (servi par le site), s'il a été créé. */
  feed: { url: string; lastReadAt: string | null } | null;
};

/** Absences en cours et à venir, dans l'ordre. */
export async function loadAbsences(artisanId: string, today: string): Promise<AgendaAbsence[]> {
  const { data } = await supabase
    .from("artisan_absences")
    .select("id, starts_on, ends_on, label")
    .eq("artisan_id", artisanId)
    .gte("ends_on", today)
    .order("starts_on");
  return (data ?? []).map((a) => ({
    id: a.id,
    startsOn: a.starts_on,
    endsOn: a.ends_on,
    label: a.label,
  }));
}

/**
 * « Mes disponibilités » (F-44), comme sur le site : statut, date de reprise, horaires de travail,
 * absences en cours et à venir, lien d'abonnement .ics. Lectures avec les droits du compte (RLS).
 * Null en cas d'erreur.
 */
export async function loadAvailability(): Promise<Availability | null> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return null;
  const { data: artisan } = await supabase
    .from("artisans")
    .select("id, paused, available_from")
    .eq("id", await myArtisanKey())
    .maybeSingle();
  if (!artisan) return null;
  const today = parisToday();
  const [{ data: hours }, upcoming, { data: feed }] = await Promise.all([
    supabase
      .from("artisan_hours")
      .select("weekday, start_time, end_time")
      .eq("artisan_id", artisan.id)
      .order("weekday")
      .order("start_time"),
    loadAbsences(artisan.id, today),
    supabase
      .from("artisan_calendar_feeds")
      .select("token, last_read_at")
      .eq("artisan_id", artisan.id)
      .maybeSingle(),
  ]);
  return {
    today,
    status: availabilityStatus({
      paused: artisan.paused,
      availableFrom: artisan.available_from,
      absences: upcoming,
      today,
    }),
    paused: artisan.paused,
    availableFrom: artisan.available_from,
    hours: (hours ?? []).map((h) => ({
      weekday: h.weekday as Weekday,
      start: h.start_time.slice(0, 5),
      end: h.end_time.slice(0, 5),
    })),
    absences: upcoming,
    feed: feed
      ? { url: `${env.siteUrl}/calendrier/${feed.token}.ics`, lastReadAt: feed.last_read_at }
      : null,
  };
}

/** Erreur de la base affichable telle quelle (règle métier), sinon message générique. */
const rpcError = (error: { code?: string; message: string }) =>
  error.code === "22023" ? error.message : fr.errors.generic;

type Outcome = { success: string } | { error: string };

/** F-44 : pause (retiré des recherches) ou reprise des demandes. */
export async function setPaused(paused: boolean): Promise<Outcome> {
  const { error } = await supabase.rpc("set_artisan_paused", { p_paused: paused });
  if (error) return { error: rpcError(error) };
  return { success: paused ? t.status.paused : t.status.resumed };
}

/** F-44 : « Nouveaux chantiers à partir du » (vide ou date passée : dès maintenant). */
export async function setAvailableFrom(value: string): Promise<Outcome> {
  const parsed = availableFromSchema.safeParse(value);
  if (!parsed.success || (parsed.data !== "" && !isValidDate(parsed.data))) {
    return { error: t.from.errors.invalide };
  }
  const today = parisToday();
  if (parsed.data > addDays(today, AGENDA_MAX_DAYS_AHEAD)) return { error: t.from.errors.tropLoin };
  const { error } = await supabase.rpc(
    "set_artisan_available_from",
    parsed.data > today ? { p_date: parsed.data } : {},
  );
  if (error) return { error: rpcError(error) };
  return { success: t.from.saved };
}

/** F-44 : horaires de la semaine, contrôlés comme sur le site puis remplacés en une fois. */
export async function saveHours(hours: HoursRange[]): Promise<Outcome> {
  const parsed = hoursSchema.safeParse(hours);
  if (!parsed.success) return { error: t.hours.errors.format };
  const issue = hoursErrors(parsed.data);
  if (issue) return { error: t.hours.errors[issue] };
  const { error } = await supabase.rpc("set_artisan_hours", { p_hours: parsed.data });
  if (error) return { error: rpcError(error) };
  return { success: t.hours.saved };
}

export type AbsenceInput = { startsOn: string; endsOn: string; label: string };
export type AbsenceErrors = Partial<Record<keyof AbsenceInput, string>>;

/** F-44 : absence sur des journées entières (congés, formation, fermeture…). */
export async function addAbsence(
  input: AbsenceInput,
): Promise<{ fields: AbsenceErrors } | Outcome> {
  const parsed = absenceSchema.safeParse(input);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error).fieldErrors;
    return {
      fields: {
        startsOn: flat.startsOn?.[0],
        endsOn: flat.endsOn?.[0],
        label: flat.label?.[0],
      },
    };
  }
  const issue = absenceError(parsed.data.startsOn, parsed.data.endsOn, parisToday());
  if (issue) {
    const field = issue === "invalide" || issue === "trop_loin" ? "startsOn" : "endsOn";
    return { fields: { [field]: t.absences.errors[issue] } };
  }
  const { error } = await supabase.rpc("add_artisan_absence", {
    p_starts_on: parsed.data.startsOn,
    p_ends_on: parsed.data.endsOn,
    ...(parsed.data.label ? { p_label: parsed.data.label } : {}),
  });
  if (error) return { error: rpcError(error) };
  return { success: t.absences.added };
}

export async function deleteAbsence(id: string): Promise<Outcome> {
  const { error } = await supabase.rpc("delete_artisan_absence", { p_id: id });
  if (error) return { error: rpcError(error) };
  return { success: t.absences.removed };
}

/**
 * Jours rendus indisponibles ou disponibles depuis la vue Mois (F-469, ADR 0632), et leur
 * annulation : mêmes règles que sur le site. Tout ou rien ; `undo` : le changement inverse.
 */
export async function saveDaysOff(
  change: DaysOffChange,
): Promise<{ error: string | null; undo: DaysOffChange }> {
  const added = (id: string | null, error: { code?: string; message: string } | null) =>
    error || !id ? { error: error ? rpcError(error) : fr.errors.generic } : { id };
  return applyDaysOff(change, {
    addAbsence: async (a) => {
      const { data, error } = await supabase.rpc("add_artisan_absence", {
        p_starts_on: a.startsOn,
        p_ends_on: a.endsOn,
        ...(a.label ? { p_label: a.label } : {}),
      });
      return added(data, error);
    },
    deleteAbsence: async (id) => {
      const { error } = await supabase.rpc("delete_artisan_absence", { p_id: id });
      return { error: error ? rpcError(error) : null };
    },
    addSlot: async (s) => {
      const { data, error } = await supabase.rpc("save_artisan_blocked_slot", {
        p_date: s.date,
        p_start: s.start,
        p_end: s.end,
        ...(s.label ? { p_label: s.label } : {}),
        // Demi-journée fermée : l'équipe doit la voir, comme une absence.
        p_prive: false,
      });
      return added(data, error);
    },
    deleteSlot: async (id) => {
      const { error } = await supabase.rpc("delete_artisan_blocked_slot", { p_id: id });
      return { error: error ? rpcError(error) : null };
    },
  });
}

/** F-44 : crée le lien d'abonnement .ics, ou le remplace (l'ancien cesse de fonctionner). */
export async function renewCalendarFeed(renewing: boolean): Promise<Outcome> {
  const { error } = await supabase.rpc("renew_artisan_calendar_feed");
  if (error) return { error: rpcError(error) };
  return { success: renewing ? t.sync.renewed : t.sync.created };
}

export async function disableCalendarFeed(): Promise<Outcome> {
  const { error } = await supabase.rpc("disable_artisan_calendar_feed");
  if (error) return { error: rpcError(error) };
  return { success: t.sync.disabled };
}
