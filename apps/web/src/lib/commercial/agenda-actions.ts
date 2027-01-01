"use server";

import {
  TOUR_MAX_STOPS,
  isTourDuration,
  isTourOutcome,
  isTourTrade,
  isValidDate,
  outcomeNextAction,
} from "@menao/core";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { env } from "@/env";
import { getCommercialSpace } from "./space";

/**
 * Écritures de l'agenda, de « À faire », de la présentation et du livre d'or (F-514, ADR 0673). La
 * base refait tous les contrôles ; l'écran a déjà montré le changement et le retire en cas de refus.
 */
export type Done = { ok: true; id?: string } | { ok: false; error: string };

const t = fr.advisor.errors;
const uuid = z.uuid();
const isId = (value: unknown): value is string => uuid.safeParse(value).success;
const optionalId = (value: unknown) => (isId(value) ? value : undefined);
const isInstant = (value: unknown): value is string =>
  typeof value === "string" && !Number.isNaN(new Date(value).getTime());
const SOURCES = ["agenda", "manon", "tournee"] as const;
const KINDS = ["rdv", "appel", "perso"] as const;

async function client() {
  const space = await getCommercialSpace();
  return space.active && !space.demo ? space.supabase : null;
}

/** Refus de la base déjà rédigés pour l'écran (22023, 42501, P0002) ; sinon un message simple. */
function result(error: { code?: string; message: string } | null, id?: string | null): Done {
  if (!error) return id ? { ok: true, id } : { ok: true };
  return {
    ok: false,
    error: ["22023", "42501", "P0002"].includes(error.code ?? "") ? error.message : t.unavailable,
  };
}
const refused: Done = { ok: false, error: t.unavailable };

export async function saveEvent(input: {
  kind: string;
  startsAt: string;
  minutes: number;
  prospectId?: string | null;
  artisanId?: string | null;
  title?: string;
  place?: string;
  note?: string;
}): Promise<Done> {
  const supabase = await client();
  const kind = KINDS.find((k) => k === input?.kind);
  if (!supabase || !kind || !isInstant(input.startsAt)) return refused;
  const { data, error } = await supabase.rpc("commercial_save_event", {
    p_kind: kind,
    p_starts_at: input.startsAt,
    p_minutes: Math.max(15, Math.min(720, Math.round(Number(input.minutes) || 45))),
    p_prospect: optionalId(input.prospectId),
    p_artisan: optionalId(input.artisanId),
    p_title: input.title?.slice(0, 120),
    p_place: input.place?.slice(0, 200),
    p_note: input.note?.slice(0, 1000),
  });
  return result(error, data);
}

export async function moveEntry(source: string, id: string, startsAt: string): Promise<Done> {
  const supabase = await client();
  if (!supabase || !SOURCES.some((s) => s === source) || !isId(id) || !isInstant(startsAt)) {
    return refused;
  }
  const { error } = await supabase.rpc("commercial_move_entry", {
    p_source: source,
    p_id: id,
    p_starts_at: startsAt,
  });
  return result(error);
}

export async function cancelEntry(source: string, id: string, cancel = true): Promise<Done> {
  const supabase = await client();
  if (!supabase || !SOURCES.some((s) => s === source) || !isId(id)) return refused;
  const { error } = await supabase.rpc("commercial_cancel_entry", {
    p_source: source,
    p_id: id,
    p_cancel: cancel,
  });
  return result(error);
}

/** Suite d'un rendez-vous ou d'un arrêt de tournée (`tourId`). « À rappeler » : la date choisie. */
export async function visitOutcome(input: {
  source: "agenda" | "manon" | "arret";
  id: string;
  tourId?: string;
  outcome: string;
  nextActionAt?: string | null;
}): Promise<Done> {
  const supabase = await client();
  if (!supabase || !isId(input?.id) || !isTourOutcome(input.outcome)) return refused;
  const next = isInstant(input.nextActionAt)
    ? input.nextActionAt
    : outcomeNextAction(input.outcome)?.toISOString();
  if (input.source === "arret") {
    if (!isId(input.tourId)) return refused;
    const { error } = await supabase.rpc("commercial_tour_outcome", {
      p_tour: input.tourId,
      p_prospect: input.id,
      p_outcome: input.outcome,
      p_next_action_at: next,
    });
    return result(error);
  }
  const { error } = await supabase.rpc("commercial_entry_outcome", {
    p_source: input.source,
    p_id: input.id,
    p_outcome: input.outcome,
    p_next_action_at: next,
  });
  return result(error);
}

/** Suite d'un appel passé à un prospect : son étape et sa prochaine relance. */
export async function contactOutcome(
  prospectId: string,
  outcome: string,
  nextActionAt: string | null,
): Promise<Done> {
  const supabase = await client();
  if (!supabase || !isId(prospectId) || !isTourOutcome(outcome)) return refused;
  const { error } = await supabase.rpc("commercial_contact_outcome", {
    p_prospect: prospectId,
    p_outcome: outcome,
    p_next_action_at: isInstant(nextActionAt) ? nextActionAt : undefined,
  });
  return result(error);
}

