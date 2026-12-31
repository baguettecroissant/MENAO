"use server";

import {
  AGENDA_EDITOR_TEXTS,
  VISIT_CANCEL_REASONS,
  WORK_DAYS_MAX,
  applyDaysOff,
  isValidDate,
  parisDateTime,
  seriesEdit,
  workDayBatches,
  type AgendaMove,
  type DaysOffChange,
} from "@menao/core";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { getChantierDetail } from "./chantiers";
import { requireArtisan } from "./requests";

/**
 * Actions de l'écran « Agenda » (F-201) : créer, déplacer, allonger, supprimer depuis la grille.
 * Les contrôles métier sont en base (horaires, durée, droits du patron et du chef) ; ici, la forme
 * des valeurs seulement. Réponse : `{ error }` lisible, ou `{ error: null }` ; `unnotified` : c'est
 * enregistré, mais l'avis au client n'est pas parti (F-491).
 */
export type BoardResult = { error: string | null; unnotified?: boolean };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const uuid = z.uuid();
const ok: BoardResult = { error: null };

const rpcError = (error: { code?: string; message: string }): BoardResult => ({
  error: error.code === "22023" ? error.message : fr.errors.generic,
});
const done = (): BoardResult => {
  revalidatePath("/pro", "layout");
  return ok;
};
const validSlot = (date: string, start: string, end?: string) =>
  isValidDate(date) && TIME.test(start) && (end === undefined || (TIME.test(end) && end > start));

/** Prévient le client des jours de travaux à jour (une seule notification s'ils changent vite). */
async function notifyWorkDays(chantierId: string): Promise<BoardResult> {
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_notify_work_days", { p_chantier_id: chantierId });
  return error ? { ...done(), unnotified: true } : done();
}

/** Déplacer ou allonger une visite, un jour de travaux ou un créneau (glisser-déposer). */
export async function moveAgendaItem(move: AgendaMove, notify: boolean): Promise<BoardResult> {
  const { supabase } = await requireArtisan();
  if (move.kind === "visite") {
    if (!uuid.safeParse(move.chantierId).success || !validSlot(move.date, move.time)) {
      return { error: fr.errors.generic };
    }
    const { error } = await supabase.rpc("artisan_update_appointment", {
      p_chantier_id: move.chantierId,
      p_date: move.date,
      p_time: move.time,
      p_duration_minutes: move.durationMinutes,
    });
    return error ? rpcError(error) : done();
  }
  if (move.kind === "chantier") {
    if (
      !uuid.safeParse(move.id).success ||
      !uuid.safeParse(move.chantierId).success ||
      !validSlot(move.date, move.start, move.end)
    ) {
      return { error: fr.errors.generic };
    }
    const { error } = await supabase.rpc("artisan_save_work_slot", {
      p_id: move.id,
      p_chantier_id: move.chantierId,
      p_date: move.date,
      p_start: move.start,
      p_end: move.end,
    });
    if (error) return rpcError(error);
    return notify ? notifyWorkDays(move.chantierId) : done();
  }
  if (!uuid.safeParse(move.id).success || !validSlot(move.date, move.start, move.end)) {
    return { error: fr.errors.generic };
  }
  // Créneau perso : on garde son motif et son lieu.
  const { data: slot } = await supabase
    .from("artisan_blocked_slots")
    .select("label, place, repeat_until")
    .eq("id", move.id)
    .maybeSingle();
  const { error } = await supabase.rpc("save_artisan_blocked_slot", {
    p_id: move.id,
    p_date: move.date,
    p_start: move.start,
    p_end: move.end,
    ...(slot?.label ? { p_label: slot.label } : {}),
    ...(slot?.place ? { p_place: slot.place } : {}),
    ...(slot?.repeat_until ? { p_repeat_until: slot.repeat_until } : {}),
  });
  return error ? rpcError(error) : done();
}

/** Visite chez le client d'une demande (crée le chantier, comme « Fixer un rendez-vous »). */
export async function createVisit(input: {
  requestId: string;
  date: string;
  time: string;
  durationMinutes: number;
}): Promise<BoardResult> {
  if (!uuid.safeParse(input.requestId).success || !validSlot(input.date, input.time)) {
    return { error: fr.errors.generic };
  }
  const { supabase } = await requireArtisan();
  const { data: chantierId, error } = await supabase.rpc("artisan_fix_appointment", {
    p_request_id: input.requestId,
    p_date: input.date,
    p_time: input.time,
  });
  if (error) return rpcError(error);
  if (input.durationMinutes !== 60 && chantierId) {
    const { error: e } = await supabase.rpc("artisan_update_appointment", {
      p_chantier_id: chantierId,
      p_date: input.date,
      p_time: input.time,
      p_duration_minutes: input.durationMinutes,
    });
    if (e) return rpcError(e);
  }
  return done();
}

