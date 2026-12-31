/**
 * Lecture de l'agenda (F-44, F-200, F-206) sans dépendre du serveur : la même fonction sert au
 * premier affichage (client Supabase du serveur) et à la navigation dans le navigateur (client
 * Supabase du navigateur, mode appli, ADR 0405). Les droits sont ceux du compte (RLS).
 */
import {
  agendaItemsFrom,
  isPassingReadFailure,
  worksStarts,
  type Absence,
  type AgendaItem as CoreAgendaItem,
} from "@menao/core";
import type { Database } from "@menao/db";
import type { SupabaseClient } from "@supabase/supabase-js";

export type AgendaClient = SupabaseClient<Database>;

/** Rendez-vous pris par la secrétaire dédiée (ADR 0232), affiché dans le détail du créneau. */
export type SecretaryAppointment = {
  messageId: string;
  /** Fiche de l'appel (F-425), pour y revenir depuis l'agenda. */
  callId: string | null;
  callerName: string;
  callerPhone: string;
  city: string | null;
  reason: string;
  urgent: boolean;
  takenAt: string;
};

/**
 * Élément horaire de l'agenda (F-44), commun avec l'application (`@menao/core`) ; sur le site, un
 * créneau bloqué par la secrétaire porte aussi le détail du rendez-vous.
 */
export type AgendaItem = CoreAgendaItem & { secretary?: SecretaryAppointment };

export type AgendaAbsence = Absence & { id: string; label: string | null };

type Rpc<N extends keyof Database["public"]["Functions"]> =
  Database["public"]["Functions"][N]["Returns"];
/** Demandes et chantiers de l'artisan (titres, lieux, durées des visites). */
export type AgendaActivity = { inbox: Rpc<"artisan_inbox">; chantiers: Rpc<"artisan_chantiers"> };

/**
 * Demandes et chantiers de l'artisan, pour les titres et lieux des éléments. Une panne passagère
 * remonte (l'écran refait la lecture) : elle ne doit jamais s'afficher « 0 demande » (F-406).
 */
export async function fetchActivity(supabase: AgendaClient): Promise<AgendaActivity> {
  const [inbox, chantiers] = await Promise.all([
    supabase.rpc("artisan_inbox"),
    supabase.rpc("artisan_chantiers"),
  ]);
  if (isPassingReadFailure(inbox) || isPassingReadFailure(chantiers))
    throw new Error(`Lecture impossible (${inbox.status}, ${chantiers.status})`);
  return { inbox: inbox.data ?? [], chantiers: chantiers.data ?? [] };
}

/** Premier jour de travaux de ces chantiers (vue « Chantiers », F-451). */
export async function fetchWorkStarts(
  supabase: AgendaClient,
  chantierIds: readonly string[],
): Promise<Record<string, string>> {
  const { data } = await supabase
    .from("chantier_work_slots")
    .select("chantier_id, starts_at")
    .in("chantier_id", [...chantierIds])
    .order("starts_at");
  return worksStarts(data ?? []);
}

/** Absences qui touchent la période (dates AAAA-MM-JJ, bornes incluses), passées comprises. */
export async function fetchAbsences(
  supabase: AgendaClient,
  artisanId: string,
  from: string,
  to: string,
): Promise<AgendaAbsence[]> {
  const { data } = await supabase
    .from("artisan_absences")
    .select("id, starts_on, ends_on, label")
    .eq("artisan_id", artisanId)
    .lte("starts_on", to)
    .gte("ends_on", from)
    .order("starts_on");
  return (data ?? []).map((a) => ({
    id: a.id,
    startsOn: a.starts_on,
    endsOn: a.ends_on,
    label: a.label,
  }));
}

/** Marge de lecture des jours de travaux autour de la période, pour compter « J2/3 » (F-200). */
const WORK_SLOTS_MARGIN_MS = 120 * 86_400_000;

/**
 * Visites planifiées (à leur durée), jours de travaux, démarrages, créneaux bloqués (répétés au
 * besoin), créneaux proposés aux clients et plages occupées du téléphone qui touchent la période
 * (chantiers annulés exclus), assemblés par `agendaItemsFrom` (`@menao/core`).
 * `excludeChantierId` : le rendez-vous en cours de modification ; `activity` : demandes et
 * chantiers déjà lus (sinon relus ici).
 */