export async function addTask(input: {
  title: string;
  dueOn: string;
  action?: string | null;
  detail?: string | null;
  prospectId?: string | null;
  artisanId?: string | null;
  source?: "perso" | "visite" | "presentation";
}): Promise<Done> {
  const supabase = await client();
  const title = String(input?.title ?? "")
    .trim()
    .slice(0, 140);
  if (!supabase || !title || !isValidDate(input.dueOn)) return refused;
  const { data, error } = await supabase.rpc("commercial_add_task", {
    p_title: title,
    p_due_on: input.dueOn,
    p_action: input.action ?? undefined,
    p_detail: input.detail?.slice(0, 240) || undefined,
    p_prospect: optionalId(input.prospectId),
    p_artisan: optionalId(input.artisanId),
    p_source: input.source ?? "perso",
  });
  return result(error, data);
}

export async function todoDone(subject: string, done: boolean): Promise<Done> {
  const supabase = await client();
  if (!supabase || typeof subject !== "string") return refused;
  const { error } = await supabase.rpc("commercial_todo_done", {
    p_subject: subject,
    p_done: done === true,
  });
  return result(error);
}

/** Tournée rangée dans la semaine ; `startsAt` absent : elle commence maintenant. */
export async function planTour(input: {
  ids: string[];
  trades: string[];
  duration: string;
  meters: number;
  startsAt: string | null;
}): Promise<Done> {
  const ids = Array.isArray(input?.ids) ? input.ids.filter(isId) : [];
  const trades = Array.isArray(input?.trades) ? input.trades.filter(isTourTrade) : [];
  const supabase = await client();
  if (!supabase || !ids.length || ids.length > TOUR_MAX_STOPS || !isTourDuration(input.duration)) {
    return refused;
  }
  const common = {
    p_prospects: ids,
    p_metiers: trades,
    p_duree: input.duration,
    p_distance_m: Math.max(0, Math.min(200_000, Math.round(Number(input.meters) || 0))),
  };
  if (input.startsAt === null) {
    const { data, error } = await supabase.rpc("commercial_start_tour", common);
    return result(error, typeof data === "string" ? data : null);
  }
  if (!isInstant(input.startsAt)) return refused;
  const { data, error } = await supabase.rpc("commercial_plan_tour", {
    ...common,
    p_planned_at: input.startsAt,
  });
  return result(error, data);
}

export async function launchTour(tourId: string): Promise<Done> {
  const supabase = await client();
  if (!supabase || !isId(tourId)) return refused;
  const { error } = await supabase.rpc("commercial_launch_tour", { p_tour: tourId });
  return result(error);
}

export async function closeTour(tourId: string): Promise<Done> {
  const supabase = await client();
  if (!supabase || !isId(tourId)) return refused;
  const { error } = await supabase.rpc("commercial_end_tour", { p_tour: tourId });
  return result(error);
}

/** Présentation au nom de l'artisan : son lien, à envoyer depuis le téléphone du conseiller. */
export async function sendBooklet(input: {
  company: string;
  channel: string;
  contact?: string | null;
  trade?: string | null;
  prospectId?: string | null;
  artisanId?: string | null;
  remindOn?: string | null;
}): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const supabase = await client();
  if (!supabase) return { ok: false, error: t.unavailable };
  const { data, error } = await supabase.rpc("commercial_send_booklet", {
    p_company: String(input?.company ?? "").slice(0, 120),
    p_channel: String(input?.channel ?? ""),
    p_contact: input.contact?.slice(0, 60) || undefined,
    p_trade: input.trade?.slice(0, 40) || undefined,
    p_prospect: optionalId(input.prospectId),
    p_artisan: optionalId(input.artisanId),
    p_remind_on: isValidDate(input.remindOn ?? "") ? (input.remindOn ?? undefined) : undefined,
  });
  const done = result(error, data);
  if (!done.ok) return done;
  return { ok: true, url: `${env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "")}/presentation/${data}` };
}

/** Lien pour laisser un mot dans le livre d'or. */
export async function askWord(
  artisanId: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const supabase = await client();
  if (!supabase || !isId(artisanId)) return { ok: false, error: t.unavailable };
  const { data, error } = await supabase.rpc("commercial_ask_word", { p_artisan: artisanId });
  const done = result(error, data);
  if (!done.ok) return done;
  return { ok: true, url: `${env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "")}/mot/${data}` };
}

export async function seeGuestbook(): Promise<void> {
  const supabase = await client();
  if (supabase) await supabase.rpc("commercial_guestbook_seen");
}

export async function hideWord(id: string): Promise<Done> {
  const supabase = await client();
  if (!supabase || !isId(id)) return refused;
  const { error } = await supabase.rpc("commercial_hide_word", { p_id: id });
  return result(error);
}

/** Responsable (ADR 0673) : une proposition, un bravo, une annonce. */
export async function leadPropose(
  commercialId: string,
  title: string,
  detail: string,
): Promise<Done> {
  const supabase = await client();
  if (!supabase || !isId(commercialId)) return refused;
  const { error } = await supabase.rpc("lead_propose", {
    p_commercial: commercialId,
    p_title: title.slice(0, 140),
    p_detail: detail.slice(0, 200) || undefined,
  });
  return result(error);
}

export async function leadBravo(commercialId: string, body: string): Promise<Done> {
  const supabase = await client();
  if (!supabase || !isId(commercialId)) return refused;
  const { error } = await supabase.rpc("lead_bravo", {
    p_commercial: commercialId,
    p_body: body.slice(0, 400),
  });
  return result(error);
}

export async function leadAnnounce(title: string, body: string): Promise<Done> {
  const supabase = await client();
  if (!supabase) return refused;
  const { error } = await supabase.rpc("lead_announce", {
    p_title: title.slice(0, 120),
    p_body: body.slice(0, 2000),
  });
  return result(error);
}
