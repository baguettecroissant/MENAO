import {
  AGENDA_EDITOR_TEXTS,
  CLIENT_VISIT_PREFIX,
  WORK_DAYS_MAX,
  shortTitle,
  addDays,
  agendaItemsFrom,
  availabilityStatus,
  mondayOf,
  parseAgendaTeam,
  blockedSlotError,
  parisDateTime,
  parisLocalToDate,
  parisToday,
  seriesEdit,
  suggestSlots,
  workDayBatches,
  worksStarts,
  type Absence,
  type AgendaItem,
  type AgendaMove,
  type AgendaTeam,
  type AvailabilityStatus,
  type HoursRange,
  type Weekday,
} from "@menao/core";
import { blockedSlotSchema, parseArtisanChantierDetail } from "@menao/validation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { toast } from "@/ui/toast";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";
import { toClientConfirmation, type VisitConfirmation } from "./agenda-view";
import { exampleAgendaWeek } from "./example-data";
import { examplesActive } from "./examples";

export type AgendaAbsence = Absence & { id: string; label: string | null };

/**
 * Élément de l'agenda avec ce que la journée affiche en plus (refonte « Nette », lot 4) : nom du
 * client du chantier, et rendez-vous pris par la secrétaire (créneau bloqué par Manon, ADR 0232)
 * avec le motif de l'appel, le nom et la commune de l'appelant.
 */
export type AgendaEntry = AgendaItem & {
  client: string | null;
  secretary: {
    reason: string;
    caller: string;
    callerPhone: string | null;
    city: string | null;
  } | null;
  /** Visite : rendez-vous en base et réponse du client au rappel (lot 6, F-333). */
  visit?: VisitConfirmation | null;
};

export type AgendaWeek = {
  /** Lundi de la semaine affichée (AAAA-MM-JJ). */
  monday: string;
  today: string;
  /** Statut de disponibilité (pause, congés, à partir du…), comme le menu du site. */
  availability: AvailabilityStatus;
  hours: HoursRange[];
  items: AgendaEntry[];
  /** Absences qui touchent la semaine. */
  absences: AgendaAbsence[];
};

const toAbsence = (a: {
  id: string;
  starts_on: string;
  ends_on: string;
  label: string | null;
}) => ({
  id: a.id,
  startsOn: a.starts_on,
  endsOn: a.ends_on,
  label: a.label,
});

/** Artisan du compte connecté (les lectures sont filtrées dessus, comme sur le site). */
async function myArtisan() {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return null;
  const { data } = await supabase
    .from("artisans")
    .select("id, paused, available_from")
    .eq("id", await myArtisanKey())
    .maybeSingle();
  return data;
}

/** Horaires de travail (HH:MM), dans l'ordre de la semaine. */
async function fetchHours(artisanId: string): Promise<HoursRange[]> {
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
}

/** Absences qui touchent la période (dates AAAA-MM-JJ, bornes incluses, `to` facultatif). */
async function fetchAbsences(artisanId: string, from: string, to?: string) {
  let query = supabase
    .from("artisan_absences")
    .select("id, starts_on, ends_on, label")
    .eq("artisan_id", artisanId)
    .gte("ends_on", from);
  if (to) query = query.lte("starts_on", to);
  const { data } = await query.order("starts_on");
  return (data ?? []).map(toAbsence);
}

/**
 * Colonnes des rendez-vous lues par l'agenda. `client_confirmation` et `client_confirmed_at`
 * (lot 6, F-333) peuvent manquer des types générés : la liste est un texte quelconque et chaque
 * ligne est relue par `appointmentRows`.
 */
const APPOINTMENT_COLUMNS: string =
  "id, chantier_id, duration_minutes, status, reminder_sent_at, client_confirmation, client_confirmed_at";

const appointmentRowSchema = z.object({
  id: z.string(),
  chantier_id: z.string(),
  duration_minutes: z.number(),
  status: z.string(),
  reminder_sent_at: z.string().nullish(),
  client_confirmation: z.string().nullish(),
  client_confirmed_at: z.string().nullish(),
});