/** Un ou plusieurs jours de travaux d'un chantier, mêmes horaires : 120 à venir au plus. */
export async function planWorkDays(input: {
  chantierId: string;
  days: string[];
  start: string;
  end: string;
  notify: boolean;
}): Promise<BoardResult> {
  if (
    !uuid.safeParse(input.chantierId).success ||
    input.days.length === 0 ||
    input.days.some((d) => !validSlot(d, input.start, input.end))
  ) {
    return { error: fr.errors.generic };
  }
  const { supabase } = await requireArtisan();
  const batches = workDayBatches(input.days);
  if (batches.length > 1) {
    // Rien n'est posé à moitié : la limite se vérifie avant le premier envoi.
    const { count } = await supabase
      .from("chantier_work_slots")
      .select("id", { count: "exact", head: true })
      .eq("chantier_id", input.chantierId)
      .gt("ends_at", new Date().toISOString());
    if ((count ?? 0) + input.days.length > WORK_DAYS_MAX) {
      return { error: AGENDA_EDITOR_TEXTS.tooManyDays };
    }
  }
  for (const days of batches) {
    const { error } = await supabase.rpc("artisan_plan_work_days", {
      p_chantier_id: input.chantierId,
      p_days: days,
      p_start: input.start,
      p_end: input.end,
    });
    if (error) return rpcError(error);
  }
  return input.notify ? notifyWorkDays(input.chantierId) : done();
}

/** Retirer un jour de travaux. */
export async function deleteWorkDay(input: {
  id: string;
  chantierId: string;
  notify: boolean;
}): Promise<BoardResult> {
  if (!uuid.safeParse(input.id).success || !uuid.safeParse(input.chantierId).success) {
    return { error: fr.errors.generic };
  }
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_delete_work_slot", { p_id: input.id });
  if (error) return rpcError(error);
  return input.notify ? notifyWorkDays(input.chantierId) : done();
}

/**
 * Créneau « perso / bureau » : ajout ou modification, avec lieu et répétition chaque semaine. Une
 * série modifiée depuis l'une de ses semaines (`occurrence`) garde son premier jour (F-491).
 */
export async function savePersonalSlot(input: {
  id?: string;
  occurrence?: string;
  date: string;
  start: string;
  end: string;
  label: string;
  place: string;
  repeatUntil: string | null;
  /** « Seulement pour moi » (F-493) ; absent : inchangé. */
  prive?: boolean;
}): Promise<BoardResult> {
  if (
    (input.id && !uuid.safeParse(input.id).success) ||
    !validSlot(input.date, input.start, input.end) ||
    (input.repeatUntil !== null && !isValidDate(input.repeatUntil))
  ) {
    return { error: fr.errors.generic };
  }
  const label = input.label.trim().slice(0, 80);
  const place = input.place.trim().slice(0, 120);
  const { supabase } = await requireArtisan();
  let edit: { date: string; skip: string[] } = { date: input.date, skip: [] };
  if (input.id && input.occurrence && isValidDate(input.occurrence) && input.repeatUntil) {
    const { data: series, error: unread } = await supabase
      .from("artisan_blocked_slots")
      .select("starts_at, repeat_until, skipped_dates")
      .eq("id", input.id)
      .maybeSingle();
    if (unread) return { error: fr.errors.generic };
    if (series?.repeat_until) {
      edit = seriesEdit({
        first: parisDateTime(new Date(series.starts_at)).date,
        occurrence: input.occurrence,
        date: input.date,
        until: input.repeatUntil,
        skipped: series.skipped_dates,
      });
    }
  }
  const { error } = await supabase.rpc("save_artisan_blocked_slot", {
    ...(input.id ? { p_id: input.id } : {}),
    p_date: edit.date,
    p_start: input.start,
    p_end: input.end,
    ...(label ? { p_label: label } : {}),
    ...(place ? { p_place: place } : {}),
    ...(input.repeatUntil ? { p_repeat_until: input.repeatUntil } : {}),
    ...(typeof input.prive === "boolean" ? { p_prive: input.prive } : {}),
  });
  if (error) return rpcError(error);
  if (input.id) {
    for (const day of edit.skip) {
      const { error: e } = await supabase.rpc("skip_artisan_blocked_slot_day", {
        p_id: input.id,
        p_day: day,
      });
      if (e) return rpcError(e);
    }
  }
  return done();
}

/** Supprimer un créneau perso (toute la série s'il se répète). */
export async function deletePersonalSlot(id: string): Promise<BoardResult> {
  if (!uuid.safeParse(id).success) return { error: fr.errors.generic };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("delete_artisan_blocked_slot", { p_id: id });
  return error ? rpcError(error) : done();
}

/** « Ce jour seulement » : retire un jour d'un créneau répété, la série reste (F-323). */
export async function skipPersonalSlotDay(seriesId: string, date: string): Promise<BoardResult> {
  if (!uuid.safeParse(seriesId).success || !isValidDate(date)) return { error: fr.errors.generic };
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("skip_artisan_blocked_slot_day", {
    p_id: seriesId,
    p_day: date,
  });
  return error ? rpcError(error) : done();
}