export async function fetchAgendaItems(
  supabase: AgendaClient,
  artisanId: string,
  from: Date,
  to: Date,
  excludeChantierId?: string,
  activity?: AgendaActivity,
): Promise<AgendaItem[]> {
  // Un créneau répété commence avant la période : on lit aussi ceux dont la répétition la touche.
  const fromDay = new Date(from.getTime() - 86_400_000).toISOString().slice(0, 10);
  const [
    { chantiers, inbox },
    { data: blocked },
    { data: external },
    { data: appointments },
    { data: workSlots },
    { data: proposals },
  ] = await Promise.all([
    activity ? Promise.resolve(activity) : fetchActivity(supabase),
    supabase
      .from("artisan_blocked_slots")
      .select("id, starts_at, ends_at, label, place, repeat_until, skipped_dates, prive")
      .eq("artisan_id", artisanId)
      .lt("starts_at", to.toISOString())
      .or(`ends_at.gt.${from.toISOString()},repeat_until.gte.${fromDay}`)
      .order("starts_at"),
    // Plages occupées du calendrier du téléphone (ADR 0203).
    supabase
      .from("artisan_external_busy")
      .select("id, starts_at, ends_at")
      .eq("artisan_id", artisanId)
      .lt("starts_at", to.toISOString())
      .gt("ends_at", from.toISOString())
      .order("starts_at"),
    // Durée des visites planifiées (F-200), réponse du client au rappel (F-333).
    supabase
      .from("appointments")
      .select("id, chantier_id, duration_minutes, client_confirmation, reminder_sent_at")
      .eq("status", "planifie"),
    // Jours de travaux (F-200), avec une marge pour compter le rang de chaque jour.
    supabase
      .from("chantier_work_slots")
      .select("id, chantier_id, starts_at, ends_at")
      .eq("artisan_id", artisanId)
      .lt("starts_at", new Date(to.getTime() + WORK_SLOTS_MARGIN_MS).toISOString())
      .gt("ends_at", new Date(from.getTime() - WORK_SLOTS_MARGIN_MS).toISOString()),
    // Créneaux proposés aux clients, en attente de leur choix (ADR 0222).
    supabase
      .from("appointment_proposals")
      .select("id, request_id, slots")
      .eq("artisan_id", artisanId)
      .eq("status", "proposee"),
  ]);
  const visits = new Map((appointments ?? []).map((a) => [a.chantier_id, a]));
  const requests = new Map(inbox.map((r) => [r.request_id, r]));
  const items: AgendaItem[] = agendaItemsFrom({
    chantiers: chantiers.map((c) => ({
      chantierId: c.chantier_id,
      status: c.status,
      title: c.title,
      codePostal: c.code_postal,
      villeNom: c.ville_nom,
      appointmentAt: c.appointment_at,
      appointmentMinutes: visits.get(c.chantier_id)?.duration_minutes ?? null,
      appointmentId: visits.get(c.chantier_id)?.id ?? null,
      clientConfirmation: visits.get(c.chantier_id)?.client_confirmation ?? null,
      // Client du carnet (hors MENAO) : aucun lien de confirmation, donc jamais « En attente ».
      reminderSentAt:
        c.origin === "client" ? null : (visits.get(c.chantier_id)?.reminder_sent_at ?? null),
      startAt: c.start_at,
    })),
    blocked: (blocked ?? []).map((b) => ({
      id: b.id,
      startsAt: b.starts_at,
      endsAt: b.ends_at,
      label: b.label,
      place: b.place,
      repeatUntil: b.repeat_until,
      skippedDates: b.skipped_dates,
      prive: b.prive,
    })),
    external: (external ?? []).map((e) => ({
      id: e.id,
      startsAt: e.starts_at,
      endsAt: e.ends_at,
    })),
    workSlots: (workSlots ?? []).map((w) => ({
      id: w.id,
      chantierId: w.chantier_id,
      startsAt: w.starts_at,
      endsAt: w.ends_at,
    })),
    proposals: (proposals ?? []).map((p) => {
      const r = requests.get(p.request_id);
      return {
        id: p.id,
        requestId: p.request_id,
        slots: p.slots,
        title: r ? [r.client_first_name, r.summary].filter(Boolean).join(" · ") || null : null,
        place: r ? [r.code_postal, r.ville_nom].filter(Boolean).join(" ") || null : null,
      };
    }),
    from,
    to,
    excludeChantierId,
  });
  // Rendez-vous de la secrétaire dédiée (ADR 0232) : client, téléphone et motif du créneau.
  const slotIds = (blocked ?? []).map((b) => b.id);
  if (slotIds.length === 0) return items;
  const { data: messages } = await supabase
    .from("secretary_messages")
    .select(
      "id, blocked_slot_id, caller_name, caller_phone, city, reason, urgent, created_at, secretary_calls(id)",
    )
    .in("blocked_slot_id", slotIds);
  const bySlot = new Map((messages ?? []).map((m) => [m.blocked_slot_id, m]));
  return items.map((item) => {
    const m = item.kind === "creneau" ? bySlot.get(item.seriesId ?? item.id) : undefined;
    return m
      ? {
          ...item,
          secretary: {
            messageId: m.id,
            callId: m.secretary_calls?.id ?? null,
            callerName: m.caller_name,
            callerPhone: m.caller_phone,
            city: m.city,
            reason: m.reason,
            urgent: m.urgent,
            takenAt: m.created_at,
          },
        }
      : item;
  });
}