/** Lignes de rendez-vous lisibles ; une ligne inattendue est ignorée. */
function appointmentRows(data: unknown) {
  if (!Array.isArray(data)) return [];
  return data.flatMap((row: unknown) => {
    const parsed = appointmentRowSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Marge de lecture des jours de travaux autour de la période, pour compter « J2/3 » (F-200). */
const WORK_SLOTS_MARGIN_MS = 120 * 86_400_000;

/**
 * Visites (à leur durée), jours de travaux, démarrages, créneaux bloqués (répétés au besoin),
 * créneaux proposés aux clients et plages occupées du téléphone qui touchent la période
 * (`agendaItemsFrom`, comme sur le site). Null en cas d'erreur.
 */
async function fetchItems(
  artisanId: string,
  from: Date,
  to: Date,
  excludeChantierId?: string,
): Promise<(AgendaItem & { client: string | null; visit: VisitConfirmation | null })[] | null> {
  // Un créneau répété commence avant la période : on lit aussi ceux dont la répétition la touche.
  const fromDay = new Date(from.getTime() - 86_400_000).toISOString().slice(0, 10);
  const [chantiers, blocked, external, appointments, workSlots, proposals, inbox] =
    await Promise.all([
      supabase.rpc("artisan_chantiers"),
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
      // Durée des visites planifiées, ou faites (F-200, F-268 : une visite passée reste affichée),
      // et réponse du client au rappel (lot 6, F-333).
      supabase
        .from("appointments")
        .select(APPOINTMENT_COLUMNS)
        .in("status", ["planifie", "effectue"]),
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
      supabase.rpc("artisan_inbox"),
    ]);
  if (chantiers.error) return null;
  // Base pas encore à jour (colonnes du lot 6 absentes) : les durées restent lues sans elles.
  const visits = appointmentRows(
    appointments.error
      ? (
          await supabase
            .from("appointments")
            .select("id, chantier_id, duration_minutes, status, reminder_sent_at")
            .in("status", ["planifie", "effectue"])
        ).data
      : appointments.data,
  );
  const minutes = new Map(visits.map((a) => [a.chantier_id, a.duration_minutes]));
  // Un seul rendez-vous affiché par chantier : le planifié l'emporte sur l'effectué.
  const confirmations = new Map<string, VisitConfirmation>();
  for (const a of [...visits].sort(
    (x, y) => (x.status === "planifie" ? 1 : 0) - (y.status === "planifie" ? 1 : 0),
  )) {
    confirmations.set(a.chantier_id, {
      appointmentId: a.id,
      confirmation: toClientConfirmation(a.client_confirmation),
      confirmedAt: a.client_confirmed_at ?? null,
      reminderSentAt: a.reminder_sent_at ?? null,
    });
  }
  const requests = new Map((inbox.data ?? []).map((r) => [r.request_id, r]));
  const items = agendaItemsFrom({
    chantiers: (chantiers.data ?? []).map((c) => ({
      chantierId: c.chantier_id,
      status: c.status,
      title: c.title,
      codePostal: c.code_postal,
      villeNom: c.ville_nom,
      appointmentAt: c.appointment_at as string | null,
      appointmentMinutes: minutes.get(c.chantier_id) ?? null,
      startAt: c.start_at as string | null,
    })),
    blocked: (blocked.data ?? []).map((b) => ({
      id: b.id,
      startsAt: b.starts_at,
      endsAt: b.ends_at,
      label: b.label,
      place: b.place,
      repeatUntil: b.repeat_until,
      skippedDates: b.skipped_dates,
      prive: b.prive,
    })),
    workSlots: (workSlots.data ?? []).map((w) => ({
      id: w.id,
      chantierId: w.chantier_id,
      startsAt: w.starts_at,
      endsAt: w.ends_at,
    })),
    proposals: (proposals.data ?? []).map((p) => {
      const r = requests.get(p.request_id);
      return {
        id: p.id,
        requestId: p.request_id,
        slots: p.slots,
        title: r ? [r.client_first_name, r.summary].filter(Boolean).join(" · ") || null : null,
        place: r ? [r.code_postal, r.ville_nom].filter(Boolean).join(" ") || null : null,
      };
    }),
    external: (external.data ?? []).map((e) => ({
      id: e.id,
      startsAt: e.starts_at,
      endsAt: e.ends_at,
    })),
    from,
    to,
    excludeChantierId,
  });
  const clients = new Map(
    (chantiers.data ?? []).map((c) => [
      c.chantier_id,
      [c.client_first_name, c.client_last_name].filter(Boolean).join(" ") || null,
    ]),
  );
  return items.map((i) => ({
    ...i,
    client: i.chantierId ? (clients.get(i.chantierId) ?? null) : null,
    visit: i.kind === "visite" && i.chantierId ? (confirmations.get(i.chantierId) ?? null) : null,
  }));
}

/**
 * Rendez-vous pris par la secrétaire parmi des créneaux bloqués (ADR 0232) : motif de l'appel, nom
 * et commune de l'appelant, déjà lisibles par l'artisan (RLS : le patron seulement). Vide sinon.
 */
async function fetchSecretaryBookings(slotIds: string[]) {
  const out = new Map<string, NonNullable<AgendaEntry["secretary"]>>();
  if (slotIds.length === 0) return out;
  const { data } = await supabase
    .from("secretary_messages")
    .select("blocked_slot_id, reason, caller_name, caller_phone, city")
    .in("blocked_slot_id", slotIds);
  for (const m of data ?? []) {
    if (m.blocked_slot_id) {
      out.set(m.blocked_slot_id, {
        reason: m.reason,
        caller: m.caller_name,
        callerPhone: m.caller_phone,
        city: m.city,
      });
    }
  }
  return out;
}

/**
 * Semaine de l'agenda de l'artisan (F-44), comme sur le site : horaires de travail, visites,
 * démarrages et créneaux bloqués, absences, statut de disponibilité. Lectures avec les droits du
 * compte (RLS), filtrées sur l'artisan. Null en cas d'erreur.
 */
export async function loadAgendaWeek(monday: string): Promise<AgendaWeek | null> {
  if (examplesActive()) return exampleAgendaWeek(monday);
  const artisan = await myArtisan();
  if (!artisan) return null;
  const today = parisToday();
  const from = parisLocalToDate(monday, "00:00");
  const to = parisLocalToDate(addDays(monday, 7), "00:00");
  const [hours, items, absences, upcoming] = await Promise.all([
    fetchHours(artisan.id),
    fetchItems(artisan.id, from, to),
    fetchAbsences(artisan.id, monday, addDays(monday, 6)),
    // Absences en cours et à venir : statut de disponibilité, comme le menu du site.
    fetchAbsences(artisan.id, today),
  ]);
  if (!items) return null;
  const secretary = await fetchSecretaryBookings(
    items.flatMap((i) => (i.kind === "creneau" ? [i.seriesId ?? i.id] : [])),
  );
  return {
    monday,
    today,
    availability: availabilityStatus({
      paused: artisan.paused,
      availableFrom: artisan.available_from,
      absences: upcoming,
      today,
    }),
    hours,
    items: items.map((i) => ({ ...i, secretary: secretary.get(i.seriesId ?? i.id) ?? null })),
    absences,
  };
}

/**
 * Rendez-vous des prochains jours (synchronisation avec le calendrier du téléphone, ADR 0203) :
 * visites, démarrages, créneaux bloqués et plages déjà lues. Null sans artisan ou en cas d'erreur.
 */
export async function loadUpcomingAgendaItems(from: Date, to: Date): Promise<AgendaItem[] | null> {
  if (examplesActive()) return null;
  const artisan = await myArtisan();
  if (!artisan) return null;
  return fetchItems(artisan.id, from, to);
}

/** Contexte des formulaires de rendez-vous (F-18, F-44) : créneaux libres et avertissements. */
export type AppointmentAgenda = {
  hours: HoursRange[];
  absences: AgendaAbsence[];
  busy: Pick<AgendaItem, "kind" | "start" | "durationMinutes" | "title">[];
  /** Instants ISO proposés (vide pour la date de démarrage). */
  suggestions: string[];
};

/**
 * Agenda d'un formulaire de rendez-vous ou de démarrage, comme sur le site : horaires, absences à
 * venir, éléments de l'année (`excludeChantierId` : le rendez-vous modifié) et créneaux libres
 * (`suggestSlots`). Null en cas d'erreur : le formulaire reste utilisable sans.
 */
export async function loadAppointmentAgenda({
  excludeChantierId,
  withSuggestions = true,
}: {
  excludeChantierId?: string;
  withSuggestions?: boolean;
} = {}): Promise<AppointmentAgenda | null> {
  const artisan = await myArtisan();
  if (!artisan) return null;
  const now = new Date();
  const [hours, items, absences] = await Promise.all([
    fetchHours(artisan.id),
    fetchItems(
      artisan.id,
      new Date(now.getTime() - 86_400_000),
      new Date(now.getTime() + 366 * 86_400_000),
      excludeChantierId,
    ),
    fetchAbsences(artisan.id, parisToday()),
  ]);
  if (!items) return null;
  const busy = items.map(({ kind, start, durationMinutes, title }) => ({
    kind,
    start,
    durationMinutes,
    title,
  }));
  return {
    hours,
    absences,
    busy,
    suggestions: withSuggestions
      ? // Jours libres d'abord, dans la semaine qui vient (F-203).
        suggestSlots({ hours, absences, busy, now, preferFree: true }).map((d) => d.toISOString())
      : [],
  };
}

/** Erreur de la base affichable telle quelle (règle métier), sinon message générique. */
const rpcError = (error: { code?: string; message: string }) =>
  error.code === "22023" ? error.message : fr.errors.generic;

export type BlockedSlotInput = { date: string; start: string; end: string; label: string };
export type BlockedSlotErrors = Partial<Record<keyof BlockedSlotInput, string>>;

/**
 * F-44 « Bloquer un créneau » sur une journée, contrôlé comme sur le site (`blockedSlotSchema`,
 * `blockedSlotError`, puis la base). Renvoie les erreurs par champ, ou null.
 */
export async function addBlockedSlot(
  input: BlockedSlotInput,
): Promise<{ fields: BlockedSlotErrors } | { error: string } | null> {
  const parsed = blockedSlotSchema.safeParse(input);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error).fieldErrors;
    return {
      fields: {
        date: flat.date?.[0],
        start: flat.start?.[0],
        end: flat.end?.[0],
        label: flat.label?.[0],
      },
    };
  }
  const { date, start, end, label } = parsed.data;
  const issue = blockedSlotError(date, start, end, new Date());
  if (issue) {
    return { fields: { [issue === "ordre" ? "end" : "date"]: fr.proAgenda.block.errors[issue] } };
  }
  const { error } = await supabase.rpc("add_artisan_blocked_slot", {
    p_date: date,
    p_start: start,
    p_end: end,
    ...(label ? { p_label: label } : {}),
  });
  return error ? { error: rpcError(error) } : null;
}

/** F-44 « Libérer » un créneau bloqué. Renvoie le message d'erreur, ou null. */
export async function deleteBlockedSlot(id: string): Promise<string | null> {
  const { error } = await supabase.rpc("delete_artisan_blocked_slot", { p_id: id });
  return error ? rpcError(error) : null;
}

/** « Supprimer ce jour » : retire un jour d'un créneau répété, la série reste (F-323). */
export async function skipBlockedSlotDay(seriesId: string, day: string): Promise<string | null> {
  const { error } = await supabase.rpc("skip_artisan_blocked_slot_day", {
    p_id: seriesId,
    p_day: day,
  });
  return error ? rpcError(error) : null;
}

/** Visite chez un client du carnet, hors MENAO (chantier « client », F-323). */
export async function planClientVisit(input: {
  chantierId: string;
  date: string;
  time: string;
  durationMinutes: number;
}): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_plan_client_visit", {
    p_chantier_id: input.chantierId,
    p_date: input.date,
    p_time: input.time,
    p_duration_minutes: input.durationMinutes,
  });
  return error ? rpcError(error) : null;
}