/** Visite chez un client du carnet, hors MENAO (chantier « client », F-323). */
export async function createClientVisit(input: {
  chantierId: string;
  date: string;
  time: string;
  durationMinutes: number;
}): Promise<BoardResult> {
  if (!uuid.safeParse(input.chantierId).success || !validSlot(input.date, input.time)) {
    return { error: fr.errors.generic };
  }
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_plan_client_visit", {
    p_chantier_id: input.chantierId,
    p_date: input.date,
    p_time: input.time,
    p_duration_minutes: input.durationMinutes,
  });
  return error ? rpcError(error) : done();
}

/**
 * Contact du client d'une visite ou d'un chantier, lu à l'ouverture de la fiche de l'agenda
 * (F-323) : téléphone (mêmes droits que la fiche du chantier) et conversation MENAO possible.
 */
export async function agendaContact(
  chantierId: string,
): Promise<{ phone: string | null; requestId: string | null; canMessage: boolean }> {
  const none = { phone: null, requestId: null, canMessage: false };
  if (!uuid.safeParse(chantierId).success) return none;
  const { supabase } = await requireArtisan();
  const detail = await getChantierDetail(supabase, chantierId);
  if (!detail) return none;
  return {
    phone: detail.client.phone,
    requestId: detail.origin === "menao" ? detail.id : null,
    canMessage: detail.origin === "menao",
  };
}

/** « En route » : prévient le client que l'artisan arrive dans `minutes` minutes (F-203). */
export async function onMyWay(chantierId: string, minutes: number): Promise<BoardResult> {
  if (!uuid.safeParse(chantierId).success || !Number.isInteger(minutes)) {
    return { error: fr.errors.generic };
  }
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_on_my_way", {
    p_chantier_id: chantierId,
    p_minutes: minutes,
  });
  return error ? rpcError(error) : ok;
}

/**
 * « Annuler la visite » depuis la fiche de l'agenda (F-333, ADR 0516) : patron ou chef d'équipe,
 * motif en un toucher ; le client est prévenu et le chantier revient en « Rendez-vous à fixer »
 * (contrôles et journal en base).
 */
export async function cancelAgendaVisit(
  appointmentId: string,
  reason: string,
): Promise<BoardResult> {
  if (
    !uuid.safeParse(appointmentId).success ||
    !z.enum(VISIT_CANCEL_REASONS).safeParse(reason).success
  ) {
    return { error: fr.errors.generic };
  }
  const { supabase } = await requireArtisan();
  const { error } = await supabase.rpc("artisan_cancel_visit", {
    p_appointment: appointmentId,
    p_reason: reason,
  });
  return error ? rpcError(error) : done();
}

const day = z.string().refine(isValidDate);
const time = z.string().regex(TIME);
const motif = z.string().max(80).nullish();
const absence = z.object({ startsOn: day, endsOn: day, label: motif });
const slot = z.object({
  date: day,
  start: time,
  end: time,
  label: motif.transform((l) => l ?? null),
});
const daysOffSchema = z.object({
  removeAbsences: z.array(absence.extend({ id: uuid })).max(40),
  addAbsences: z.array(absence).max(200),
  removeSlots: z.array(slot.extend({ id: uuid })).max(200),
  addSlots: z.array(slot).max(200),
});

/**
 * Jours rendus indisponibles ou disponibles depuis la vue Mois (F-469, ADR 0632), et leur
 * annulation. Tout ou rien ; `undo` : le changement inverse.
 */
export async function saveDaysOff(
  input: DaysOffChange,
): Promise<{ error: string | null; undo: DaysOffChange | null }> {
  const parsed = daysOffSchema.safeParse(input);
  if (!parsed.success) return { error: fr.errors.generic, undo: null };
  const { supabase } = await requireArtisan();
  const added = (id: string | null, error: { code?: string; message: string } | null) =>
    error || !id ? { error: (error && rpcError(error).error) || fr.errors.generic } : { id };
  const { error, undo } = await applyDaysOff(parsed.data, {
    addAbsence: async (a) => {
      const { data, error: e } = await supabase.rpc("add_artisan_absence", {
        p_starts_on: a.startsOn,
        p_ends_on: a.endsOn,
        ...(a.label ? { p_label: a.label } : {}),
      });
      return added(data, e);
    },
    deleteAbsence: async (id) => {
      const { error: e } = await supabase.rpc("delete_artisan_absence", { p_id: id });
      return e ? rpcError(e) : ok;
    },
    addSlot: async (s) => {
      const { data, error: e } = await supabase.rpc("save_artisan_blocked_slot", {
        p_date: s.date,
        p_start: s.start,
        p_end: s.end,
        ...(s.label ? { p_label: s.label } : {}),
        // Demi-journée fermée : l'équipe doit la voir, comme une absence.
        p_prive: false,
      });
      return added(data, e);
    },
    deleteSlot: async (id) => {
      const { error: e } = await supabase.rpc("delete_artisan_blocked_slot", { p_id: id });
      return e ? rpcError(e) : ok;
    },
  });
  done();
  return { error, undo: error ? null : undo };
}