/**
 * Contact du client d'une visite ou d'un chantier, lu à l'ouverture de la fiche (F-323) :
 * téléphone (mêmes droits que la fiche du chantier) et conversation MENAO possible.
 */
export async function agendaContact(
  chantierId: string,
): Promise<{ phone: string | null; canMessage: boolean }> {
  const { data } = await supabase.rpc("artisan_chantier_detail", { p_chantier_id: chantierId });
  const detail = parseArtisanChantierDetail(data);
  if (!detail) return { phone: null, canMessage: false };
  return { phone: detail.client.phone, canMessage: detail.origin === "menao" };
}

// ---------------------------------------------------------------------------
// Agenda de l'appli (F-202) : période quelconque, choix de la saisie rapide, enregistrements.
// ---------------------------------------------------------------------------

/** Éléments, horaires et absences d'une période (vue Jour : la semaine ; vue Mois : le mois). */
export type AgendaRange = Omit<AgendaWeek, "monday"> & { first: string; last: string };

/**
 * Période de l'agenda, du premier au dernier jour inclus, avec les droits du compte (RLS). Pages
 * d'exemple : les semaines d'exemple mises bout à bout. Null en cas d'erreur.
 */
export async function loadAgendaRange(first: string, last: string): Promise<AgendaRange | null> {
  if (examplesActive()) {
    const weeks: AgendaWeek[] = [];
    for (let monday = mondayOf(first); monday <= last; monday = addDays(monday, 7)) {
      weeks.push(exampleAgendaWeek(monday));
    }
    const base = weeks[0];
    if (!base) return null;
    return {
      ...base,
      first,
      last,
      items: weeks.flatMap((w) => w.items),
      absences: weeks.flatMap((w) => w.absences),
    };
  }
  const artisan = await myArtisan();
  if (!artisan) return null;
  const today = parisToday();
  const [hours, items, absences, upcoming] = await Promise.all([
    fetchHours(artisan.id),
    fetchItems(
      artisan.id,
      parisLocalToDate(first, "00:00"),
      parisLocalToDate(addDays(last, 1), "00:00"),
    ),
    fetchAbsences(artisan.id, first, last),
    fetchAbsences(artisan.id, today),
  ]);
  if (!items) return null;
  const secretary = await fetchSecretaryBookings(
    items.flatMap((i) => (i.kind === "creneau" ? [i.seriesId ?? i.id] : [])),
  );
  return {
    first,
    last,
    today,
    availability: availabilityStatus({
      paused: artisan.paused,
      availableFrom: artisan.available_from,
      absences: upcoming,
      today,
    }),
    hours,
    items: items.map((i) => ({ ...i, secretary: secretary.get(i.seriesId ?? i.id) ?? null })),
    absences,
  };
}

/** Premier jour de travaux de ces chantiers (vue « Chantiers », F-451). */
export async function loadWorkStarts(
  chantierIds: readonly string[],
): Promise<Record<string, string>> {
  if (examplesActive() || chantierIds.length === 0) return {};
  const { data } = await supabase
    .from("chantier_work_slots")
    .select("chantier_id, starts_at")
    .in("chantier_id", [...chantierIds])
    .order("starts_at");
  return worksStarts(data ?? []);
}

/** Demande qui attend une visite, ou chantier à planifier (saisie rapide). */
export type AgendaChoice = {
  id: string;
  label: string;
  place: string | null;
  /** Client du carnet, sans compte MENAO : aucun avis ne part, l'artisan le prévient lui-même. */
  offMenao?: boolean;
};
/** Client et adresse d'un chantier (fiche). */
export type AgendaChantierInfo = {
  client: string | null;
  adresse: string | null;
  place: string | null;
  /** Étape du chantier : une visite ne bouge plus une fois le devis parti (F-491). */
  status?: string;
};

const NOT_PLANNABLE = new Set(["annule", "cloture", "devis_refuse"]);

/** Demandes qui attendent une visite, chantiers à planifier, client et adresse des chantiers. */
export async function loadAgendaChoices(): Promise<{
  requests: AgendaChoice[];
  chantiers: AgendaChoice[];
  chantierInfo: Record<string, AgendaChantierInfo>;
}> {
  const empty = { requests: [], chantiers: [], chantierInfo: {} };
  if (examplesActive()) return empty;
  const [inbox, chantiers] = await Promise.all([
    supabase.rpc("artisan_inbox"),
    supabase.rpc("artisan_chantiers"),
  ]);
  if (inbox.error || chantiers.error) return empty;
  const now = new Date();
  const place = (cp: string | null, ville: string | null) =>
    [cp, ville].filter(Boolean).join(" ") || null;
  const withChantier = new Set((chantiers.data ?? []).map((c) => c.request_id));
  return {
    requests: (inbox.data ?? [])
      .filter(
        (r) =>
          !withChantier.has(r.request_id) &&
          ((r.status === "envoyee" && new Date(r.expires_at) > now) || r.status === "acceptee"),
      )
      .map((r) => ({
        id: r.request_id,
        label: [r.client_first_name, r.summary ? shortTitle(r.summary) : r.trade_label]
          .filter(Boolean)
          .join(" · "),
        place: place(r.code_postal, r.ville_nom),
      }))
      // Chantiers « Mes clients » sans visite : la visite se fixe aussi d'ici (F-323).
      .concat(
        (chantiers.data ?? [])
          .filter((c) => c.origin === "client" && c.status === "rdv_planifie" && !c.appointment_at)
          .map((c) => ({
            id: `${CLIENT_VISIT_PREFIX}${c.chantier_id}`,
            label: [c.client_first_name || c.client_last_name, c.title].filter(Boolean).join(" · "),
            place: place(c.code_postal, c.ville_nom),
          })),
      ),
    chantiers: (chantiers.data ?? [])
      .filter((c) => !NOT_PLANNABLE.has(c.status))
      .map((c) => ({
        id: c.chantier_id,
        label: [c.title, c.client_last_name || c.client_first_name].filter(Boolean).join(" · "),
        place: place(c.code_postal, c.ville_nom),
        offMenao: c.origin === "client",
      })),
    chantierInfo: Object.fromEntries(
      (chantiers.data ?? []).map((c) => [
        c.chantier_id,
        {
          client: [c.client_first_name, c.client_last_name].filter(Boolean).join(" ") || null,
          adresse: c.adresse || null,
          place: place(c.code_postal, c.ville_nom),
          status: c.status,
        },
      ]),
    ),
  };
}

/** Prévient le client des jours de travaux à jour (une seule notification s'ils changent vite). */
async function notifyWorkDays(chantierId: string): Promise<null> {
  const { error } = await supabase.rpc("artisan_notify_work_days", { p_chantier_id: chantierId });
  // C'est enregistré : l'avis manqué se dit à part, après le message de réussite (F-491).
  if (error) setTimeout(() => toast.info(AGENDA_EDITOR_TEXTS.savedUnnotified), 600);
  return null;
}

/** Déplacer ou allonger une visite, un jour de travaux ou un créneau. Erreur, ou null. */
export async function moveAgendaItem(move: AgendaMove, notify: boolean): Promise<string | null> {
  if (move.kind === "visite") {
    const { error } = await supabase.rpc("artisan_update_appointment", {
      p_chantier_id: move.chantierId,
      p_date: move.date,
      p_time: move.time,
      p_duration_minutes: move.durationMinutes,
    });
    return error ? rpcError(error) : null;
  }
  if (move.kind === "chantier") {
    const { error } = await supabase.rpc("artisan_save_work_slot", {
      p_id: move.id,
      p_chantier_id: move.chantierId,
      p_date: move.date,
      p_start: move.start,
      p_end: move.end,
    });
    if (error) return rpcError(error);
    return notify ? notifyWorkDays(move.chantierId) : null;
  }
  const { data: slot } = await supabase
    .from("artisan_blocked_slots")
    .select("label, place, repeat_until")
    .eq("id", move.id)
    .maybeSingle();
  return savePersonalSlot({
    id: move.id,
    date: move.date,
    start: move.start,
    end: move.end,
    label: slot?.label ?? "",
    place: slot?.place ?? "",
    repeatUntil: slot?.repeat_until ?? null,
  });
}

/** Visite chez le client d'une demande (crée le chantier, comme « Fixer un rendez-vous »). */
export async function createVisit(input: {
  requestId: string;
  date: string;
  time: string;
  durationMinutes: number;
}): Promise<string | null> {
  const { data: chantierId, error } = await supabase.rpc("artisan_fix_appointment", {
    p_request_id: input.requestId,
    p_date: input.date,
    p_time: input.time,
  });
  if (error) return rpcError(error);
  if (input.durationMinutes === 60 || !chantierId) return null;
  const { error: e } = await supabase.rpc("artisan_update_appointment", {
    p_chantier_id: chantierId,
    p_date: input.date,
    p_time: input.time,
    p_duration_minutes: input.durationMinutes,
  });
  return e ? rpcError(e) : null;
}

/** Un ou plusieurs jours de travaux d'un chantier, mêmes horaires : 120 à venir au plus. */
export async function planWorkDays(input: {
  chantierId: string;
  days: string[];
  start: string;
  end: string;
  notify: boolean;
}): Promise<string | null> {
  const batches = workDayBatches(input.days);
  if (batches.length > 1) {
    // Rien n'est posé à moitié : la limite se vérifie avant le premier envoi.
    const { count } = await supabase
      .from("chantier_work_slots")
      .select("id", { count: "exact", head: true })
      .eq("chantier_id", input.chantierId)
      .gt("ends_at", new Date().toISOString());
    if ((count ?? 0) + input.days.length > WORK_DAYS_MAX) return AGENDA_EDITOR_TEXTS.tooManyDays;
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
  return input.notify ? notifyWorkDays(input.chantierId) : null;
}

/** Retirer un jour de travaux ; `notify` : le client est prévenu des dates restantes. */
export async function deleteWorkDay(
  id: string,
  chantierId: string,
  notify: boolean,
): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_delete_work_slot", { p_id: id });
  if (error) return rpcError(error);
  return notify ? notifyWorkDays(chantierId) : null;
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
}): Promise<string | null> {
  const label = input.label.trim().slice(0, 80);
  const place = input.place.trim().slice(0, 120);
  let edit: { date: string; skip: string[] } = { date: input.date, skip: [] };
  if (input.id && input.occurrence && input.repeatUntil) {
    const { data: series, error: unread } = await supabase
      .from("artisan_blocked_slots")
      .select("starts_at, repeat_until, skipped_dates")
      .eq("id", input.id)
      .maybeSingle();
    if (unread) return rpcError(unread);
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
    ...(input.prive === undefined ? {} : { p_prive: input.prive }),
  });
  if (error) return rpcError(error);
  for (const day of input.id ? edit.skip : []) {
    const failed = await skipBlockedSlotDay(input.id ?? "", day);
    if (failed) return failed;
  }
  return null;
}

/** Point (latitude, longitude) pour estimer les temps de route (F-203). */
export type AgendaPoint = { lat: number; lng: number };

const toPoint = (v: unknown): AgendaPoint | null => {
  if (!v || typeof v !== "object") return null;
  const { lat, lng } = v as { lat?: unknown; lng?: unknown };
  const p = { lat: Number(lat), lng: Number(lng) };
  return Number.isFinite(p.lat) && Number.isFinite(p.lng) ? p : null;
};

/** Point de départ, lieu de chaque chantier visible (F-203) et équipe de l'agenda (F-493). */
export async function loadAgendaTravel(): Promise<{
  home: AgendaPoint | null;
  points: Record<string, AgendaPoint>;
  team: AgendaTeam | null;
}> {
  if (examplesActive()) return { home: null, points: {}, team: null };
  const { data, error } = await supabase.rpc("artisan_agenda_context");
  if (error || !data) return { home: null, points: {}, team: null };
  const { data: auth } = await supabase.auth.getSession();
  const ctx = data as { depart?: unknown; lieux?: { chantier_id: string }[] };
  const points: Record<string, AgendaPoint> = {};
  for (const l of ctx.lieux ?? []) {
    const p = toPoint(l);
    if (p) points[l.chantier_id] = p;
  }
  return {
    home: toPoint(ctx.depart),
    points,
    team: parseAgendaTeam(data, auth.session?.user.id ?? null),
  };
}

/** Motif d'annulation d'une visite, en un toucher (lot 6, F-333). */
export type VisitCancelReason = "empechement" | "meteo" | "client" | "autre";

/**
 * RPC d'annulation codée avec le lot 6 : typée ici tant que les types générés ne la connaissent
 * pas encore (même signature que la base).
 */
type CancelVisitRpc = (
  fn: "artisan_cancel_visit",
  args: { p_appointment: string; p_reason: VisitCancelReason },
) => PromiseLike<{ error: { code?: string; message: string } | null }>;

/** « Annuler la visite » : le client est prévenu par la base. Erreur, ou null. */
export async function cancelVisit(
  appointmentId: string,
  reason: VisitCancelReason,
): Promise<string | null> {
  const client = supabase as unknown as { rpc: CancelVisitRpc };
  const { error } = await client.rpc("artisan_cancel_visit", {
    p_appointment: appointmentId,
    p_reason: reason,
  });
  return error ? rpcError(error) : null;
}

/** « En route » : prévient le client que l'artisan arrive dans `minutes` minutes (F-203). */
export async function onMyWay(chantierId: string, minutes: number): Promise<string | null> {
  const { error } = await supabase.rpc("artisan_on_my_way", {
    p_chantier_id: chantierId,
    p_minutes: minutes,
  });
  return error ? rpcError(error) : null;
}
